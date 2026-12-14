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

function assertPublicHttpsUrl(value, label) {
  let url;
  try { url = new URL(value); } catch { throw Object.assign(new Error(`Enter a valid ${label} URL.`), { statusCode: 400 }); }
  const host = url.hostname.toLowerCase();
  const blocked = host === "localhost" || host.endsWith(".local") || isIP(host.replace(/^\[|\]$/g, "")) > 0;
  if (url.protocol !== "https:" || blocked || !host.includes(".")) throw Object.assign(new Error(`Use a public HTTPS ${label} URL.`), { statusCode: 400 });
  return url;
}

async function assertPublicNetworkTarget(value) {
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

export async function generateWithProvider(vault, input, customFetch = fetch) {
  const provider = "openai"; const record = vault.integrations?.openai;
  if (!record?.credentials?.apiKey) throw Object.assign(new Error("Configure and save the default AI provider in Settings before generating."), { statusCode: 409 });
  const prompt = `Create channel-specific content as strict JSON. Return {"drafts":[...]}. Each draft needs channel, format, caption, hashtags. Blog also needs title, summary, body, seoTitle, seoDescription, slug. Topic: ${input.topic}. Channels/formats: ${JSON.stringify(input.formats)}. Instructions: ${input.extraInstructions || "None"}. Brand guidelines: ${JSON.stringify(input.brandGuidelines || {})}`;
  const response = await customFetch("https://api.openai.com/v1/chat/completions", { method: "POST", headers: { Authorization: `Bearer ${record.credentials.apiKey}`, "Content-Type": "application/json", ...(record.credentials.projectId ? { "OpenAI-Project": record.credentials.projectId } : {}) }, body: JSON.stringify({ model: record.credentials.model || "gpt-4.1-mini", response_format: { type: "json_object" }, messages: [{ role: "user", content: prompt }] }), signal: AbortSignal.timeout(45000) });
  const payload = await response.json(); const text = payload.choices?.[0]?.message?.content || "";
  if (!response.ok) throw Object.assign(new Error("The AI provider rejected the generation request."), { statusCode: 502 });
  try { const parsed = JSON.parse(text); if (!Array.isArray(parsed.drafts)) throw new Error(); return { provider, drafts: parsed.drafts }; } catch { throw Object.assign(new Error("The AI provider returned an invalid response."), { statusCode: 502 }); }
}
