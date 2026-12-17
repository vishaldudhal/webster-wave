import crypto from "node:crypto";
import { assertPublicHttpsUrl, assertPublicNetworkTarget } from "./_vault.js";

export const BLOG_CATEGORIES = [
  "Web Design",
  "Applications",
  "Wordpress",
  "AI",
  "Digital Marketing",
  "E-Commerce",
  "Business Technology",
];

const fail = (message, statusCode = 400) => { throw Object.assign(new Error(message), { statusCode }); };
const text = (value) => String(value ?? "").trim();
const BLOG_IMAGE_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const BLOG_IMAGE_MAX_BYTES = 3 * 1024 * 1024;

const storageHeaders = (serviceRole, extra = {}) => ({ apikey: serviceRole, Authorization: `Bearer ${serviceRole}`, ...extra });
const storageFetch = async (url, options, customFetch) => {
  try { return await customFetch(url, { ...options, redirect: "error", signal: AbortSignal.timeout(15_000) }); }
  catch { fail("Blog image storage is temporarily unavailable. Please retry.", 503); }
};

export function cleanBlogImage(input = {}) {
  const dataUrl = text(input.dataUrl); const slug = text(input.slug).toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "") || "blog";
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) fail("The Blog hero must be a JPEG, PNG or WebP image.");
  const bytes = Buffer.from(match[2], "base64");
  if (!bytes.length) fail("The Blog hero image is empty.");
  if (bytes.length > BLOG_IMAGE_MAX_BYTES) fail("The Blog hero image must be under 3 MB.", 413);
  return { bytes, contentType: match[1], extension: BLOG_IMAGE_TYPES[match[1]], slug };
}

export async function uploadBlogImage(input, env = process.env, customFetch = fetch) {
  const { bytes, contentType, extension, slug } = cleanBlogImage(input);
  const supabaseUrl = text(env.SUPABASE_URL).replace(/\/$/, ""); const serviceRole = text(env.SUPABASE_SERVICE_ROLE_KEY);
  if (!supabaseUrl || !serviceRole) fail("Blog image storage is not configured.", 503);
  const bucket = text(env.WAVE_BLOG_ASSET_BUCKET) || "wave-blog-assets";
  if (!/^[a-z0-9][a-z0-9._-]{1,62}$/.test(bucket)) fail("Blog image storage is misconfigured.", 503);
  const bucketUrl = `${supabaseUrl}/storage/v1/bucket/${encodeURIComponent(bucket)}`;
  const existing = await storageFetch(bucketUrl, { method: "GET", headers: storageHeaders(serviceRole) }, customFetch);
  if ([400, 404].includes(existing.status)) {
    const created = await storageFetch(`${supabaseUrl}/storage/v1/bucket`, { method: "POST", headers: storageHeaders(serviceRole, { "Content-Type": "application/json" }), body: JSON.stringify({ id: bucket, name: bucket, public: true, file_size_limit: BLOG_IMAGE_MAX_BYTES, allowed_mime_types: Object.keys(BLOG_IMAGE_TYPES) }) }, customFetch);
    if (!created.ok && created.status !== 409) fail("WAVE could not prepare public Blog image storage.", 503);
  } else if (!existing.ok) fail("WAVE could not access Blog image storage.", 503);
  const objectPath = `published/${slug}-${crypto.randomUUID()}.${extension}`;
  const objectUrl = `${supabaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${objectPath.split("/").map(encodeURIComponent).join("/")}`;
  const uploaded = await storageFetch(objectUrl, { method: "POST", headers: storageHeaders(serviceRole, { "Content-Type": contentType, "x-upsert": "false" }), body: bytes }, customFetch);
  if (!uploaded.ok) fail(uploaded.status === 413 ? "The Blog hero image must be under 3 MB." : "WAVE could not upload the Blog hero image.", uploaded.status === 413 ? 413 : 503);
  return { url: `${supabaseUrl}/storage/v1/object/public/${encodeURIComponent(bucket)}/${objectPath.split("/").map(encodeURIComponent).join("/")}` };
}

