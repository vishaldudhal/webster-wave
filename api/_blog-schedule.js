import crypto from "node:crypto";
import { cleanBlogArticle, publishBlogArticle } from "./_blog.js";
import { listUserVaults, saveVault } from "./_vault.js";

const fail = (message, statusCode = 400) => { throw Object.assign(new Error(message), { statusCode }); };
const text = (value) => String(value ?? "").trim();
const publicJob = (job) => ({
  id: job.id,
  title: job.article.title,
  slug: job.article.slug,
  scheduledFor: job.scheduledFor,
  status: job.status,
  attempts: job.attempts || 0,
  publication: job.publication || null,
  error: job.error || "",
  createdAt: job.createdAt,
  completedAt: job.completedAt || "",
});

export function cleanBlogSchedule(articleInput, scheduledForInput, now = Date.now()) {
  const scheduledTime = Date.parse(text(scheduledForInput));
  if (!Number.isFinite(scheduledTime)) fail("Choose a valid Blog publishing date and time.");
  if (scheduledTime < now + 60_000) fail("Schedule the Blog at least one minute in the future.");
  if (scheduledTime > now + 366 * 24 * 60 * 60 * 1000) fail("Schedule the Blog within the next year.");
  const article = cleanBlogArticle({ ...articleInput, status: "published", target: "production", dryRun: false, publishAt: "" });
  return { article, scheduledFor: new Date(scheduledTime).toISOString() };
}

export async function scheduleBlogArticle(key, vault, articleInput, scheduledForInput, env = process.env) {
  const { article, scheduledFor } = cleanBlogSchedule(articleInput, scheduledForInput);
  const duplicate = (vault.blogJobs || []).find((job) => ["scheduled", "processing", "publishing"].includes(job.status) && job.article.slug === article.slug);
  if (duplicate) fail("This Blog slug is already scheduled.", 409);
  const job = { id: crypto.randomUUID(), article, scheduledFor, status: "scheduled", attempts: 0, createdAt: new Date().toISOString(), error: "" };
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  vault.blogJobs = [...(vault.blogJobs || []).filter((item) => !item.completedAt || Date.parse(item.completedAt) > cutoff), job].slice(-100);
  await saveVault(key, vault, env);
  return publicJob(job);
}

export function listBlogJobs(vault) {
  return (vault.blogJobs || []).map(publicJob).sort((a, b) => b.scheduledFor.localeCompare(a.scheduledFor));
}

export async function cancelBlogJob(key, vault, jobId, env = process.env) {
  const job = (vault.blogJobs || []).find((item) => item.id === text(jobId));
  if (!job) fail("Scheduled Blog job not found.", 404);
  if (!["scheduled", "processing"].includes(job.status)) fail("This Blog schedule can no longer be cancelled.", 409);
  job.status = "cancelled"; job.completedAt = new Date().toISOString(); job.error = "";
  await saveVault(key, vault, env);
  return publicJob(job);
}

async function urlIsLive(url, customFetch) {
  if (!url) return false;
  try {
    const response = await customFetch(url, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(15_000) });
    return response.status >= 200 && response.status < 300;
  } catch { return false; }
}

export async function checkBlogUrl(url, credentials, customFetch = fetch) {
  const endpointHost = new URL(credentials.endpointUrl).hostname;
  let parsed;
  try { parsed = new URL(url); } catch { fail("The Blog URL is invalid."); }
  if (parsed.protocol !== "https:" || parsed.hostname !== endpointHost || !parsed.pathname.startsWith("/blog/")) fail("The Blog URL does not belong to the configured website.");
  return { live: await urlIsLive(parsed.toString(), customFetch) };
}

export async function processDueBlogJobs(env = process.env, customFetch = fetch, now = new Date()) {
  const vaults = await listUserVaults(env); const summary = { checked: 0, submitted: 0, published: 0, failed: 0 };
  for (const record of vaults) {
    const jobs = record.vault.blogJobs || []; let changed = false;
    for (const job of jobs) {
      summary.checked += 1;
      if (job.status === "publishing") {
        if (await urlIsLive(job.publication?.url, customFetch)) { job.status = "published"; job.completedAt = now.toISOString(); changed = true; summary.published += 1; }
        else if (Date.parse(job.submittedAt || job.scheduledFor) < now.getTime() - 15 * 60_000) { job.status = "failed"; job.error = "Webster accepted the article, but its live URL did not appear within 15 minutes."; job.completedAt = now.toISOString(); changed = true; summary.failed += 1; }
        continue;
      }
      const dueAt = Date.parse(job.nextAttemptAt || job.scheduledFor);
      const staleProcessing = job.status === "processing" && Date.parse(job.processingAt || 0) < now.getTime() - 10 * 60_000;
      if (!(job.status === "scheduled" || staleProcessing) || dueAt > now.getTime()) continue;
      const integration = record.vault.integrations?.blog;
      if (!integration?.credentials || integration.status !== "Verified") { job.status = "failed"; job.error = "The Blog integration is not verified."; job.completedAt = now.toISOString(); changed = true; summary.failed += 1; continue; }
      job.status = "processing"; job.processingAt = now.toISOString(); job.error = ""; changed = true;
      await saveVault(record.key, record.vault, env);
      try {
        const publication = await publishBlogArticle(integration.credentials, { ...job.article, publishAt: new Date().toISOString() }, customFetch, { recoverConflict: true });
        if (publication.build === "not_started" || publication.live === "build_not_started") throw new Error("Webster saved the article, but its website build did not start.");
        job.publication = publication; job.status = publication.live === true ? "published" : "publishing"; job.submittedAt = now.toISOString(); job.completedAt = job.status === "published" ? now.toISOString() : ""; job.attempts = (job.attempts || 0) + 1; changed = true; summary.submitted += 1;
      } catch (error) {
        job.attempts = (job.attempts || 0) + 1; job.error = text(error.message) || "Scheduled Blog publishing failed.";
        if (job.attempts >= 3) { job.status = "failed"; job.completedAt = now.toISOString(); summary.failed += 1; }
        else { job.status = "scheduled"; job.nextAttemptAt = new Date(now.getTime() + 5 * 60_000).toISOString(); }
        changed = true;
      }
    }
    if (changed) await saveVault(record.key, record.vault, env);
  }
  return summary;
}
