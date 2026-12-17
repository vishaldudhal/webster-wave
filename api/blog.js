import { clearSessionCookies, requireAdmin, setCookies } from "./_auth.js";
import { assertSameOrigin, resolveUserVault } from "./_vault.js";
import { publishBlogArticle, uploadBlogImage } from "./_blog.js";
import { cancelBlogJob, checkBlogUrl, listBlogJobs, scheduleBlogArticle } from "./_blog-schedule.js";

const json = (res, status, payload) => res.status(status).json(payload);

export default async function handler(req, res) {
  try {
    assertSameOrigin(req);
    const auth = await requireAdmin(req);
    setCookies(res, auth.cookies);
    const { key, vault } = await resolveUserVault(req, auth.user);
    if (req.method === "GET") return json(res, 200, { jobs: listBlogJobs(vault) });
    if (req.method !== "POST" || !["publish", "schedule", "cancel-schedule", "check-live", "upload-image"].includes(req.body?.action)) return json(res, 405, { error: "Method not allowed." });
    if (req.body.action === "upload-image") return json(res, 200, await uploadBlogImage(req.body?.image));
    const record = vault.integrations?.blog;
    if (!record?.credentials || record.status !== "Verified") return json(res, 409, { error: "Configure and verify the Blog integration before publishing." });
    if (req.body.action === "schedule") return json(res, 200, { job: await scheduleBlogArticle(key, vault, req.body?.article, req.body?.scheduledFor) });
    if (req.body.action === "cancel-schedule") return json(res, 200, { job: await cancelBlogJob(key, vault, req.body?.jobId) });
    if (req.body.action === "check-live") return json(res, 200, await checkBlogUrl(req.body?.url, record.credentials));
    const publication = await publishBlogArticle(record.credentials, req.body?.article, fetch, { recoverConflict: req.body?.updateExisting === true });
    return json(res, 200, { publication });
  } catch (error) {
    if (error.clearCookies) setCookies(res, clearSessionCookies());
    return json(res, error.statusCode || 500, { error: error.message || "Server error." });
  }
}
