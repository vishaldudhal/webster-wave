import crypto from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export const INTEGRATIONS = {
  openai: { label: "OpenAI (GPT)", group: "ai", fields: { apiKey: "secret", projectId: "config", model: "config" } },
  instagram: { label: "Instagram", group: "channel", fields: { accessToken: "secret", accountId: "config" } },
  facebook: { label: "Facebook", group: "channel", fields: { accessToken: "secret", pageId: "config" } },
  x: { label: "X (Twitter)", group: "channel", fields: { accessToken: "secret", clientId: "config", clientSecret: "secret" } },
  linkedin: { label: "LinkedIn", group: "channel", fields: { accessToken: "secret", organizationId: "config" } },
  blog: { label: "Blog", group: "channel", fields: { endpointUrl: "config", apiKey: "secret" } },
};

const CUSTOM_AUTH_FIELDS = {
  none: {},
  bearer: { token: "secret" },
  api_key: { apiKey: "secret" },
  basic: { username: "config", password: "secret" },
  oauth2_client_credentials: { clientId: "config", clientSecret: "secret" },
};
const CUSTOM_TYPES = ["api", "mcp"];
const CUSTOM_CATEGORIES = ["ai", "channel", "other"];
const CUSTOM_AUTH = Object.keys(CUSTOM_AUTH_FIELDS);

const requiredEnv = (name, env = process.env) => {
  const value = env[name];
  if (!value) throw Object.assign(new Error(`Server storage is not configured (${name}).`), { statusCode: 503 });
  return value;
};

const encryptionKey = (env) => crypto.createHash("sha256").update(requiredEnv("WAVE_INTEGRATION_ENCRYPTION_KEY", env)).digest();
const encrypt = (value, env) => {
  const iv = crypto.randomBytes(12); const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(env), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), body.toString("base64url")].join(".");
};
const decrypt = (value, env) => {
  const [version, iv, tag, body] = String(value || "").split(".");
  if (version !== "v1" || !iv || !tag || !body) throw new Error("Stored credential data is invalid.");
  const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(env), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString("utf8"));
};

const supabaseRequest = async (path, options, env) => {
  const url = `${requiredEnv("SUPABASE_URL", env).replace(/\/$/, "")}/rest/v1/${path}`;
  const serviceRole = requiredEnv("SUPABASE_SERVICE_ROLE_KEY", env);
  let response;
  try { response = await fetch(url, { ...options, signal: AbortSignal.timeout(10000), headers: { apikey: serviceRole, Authorization: `Bearer ${serviceRole}`, "Content-Type": "application/json", ...(options.headers || {}) } }); }
  catch { throw Object.assign(new Error("Credential storage timed out. Please retry."), { statusCode: 503 }); }
  if (!response.ok) throw Object.assign(new Error("Credential storage is unavailable."), { statusCode: 503 });
  return response;
};

export function parseCookies(header = "") {
  return Object.fromEntries(header.split(";").map((item) => item.trim().split("=")).filter(([key, value]) => key && value).map(([key, value]) => [key, decodeURIComponent(value)]));
}
export function vaultSession(req, env = process.env) {
  const name = "wave_vault"; const cookies = parseCookies(req.headers.cookie); let id = cookies[name]; let setCookie = "";
  if (!/^[a-f0-9]{64}$/.test(id || "")) {
    id = crypto.randomBytes(32).toString("hex");
    const secure = env.NODE_ENV === "production" || env.VERCEL ? "; Secure" : "";
    setCookie = `${name}=${id}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000${secure}`;
  }
  const digest = crypto.createHmac("sha256", requiredEnv("WAVE_SESSION_SECRET", env)).update(id).digest("hex");
  return { key: `wave:integration-vault:${digest}`, setCookie };
}

export function userVaultKey(userId, env = process.env) {
  if (!userId) throw Object.assign(new Error("Authenticated user is required."), { statusCode: 401 });
  const digest = crypto.createHmac("sha256", requiredEnv("WAVE_SESSION_SECRET", env)).update(`user:${userId}`).digest("hex");
  return `wave:integration-vault:user:${digest}`;
}