export function cleanBlogArticle(input = {}) {
  const article = {
    title: text(input.title),
    slug: text(input.slug).toLowerCase(),
    excerpt: text(input.excerpt),
    body: text(input.body),
    category: text(input.category),
    tags: [...new Set((Array.isArray(input.tags) ? input.tags : []).map((tag) => text(tag).replace(/^#/, "")).filter(Boolean))].slice(0, 12),
    heroImageUrl: text(input.heroImageUrl),
    seoTitle: text(input.seoTitle),
    seoDescription: text(input.seoDescription),
    status: text(input.status) || "published",
    publishAt: text(input.publishAt),
    target: text(input.target) || "production",
    dryRun: input.dryRun === true,
  };

  if (article.title.length < 5 || article.title.length > 160) fail("Blog title must be between 5 and 160 characters.");
  if (article.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(article.slug)) fail("Blog slug must contain only lowercase letters, numbers and hyphens.");
  if (article.excerpt.length < 20 || article.excerpt.length > 400) fail("Blog excerpt must be between 20 and 400 characters.");
  if (article.body.length < 200) fail("Blog body must contain at least 200 characters of Markdown.");
  if (/<\/?[A-Za-z][A-Za-z0-9-]*(?:\s[^>]*)?>/.test(article.body)) fail("Blog body must use Markdown only, without HTML or JSX tags.");
  if (!BLOG_CATEGORIES.includes(article.category)) fail("Choose a supported Webster Blog category.");
  if (!article.heroImageUrl) fail("Add a public HTTPS hero image URL before publishing.");
  assertPublicHttpsUrl(article.heroImageUrl, "hero image");
  if (article.seoTitle.length > 70) fail("SEO title must be 70 characters or fewer.");
  if (article.seoDescription.length > 200) fail("SEO description must be 200 characters or fewer.");
  if (!["published", "draft"].includes(article.status)) fail("Blog status must be published or draft.");
  if (!["production", "preview"].includes(article.target)) fail("Blog target must be production or preview.");
  if (article.publishAt) {
    const publishTime = Date.parse(article.publishAt);
    if (!Number.isFinite(publishTime)) fail("Blog publish time must be a valid ISO 8601 date.");
    if (publishTime > Date.now() + 30_000) fail("Future Blog publishing is not supported by Webster. WAVE must send the post when it is due.");
  }
  return Object.fromEntries(Object.entries(article).filter(([, value]) => value !== ""));
}

async function sendBlogArticle(endpoint, apiKey, article, method, customFetch) {
  let response;
  try {
    response = await customFetch(endpoint, {
      method,
      headers: { Accept: "application/json", Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(article),
      redirect: "manual",
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    fail("Webster Blog publishing is temporarily unavailable. Please retry.", 503);
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const messages = {
      400: "Webster rejected the article data. Review the Blog fields and retry.",
      401: "Webster rejected the saved Blog token. Reconnect the integration.",
      409: "A Webster Blog article already uses this slug.",
      413: "The Blog article or hero image is too large.",
      422: "Webster could not accept the hero image or publishing time.",
      429: "Webster Blog is rate limited. Wait a minute and retry.",
      502: "Webster could not complete the upstream publish operation.",
      503: "Webster Blog publishing is not configured or temporarily unavailable.",
    };
    const error = Object.assign(new Error(messages[response.status] || "Webster Blog publishing failed."), { statusCode: response.status >= 400 && response.status < 600 ? response.status : 502 });
    throw error;
  }
  if (payload?.success !== true || (!article.dryRun && (!payload?.slug || !payload?.url))) fail("Webster returned an invalid publishing response.", 502);
  return payload;
}

export async function publishBlogArticle(credentials, input, customFetch = fetch, options = {}) {
  if (!credentials?.endpointUrl || !credentials?.apiKey) fail("Configure and verify the Blog integration before publishing.", 409);
  const endpoint = assertPublicHttpsUrl(credentials.endpointUrl, "Blog endpoint").toString();
  await assertPublicNetworkTarget(endpoint);
  const article = cleanBlogArticle(input);
  let payload; let recoveredConflict = false;
  try { payload = await sendBlogArticle(endpoint, credentials.apiKey, article, "POST", customFetch); }
  catch (error) {
    if (!(options.recoverConflict && error.statusCode === 409)) throw error;
    payload = await sendBlogArticle(endpoint, credentials.apiKey, article, "PUT", customFetch); recoveredConflict = true;
  }
  let retriedBuild = false;
  if (article.status === "published" && article.target === "production" && (payload.build === "not_started" || payload.live === "build_not_started")) {
    payload = await sendBlogArticle(endpoint, credentials.apiKey, article, "PUT", customFetch); retriedBuild = true;
  }
  const live = payload.live === true ? "after_build" : payload.live === false ? "not_published" : text(payload.live);
  return {
    success: true,
    slug: text(payload.slug),
    url: text(payload.url),
    file: text(payload.file),
    publishedAt: text(payload.publishedAt),
    status: text(payload.status) || article.status,
    target: text(payload.target) || article.target,
    build: text(payload.build),
    live,
    retriedBuild,
    recoveredConflict,
    note: text(payload.note),
  };
}
