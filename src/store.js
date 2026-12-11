import { DEFAULT_OWNER, MARKETING_CHANNELS, STORAGE_KEY } from "./config.js";

export const SCHEMA_VERSION = 13;
export const uid = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
const clean = (value) => String(value ?? "").trim();
const nowIso = () => new Date().toISOString();
const visualA = "/demo-ai/consistency-carousel-cover.jpg";
const visualB = "/demo-ai/team-culture-reel-cover.jpg";
const specs = {
  LinkedIn: { count: 3, width: 1080, height: 1080, label: "PDF page" },
  Instagram: { count: 3, width: 1080, height: 1350, label: "Carousel slide" },
  Facebook: { count: 1, width: 1200, height: 630, label: "Post image" },
  X: { count: 1, width: 1600, height: 900, label: "Post image" },
  Blog: { count: 3, width: 1600, height: 900, label: "Inline image" },
};

function assetsFor(channel, saved = []) {
  const spec = specs[channel];
  if (!spec) return [];
  return Array.from({ length: spec.count }, (_, index) => {
    const old = saved[index] || {};
    return {
      id: old.id || uid(), role: old.role || (channel === "Blog" && index === 0 ? "Hero image" : `${spec.label} ${channel === "Blog" ? index : index + 1}`),
      width: Number(old.width) || spec.width, height: Number(old.height) || spec.height,
      type: channel === "LinkedIn" ? "pdf-page" : "image",
      url: old.status === "missing" ? clean(old.url) : clean(old.url) || (index % 2 ? visualB : visualA),
      status: old.status === "missing" ? "missing" : "ready",
      name: clean(old.name) || `${channel.toLowerCase()}-${index + 1}.jpg`,
    };
  });
}
function splitCopy(text = "") {
  const hashtags = (String(text).match(/#[\w-]+/g) || []).join(" ");
  return { caption: String(text).replace(/(?:\s*#[\w-]+)+\s*$/g, "").trim(), hashtags };
}
function draftFor(channel, post, saved = {}) {
  const oldCopy = (post.contentOutput?.platformCopy || []).find((item) => item.channel === channel)?.text || "";
  const parts = splitCopy(oldCopy);
  const topic = post.topic || post.title;
  const base = {
    channel,
    caption: clean(saved.caption) || parts.caption || `${topic}\n\nA practical perspective from Webster Solutions, created to help teams turn better ideas into consistent progress.`,
    hashtags: clean(saved.hashtags) || parts.hashtags || `#WebsterSolutions #${channel.replace(/\W/g, "")} #DigitalGrowth`,
    link: clean(saved.link),
    status: ["Approved", "Scheduled", "Published"].includes(saved.status) ? saved.status : "Ready for Review",
    assets: assetsFor(channel, saved.assets || (post.contentOutput?.assets || []).filter((asset) => clean(asset.channel).includes(channel))),
  };
  if (channel === "Blog") Object.assign(base, {
    title: clean(saved.title) || topic,
    summary: clean(saved.summary) || `A practical guide to ${String(topic).toLowerCase()}, with clear ideas teams can put into action.`,
    body: clean(saved.body) || `${topic}\n\nThe strongest digital experiences begin with a clear understanding of what customers need and where friction appears. This article explores the practical signals to look for, the decisions that matter most, and how to turn insight into measurable progress.\n\nStart with the customer journey\n\nMap the current experience from first touch to completed action. Look for unclear choices, unnecessary steps, and moments where confidence drops. Small points of friction often compound into lost attention and lost revenue.\n\nBuild a focused improvement plan\n\nPrioritise the changes that make the journey simpler, faster, and easier to trust. Test one meaningful improvement at a time, measure the result, and use what you learn to guide the next release.\n\nConsistency creates momentum\n\nSustainable growth comes from a repeatable cycle of observation, improvement, and measurement. The goal is not a one-time fix, but a system that keeps getting better.`,
    seoTitle: clean(saved.seoTitle) || `${topic} | Webster Solutions`,
    seoDescription: clean(saved.seoDescription) || `Learn practical ways to improve ${String(topic).toLowerCase()} and create better digital results with Webster Solutions.`,
  });
  return base;
}
function isThrowaway(post) {
  const id = clean(post?.id).toLowerCase();
  return post?.demoContent === true || post?.testPost === true || /^(wave-demo|demo-post|test-post|playwright-)/.test(id);
}
export function normalizePost(post = {}) {
  const legacyChannels = (post.publicationTargets || []).map((target) => target.channel);
  const channels = [...new Set((post.channels || legacyChannels).filter((channel) => MARKETING_CHANNELS.includes(channel)))];
  const channelDrafts = channels.map((channel) => {
    const saved = (post.channelDrafts || []).find((draft) => draft.channel === channel) || {};
    const legacy = (post.publicationTargets || []).find((target) => target.channel === channel);
    if (!saved.status && legacy?.status) saved.status = legacy.status;
    return draftFor(channel, post, saved);
  });
  const derived = deriveStatus({ channelDrafts });
  return {
    id: post.id || uid(), kind: "content",
    title: clean(post.title || post.topic) || "Untitled post",
    topic: clean(post.topic || post.title) || "Untitled post",
    date: clean(post.date), time: clean(post.time),
    extraInstructions: clean(post.extraInstructions || post.additionalDetails),
    referenceLinks: Array.isArray(post.referenceLinks) ? post.referenceLinks.map(clean).filter(Boolean) : [],
    referenceFiles: Array.isArray(post.referenceFiles) ? post.referenceFiles : [],
    channels, channelDrafts, contentStatus: derived,
    createdAt: post.createdAt || nowIso(), updatedAt: post.updatedAt || nowIso(),
  };
}
function initialState(profile = {}) {
  const legacyRole = clean(profile.role);
  return {
    schemaVersion: SCHEMA_VERSION, activities: [],
    profile: { name: clean(profile.name) || DEFAULT_OWNER, email: clean(profile.email), role: legacyRole && legacyRole !== "Business Development" ? legacyRole : "Social Media Manager", photo: clean(profile.photo) },
    settings: { notificationReviews: true, notificationPublishing: true },
  };
}
function migrate(raw) {
  const base = initialState(raw?.profile);
  const source = Array.isArray(raw?.activities) ? raw.activities : Array.isArray(raw?.posts) ? raw.posts : [];
  base.activities = source.filter((post) => !isThrowaway(post) && (post.kind === "content" || post.vertical === "Marketing" || post.channels?.length)).map(normalizePost);
  base.settings = { ...base.settings, ...(raw?.settings || {}) };
  return base;
}
function load() {
  try { return migrate(JSON.parse(localStorage.getItem(STORAGE_KEY) || "null")); }
  catch { return initialState(); }
}
export const state = load();
export function save() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
save();
export function createPost(payload) {
  const post = normalizePost({ ...payload, title: payload.topic, contentStatus: "Ready for Review" });
  state.activities.unshift(post); save(); return post;
}
export function findPost(id) { return state.activities.find((post) => post.id === id); }
export function updatePost(id, changes) {
  const post = findPost(id); if (!post) return null;
  Object.assign(post, changes, { updatedAt: nowIso() }); save(); return post;
}
export function updateDraft(id, channel, changes) {
  const post = findPost(id); const draft = post?.channelDrafts.find((item) => item.channel === channel); if (!draft) return null;
  const contentChanged = Object.keys(changes).some((key) => key !== "status");
  Object.assign(draft, changes); if (contentChanged && draft.status !== "Published") draft.status = "Ready for Review"; post.contentStatus = deriveStatus(post); post.updatedAt = nowIso(); save(); return post;
}
export function deriveStatus(post) {
  const drafts = post.channelDrafts || [];
  if (drafts.length && drafts.every((draft) => draft.status === "Published")) return "Published";
  if (drafts.length && drafts.every((draft) => ["Scheduled", "Published"].includes(draft.status))) return "Scheduled";
  if (drafts.length && drafts.every((draft) => ["Approved", "Scheduled", "Published"].includes(draft.status))) return "Approved";
  return "Ready for Review";
}
export function approveChannel(id, channel) { return updateDraft(id, channel, { status: "Approved" }); }
export function approveAll(id) {
  const post = findPost(id); if (!post) return null;
  post.channelDrafts.forEach((draft) => { if (draft.assets.every((asset) => asset.status === "ready" && asset.url)) draft.status = "Approved"; });
  post.contentStatus = deriveStatus(post); save(); return post;
}
export function updateAsset(id, channel, assetId, changes) {
  const post = findPost(id); const draft = post?.channelDrafts.find((item) => item.channel === channel); const asset = draft?.assets.find((item) => item.id === assetId); if (!asset) return null;
  Object.assign(asset, changes); if (!asset.url) asset.status = "missing"; if (draft.status !== "Published") draft.status = "Ready for Review"; post.contentStatus = deriveStatus(post); post.updatedAt = nowIso(); save(); return post;
}
export function canSchedule(post) {
  if (!post?.date || !post?.time || new Date(`${post.date}T${post.time}`) <= new Date()) return { ok: false, reason: "Choose a future publishing date and time." };
  if (post.channelDrafts.some((draft) => draft.assets.some((asset) => asset.status !== "ready" || !asset.url))) return { ok: false, reason: "Every channel needs all assets before scheduling." };
  if (post.channelDrafts.some((draft) => !["Approved", "Scheduled", "Published"].includes(draft.status))) return { ok: false, reason: "Approve every selected channel before scheduling." };
  return { ok: true, reason: "Ready to schedule." };
}
export function schedulePost(id) {
  const post = findPost(id); const check = canSchedule(post); if (!check.ok) return check;
  post.channelDrafts.forEach((draft) => { if (draft.status === "Approved") draft.status = "Scheduled"; }); post.contentStatus = deriveStatus(post); save(); return { ok: true, post };
}
export function publishPost(id) {
  const post = findPost(id); if (!post) return null; post.channelDrafts.forEach((draft) => { draft.status = "Published"; }); post.contentStatus = "Published"; save(); return post;
}
export function deletePost(id) { state.activities = state.activities.filter((post) => post.id !== id); save(); }
export function createBackup() { return JSON.stringify({ app: "wave", appVersion: "2.2.0", exportedAt: nowIso(), data: state }, null, 2); }
export function restoreBackup(text) {
  const parsed = JSON.parse(text); const restored = migrate(parsed.data || parsed); Object.keys(state).forEach((key) => delete state[key]); Object.assign(state, restored); save(); return state;
}