export async function resolveUserVault(req, user, env = process.env) {
  const key = userVaultKey(user.id, env); let vault = await loadVault(key, env);
  if (Object.keys(vault.integrations || {}).length) return { key, vault };
  const legacyId = parseCookies(req.headers.cookie).wave_vault;
  if (/^[a-f0-9]{64}$/.test(legacyId || "")) {
    const digest = crypto.createHmac("sha256", requiredEnv("WAVE_SESSION_SECRET", env)).update(legacyId).digest("hex");
    const legacy = await loadVault(`wave:integration-vault:${digest}`, env);
    if (Object.keys(legacy.integrations || {}).length) { vault = legacy; await saveVault(key, vault, env); }
  }
  return { key, vault };
}

export function assertSameOrigin(req, env = process.env) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return;
  const origin = req.headers.origin;
  const allowed = env.WAVE_ALLOWED_ORIGIN || `${req.headers["x-forwarded-proto"] || "https"}://${req.headers.host}`;
  if (!origin || origin !== allowed) throw Object.assign(new Error("Request origin is not allowed."), { statusCode: 403 });
}

export async function loadVault(key, env = process.env) {
  const response = await supabaseRequest(`integration_vaults?vault_id=eq.${encodeURIComponent(key)}&select=encrypted_payload`, { method: "GET" }, env);
  const rows = await response.json(); const raw = rows[0]?.encrypted_payload;
  return raw ? decrypt(raw, env) : { defaultProvider: "openai", integrations: {} };
}
export async function saveVault(key, value, env = process.env) {
  await supabaseRequest("integration_vaults?on_conflict=vault_id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ vault_id: key, encrypted_payload: encrypt(value, env), updated_at: new Date().toISOString() }) }, env);
}

export async function listUserVaults(env = process.env) {
  const response = await supabaseRequest("integration_vaults?vault_id=like.wave%3Aintegration-vault%3Auser%3A*&select=vault_id,encrypted_payload", { method: "GET" }, env);
  const rows = await response.json();
  return rows.map((row) => ({ key: row.vault_id, vault: decrypt(row.encrypted_payload, env) }));
}

const lastFour = (value) => String(value || "").slice(-4);
export function publicVault(vault) {
  const integrations = {};
  for (const [id, definition] of Object.entries(INTEGRATIONS)) {
    const record = vault.integrations?.[id];
    integrations[id] = {
      id, label: definition.label, status: record?.status || "Not configured", updatedAt: record?.updatedAt || "",
      fields: publicFields(definition.fields, record?.credentials),
    };
  }
  for (const [id, record] of Object.entries(vault.integrations || {})) {
    if (!id.startsWith("custom_") || !record.definition) continue;
    const fields = CUSTOM_AUTH_FIELDS[record.definition.authType] || {};
    integrations[id] = { id, custom: true, label: record.definition.label, status: record.status || "Not configured", updatedAt: record.updatedAt || "", definition: record.definition, fields: publicFields(fields, record.credentials) };
  }
  return { defaultProvider: "openai", integrations };
}

function publicFields(fieldTypes, credentials = {}) {
  return Object.fromEntries(Object.entries(fieldTypes).map(([field, kind]) => [field, kind === "secret"
    ? (credentials?.[field] ? { saved: true, last4: lastFour(credentials[field]), secret: true } : { saved: false, last4: "", secret: true })
    : { saved: Boolean(credentials?.[field]), value: credentials?.[field] || "", secret: false }]));
}

export function cleanCredentials(id, credentials = {}) {
  const definition = INTEGRATIONS[id];
  if (!definition) throw Object.assign(new Error("Unknown integration."), { statusCode: 400 });
  const cleaned = cleanAllowedCredentials(definition.fields, credentials);
  if (!Object.keys(cleaned).length) throw Object.assign(new Error("Enter at least one credential before saving."), { statusCode: 400 });
  if (id === "blog" && cleaned.endpointUrl) assertPublicHttpsUrl(cleaned.endpointUrl, "Blog endpoint");
  return cleaned;
}

const cleanAllowedCredentials = (fieldTypes, credentials = {}) => Object.fromEntries(Object.keys(fieldTypes).map((field) => [field, String(credentials[field] || "").trim()]).filter(([, value]) => value));
const cleanText = (value, max = 180) => String(value || "").trim().slice(0, max);

export function cleanCustomDefinition(input = {}) {
  const type = cleanText(input.type, 10).toLowerCase();
  const category = cleanText(input.category, 12).toLowerCase();
  const authType = cleanText(input.authType, 40).toLowerCase();
  const definition = {
    label: cleanText(input.label, 80), type, category, authType,
    endpointUrl: cleanText(input.endpointUrl, 600),
    method: cleanText(input.method, 8).toUpperCase() || "GET",
    headerName: cleanText(input.headerName, 80) || "X-API-Key",
    tokenUrl: cleanText(input.tokenUrl, 600),
    scopes: cleanText(input.scopes, 500),
    transport: cleanText(input.transport, 30).toLowerCase() || "streamable_http",
  };
  if (!definition.label) throw Object.assign(new Error("Enter an integration name."), { statusCode: 400 });
  if (!CUSTOM_TYPES.includes(type)) throw Object.assign(new Error("Choose API or MCP."), { statusCode: 400 });
  if (!CUSTOM_CATEGORIES.includes(category)) throw Object.assign(new Error("Choose a valid category."), { statusCode: 400 });
  if (!CUSTOM_AUTH.includes(authType)) throw Object.assign(new Error("Choose a valid authentication method."), { statusCode: 400 });
  if (!definition.endpointUrl) throw Object.assign(new Error("Enter an endpoint URL."), { statusCode: 400 });
  assertPublicHttpsUrl(definition.endpointUrl, "endpoint");
  if (!['GET', 'POST'].includes(definition.method)) throw Object.assign(new Error("Custom API tests support GET or POST."), { statusCode: 400 });
  if (type === "mcp" && !["streamable_http", "sse"].includes(definition.transport)) throw Object.assign(new Error("Choose a valid MCP transport."), { statusCode: 400 });
  if (authType === "oauth2_client_credentials") {
    if (!definition.tokenUrl) throw Object.assign(new Error("Enter an OAuth token URL."), { statusCode: 400 });
    assertPublicHttpsUrl(definition.tokenUrl, "token");
  }
  if (authType === "api_key" && (!/^[A-Za-z0-9-]{1,80}$/.test(definition.headerName) || ["host", "cookie", "content-length"].includes(definition.headerName.toLowerCase()))) throw Object.assign(new Error("Enter a safe API key header name."), { statusCode: 400 });
  return definition;
}

export function cleanCustomCredentials(definition, credentials = {}, allowExisting = false) {
  const fieldTypes = CUSTOM_AUTH_FIELDS[definition.authType] || {};
  const cleaned = cleanAllowedCredentials(fieldTypes, credentials);
  const missing = Object.keys(fieldTypes).filter((field) => !cleaned[field]);
  if (definition.authType !== "none" && !allowExisting && missing.length) throw Object.assign(new Error("Enter all required authentication credentials."), { statusCode: 400 });
  return cleaned;
}

export function assertPublicHttpsUrl(value, label) {
  let url;
  try { url = new URL(value); } catch { throw Object.assign(new Error(`Enter a valid ${label} URL.`), { statusCode: 400 }); }
  const host = url.hostname.toLowerCase();
  const blocked = host === "localhost" || host.endsWith(".local") || isIP(host.replace(/^\[|\]$/g, "")) > 0;
  if (url.protocol !== "https:" || blocked || !host.includes(".")) throw Object.assign(new Error(`Use a public HTTPS ${label} URL.`), { statusCode: 400 });
  return url;
}

export async function assertPublicNetworkTarget(value) {
  const url = assertPublicHttpsUrl(value, "endpoint");
  const addresses = await lookup(url.hostname, { all: true });
  const privateAddress = addresses.some(({ address }) => address === "::1" || address.startsWith("fc") || address.startsWith("fd") || address.startsWith("fe80:") || /^127\./.test(address) || /^10\./.test(address) || /^192\.168\./.test(address) || /^169\.254\./.test(address) || /^172\.(1[6-9]|2\d|3[01])\./.test(address));
  if (privateAddress) throw Object.assign(new Error("The endpoint resolves to a private network address."), { statusCode: 400 });
}

async function providerRequest(id, credentials, customFetch = fetch, definition = null) {
  const options = { headers: {}, signal: AbortSignal.timeout(12000) }; let url = "";
  if (id === "openai") { url = "https://api.openai.com/v1/models"; options.headers.Authorization = `Bearer ${credentials.apiKey}`; }
  if (["instagram", "facebook"].includes(id)) { url = `https://graph.facebook.com/v22.0/me?access_token=${encodeURIComponent(credentials.accessToken || "")}`; }
  if (id === "x") { url = "https://api.x.com/2/users/me"; options.headers.Authorization = `Bearer ${credentials.accessToken}`; }
  if (id === "linkedin") { url = "https://api.linkedin.com/v2/userinfo"; options.headers.Authorization = `Bearer ${credentials.accessToken}`; options.headers["LinkedIn-Version"] = "202501"; }
  if (id === "blog") { url = assertPublicHttpsUrl(credentials.endpointUrl, "Blog endpoint").toString(); await assertPublicNetworkTarget(url); options.headers.Authorization = `Bearer ${credentials.apiKey}`; options.redirect = "manual"; }
  if (definition) return customProviderRequest(definition, credentials, customFetch);
  if (!url) throw new Error("This integration cannot be tested.");
  const response = await customFetch(url, options);
  if (!response.ok) throw new Error("Credentials were rejected by the provider.");
}
export async function verifyIntegration(id, credentials, customFetch = fetch, definition = null) { await providerRequest(id, credentials, customFetch, definition); return true; }

async function customProviderRequest(definition, credentials, customFetch) {
  assertPublicHttpsUrl(definition.endpointUrl, "endpoint");
  await assertPublicNetworkTarget(definition.endpointUrl);
  const headers = { Accept: definition.type === "mcp" ? "application/json, text/event-stream" : "application/json" };
  if (definition.authType === "bearer") headers.Authorization = `Bearer ${credentials.token}`;
  if (definition.authType === "api_key") headers[definition.headerName || "X-API-Key"] = credentials.apiKey;
  if (definition.authType === "basic") headers.Authorization = `Basic ${Buffer.from(`${credentials.username}:${credentials.password}`).toString("base64")}`;
  if (definition.authType === "oauth2_client_credentials") {
    assertPublicHttpsUrl(definition.tokenUrl, "token");
    await assertPublicNetworkTarget(definition.tokenUrl);
    const tokenResponse = await customFetch(definition.tokenUrl, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "client_credentials", client_id: credentials.clientId || "", client_secret: credentials.clientSecret || "", scope: definition.scopes || "" }), redirect: "manual", signal: AbortSignal.timeout(12000) });
    if (!tokenResponse.ok) throw new Error("OAuth token request failed.");
    const token = (await tokenResponse.json()).access_token; if (!token) throw new Error("OAuth token response was invalid."); headers.Authorization = `Bearer ${token}`;
  }
  let method = definition.method || "GET"; let body;
  if (definition.type === "mcp") {
    if (definition.transport === "sse") method = "GET";
    else { method = "POST"; headers["Content-Type"] = "application/json"; body = JSON.stringify({ jsonrpc: "2.0", id: "wave-test", method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "WAVE", version: "2.5" } } }); }
  }
  const response = await customFetch(definition.endpointUrl, { method, headers, body, redirect: "manual", signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error("The integration endpoint rejected the test request.");
}

const MAX_GENERATION_FILES = 10;
const MAX_GENERATION_FILE_BYTES = 1_500_000;
const MAX_GENERATION_TOTAL_BYTES = 2_500_000;
const cleanLinks = (value) => [...new Set((Array.isArray(value) ? value : String(value || "").split(/\r?\n/)).map((item) => String(item || "").trim()).filter(Boolean))].slice(0, 5);
function cleanGenerationFiles(value) {
  const files = (Array.isArray(value) ? value : []).slice(0, MAX_GENERATION_FILES).map((file) => {
    const dataUrl = String(file?.dataUrl || ""); const match = dataUrl.match(/^data:([^;,]+);base64,([A-Za-z0-9+/=]+)$/); const padding = match?.[2].match(/=+$/)?.[0].length || 0; const bytes = match ? Math.floor(match[2].length * 3 / 4) - padding : 0;
    return { name: cleanText(file?.name, 160), type: cleanText(match?.[1], 100) || "application/octet-stream", size: bytes, dataUrl };
  });
  let total = 0;
  for (const file of files) {
    if (!file.name || !file.dataUrl.startsWith("data:") || file.size <= 0 || file.size > MAX_GENERATION_FILE_BYTES) throw Object.assign(new Error("A reference file is invalid or larger than 1.5 MB."), { statusCode: 400 });
    total += file.size;
  }
  if (total > MAX_GENERATION_TOTAL_BYTES) throw Object.assign(new Error("Reference uploads are limited to 2.5 MB per generation."), { statusCode: 400 });
  return files;
}
const plainTextFromHtml = (html) => String(html || "").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/\s+/g, " ").trim().slice(0, 12000);
async function limitedResponseBuffer(response) {
  const chunks = []; let total = 0; const reader = response.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  while (true) { const { done, value } = await reader.read(); if (done) break; total += value.byteLength; if (total > MAX_GENERATION_FILE_BYTES) { await reader.cancel(); throw Object.assign(new Error("A linked reference is larger than 1.5 MB."), { statusCode: 400 }); } chunks.push(Buffer.from(value)); }
  return Buffer.concat(chunks);
}
async function fetchReferenceLink(value, referenceFetch) {
  const url = assertPublicHttpsUrl(value, "reference").toString(); await assertPublicNetworkTarget(url);
  let response;
  try { response = await referenceFetch(url, { method: "GET", headers: { Accept: "text/html,text/plain,application/pdf,image/*" }, redirect: "manual", signal: AbortSignal.timeout(10000) }); }
  catch { throw Object.assign(new Error(`Could not read reference link: ${url}`), { statusCode: 400 }); }
  if (!response.ok || response.status >= 300) throw Object.assign(new Error(`Reference link could not be read: ${url}`), { statusCode: 400 });
  const length = Number(response.headers.get("content-length") || 0); if (length > MAX_GENERATION_FILE_BYTES) throw Object.assign(new Error("A linked reference is larger than 1.5 MB."), { statusCode: 400 });
  const type = (response.headers.get("content-type") || "text/html").split(";")[0].toLowerCase();
  if (type.startsWith("image/")) return { kind: "image", url };
  const buffer = await limitedResponseBuffer(response);
  if (type === "application/pdf") return { kind: "file", name: new URL(url).pathname.split("/").pop() || "reference.pdf", dataUrl: `data:application/pdf;base64,${buffer.toString("base64")}` };
  const text = plainTextFromHtml(buffer.toString("utf8")); return { kind: "text", url, text };
}
async function referenceParts(group, purpose, referenceFetch) {
  const links = cleanLinks(group?.links); const files = cleanGenerationFiles(group?.files); const parts = [];
  for (const link of links) {
    const resolved = await fetchReferenceLink(link, referenceFetch);
    if (resolved.kind === "image") parts.push({ type: "input_text", text: `${purpose} image from ${link}:` }, { type: "input_image", image_url: resolved.url, detail: "auto" });
    else if (resolved.kind === "file") parts.push({ type: "input_text", text: `${purpose} document from ${link}:` }, { type: "input_file", filename: resolved.name, file_data: resolved.dataUrl });
    else parts.push({ type: "input_text", text: `${purpose} link ${link}:\n${resolved.text || "No readable text was found."}` });
  }
  for (const file of files) {
    parts.push({ type: "input_text", text: `${purpose} uploaded file ${file.name}:` });
    if (["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type)) parts.push({ type: "input_image", image_url: file.dataUrl, detail: "auto" });
    else parts.push({ type: "input_file", filename: file.name, file_data: file.dataUrl });
  }
  return parts;
}
const responseText = (payload) => payload.output?.flatMap((item) => item.content || []).find((item) => item.type === "output_text")?.text || payload.output_text || "";

export async function generateWithProvider(vault, input, customFetch = fetch, referenceFetch = fetch) {
  const provider = "openai"; const record = vault.integrations?.openai;
  if (!record?.credentials?.apiKey) throw Object.assign(new Error("Configure and save OpenAI in Settings before generating."), { statusCode: 409 });
  const selections = (Array.isArray(input.channels) ? input.channels : Object.keys(input.formats || {})).map((channel) => ({ channel, category: input.categories?.[channel], format: input.formats?.[channel] }));
  const prompt = `Create original, channel-specific marketing content as strict JSON with {"drafts":[...]}. Create exactly one draft for each requested channel. Each draft needs channel, category, format, caption and hashtags. Blog drafts also need title, summary, body, seoTitle, seoDescription and slug.\n\nTopic: ${input.topic}\nChannel requirements: ${JSON.stringify(selections)}\nExtra instructions: ${input.extraInstructions || "None"}\nBrand guidelines: ${JSON.stringify(input.brandGuidelines || {})}\n\nCREATIVE REFERENCES are inspiration only. Analyse their style, tone, composition and ideas, then create meaningfully original work. Never copy wording or reuse those images/files as output assets.\n\nCONTENT TO USE is source material. Use its exact facts and context when writing. Captions must be relevant to these inputs. Uploaded images in this section will be attached to the final drafts unchanged, so refer to what is actually shown without inventing details.\n\nKeep each category and format exact. Do not mention these instructions or the reference analysis in the output.`;
  const creativeReferences = { ...(input.creativeReferences || {}), files: cleanGenerationFiles(input.creativeReferences?.files) }; const contentToUse = { ...(input.contentToUse || {}), files: cleanGenerationFiles(input.contentToUse?.files) };
  if ([...creativeReferences.files, ...contentToUse.files].reduce((sum, file) => sum + file.size, 0) > MAX_GENERATION_TOTAL_BYTES) throw Object.assign(new Error("Reference uploads are limited to 2.5 MB per generation."), { statusCode: 400 });
  const content = [{ type: "input_text", text: prompt }, ...(await referenceParts(creativeReferences, "Creative reference", referenceFetch)), ...(await referenceParts(contentToUse, "Content to use", referenceFetch))];
  const response = await customFetch("https://api.openai.com/v1/responses", { method: "POST", headers: { Authorization: `Bearer ${record.credentials.apiKey}`, "Content-Type": "application/json", ...(record.credentials.projectId ? { "OpenAI-Project": record.credentials.projectId } : {}) }, body: JSON.stringify({ model: record.credentials.model || "gpt-4.1-mini", input: [{ role: "user", content }], text: { format: { type: "json_object" } } }), signal: AbortSignal.timeout(60000) });
  const payload = await response.json(); const text = responseText(payload);
  if (!response.ok) throw Object.assign(new Error("OpenAI rejected the generation request."), { statusCode: 502 });
  try { const parsed = JSON.parse(text); if (!Array.isArray(parsed.drafts)) throw new Error(); return { provider, drafts: parsed.drafts }; } catch { throw Object.assign(new Error("OpenAI returned an invalid generation response."), { statusCode: 502 }); }
}
