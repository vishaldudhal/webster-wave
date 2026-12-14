import crypto from "node:crypto";

export const INTEGRATIONS = {
  openai: { label: "ChatGPT (OpenAI)", group: "ai", fields: ["apiKey"] },
  gemini: { label: "Gemini", group: "ai", fields: ["apiKey"] },
  instagram: { label: "Instagram", group: "channel", fields: ["accessToken", "accountId"] },
  facebook: { label: "Facebook", group: "channel", fields: ["accessToken", "pageId"] },
  x: { label: "X", group: "channel", fields: ["accessToken", "clientId", "clientSecret"] },
  linkedin: { label: "LinkedIn", group: "channel", fields: ["accessToken", "organizationId"] },
  blog: { label: "Blog", group: "channel", fields: ["endpointUrl", "apiKey"] },
};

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
  const response = await fetch(url, { ...options, headers: { apikey: serviceRole, Authorization: `Bearer ${serviceRole}`, "Content-Type": "application/json", ...(options.headers || {}) } });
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
      fields: Object.fromEntries(definition.fields.map((field) => [field, record?.credentials?.[field] ? { saved: true, last4: lastFour(record.credentials[field]) } : { saved: false, last4: "" }])),
    };
  }
  return { defaultProvider: ["openai", "gemini"].includes(vault.defaultProvider) ? vault.defaultProvider : "openai", integrations };
}

export function cleanCredentials(id, credentials = {}) {
  const definition = INTEGRATIONS[id];
  if (!definition) throw Object.assign(new Error("Unknown integration."), { statusCode: 400 });
  const cleaned = Object.fromEntries(definition.fields.map((field) => [field, String(credentials[field] || "").trim()]).filter(([, value]) => value));
  if (!Object.keys(cleaned).length) throw Object.assign(new Error("Enter at least one credential before saving."), { statusCode: 400 });
  if (id === "blog" && cleaned.endpointUrl) { try { new URL(cleaned.endpointUrl); } catch { throw Object.assign(new Error("Enter a valid Blog endpoint URL."), { statusCode: 400 }); } }
  return cleaned;
}

async function providerRequest(id, credentials, customFetch = fetch) {
  const options = { headers: {}, signal: AbortSignal.timeout(12000) }; let url = "";
  if (id === "openai") { url = "https://api.openai.com/v1/models"; options.headers.Authorization = `Bearer ${credentials.apiKey}`; }
  if (id === "gemini") url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(credentials.apiKey || "")}`;
  if (["instagram", "facebook"].includes(id)) { url = `https://graph.facebook.com/v22.0/me?access_token=${encodeURIComponent(credentials.accessToken || "")}`; }
  if (id === "x") { url = "https://api.x.com/2/users/me"; options.headers.Authorization = `Bearer ${credentials.accessToken}`; }
  if (id === "linkedin") { url = "https://api.linkedin.com/v2/userinfo"; options.headers.Authorization = `Bearer ${credentials.accessToken}`; options.headers["LinkedIn-Version"] = "202501"; }
  if (id === "blog") { url = credentials.endpointUrl; options.headers.Authorization = `Bearer ${credentials.apiKey}`; }
  if (!url) throw new Error("This integration cannot be tested.");
  const response = await customFetch(url, options);
  if (!response.ok) throw new Error("Credentials were rejected by the provider.");
}
export async function verifyIntegration(id, credentials, customFetch = fetch) { await providerRequest(id, credentials, customFetch); return true; }

export async function generateWithProvider(vault, input, customFetch = fetch) {
  const provider = vault.defaultProvider || "openai"; const record = vault.integrations?.[provider];
  if (!record?.credentials?.apiKey) throw Object.assign(new Error("Configure and save the default AI provider in Settings before generating."), { statusCode: 409 });
  const prompt = `Create channel-specific content as strict JSON. Return {"drafts":[...]}. Each draft needs channel, format, caption, hashtags. Blog also needs title, summary, body, seoTitle, seoDescription, slug. Topic: ${input.topic}. Channels/formats: ${JSON.stringify(input.formats)}. Instructions: ${input.extraInstructions || "None"}. Brand guidelines: ${JSON.stringify(input.brandGuidelines || {})}`;
  let response; let text = "";
  if (provider === "openai") {
    response = await customFetch("https://api.openai.com/v1/chat/completions", { method: "POST", headers: { Authorization: `Bearer ${record.credentials.apiKey}`, "Content-Type": "application/json" }, body: JSON.stringify({ model: "gpt-4.1-mini", response_format: { type: "json_object" }, messages: [{ role: "user", content: prompt }] }), signal: AbortSignal.timeout(45000) });
    const payload = await response.json(); text = payload.choices?.[0]?.message?.content || "";
  } else {
    response = await customFetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(record.credentials.apiKey)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json" } }), signal: AbortSignal.timeout(45000) });
    const payload = await response.json(); text = payload.candidates?.[0]?.content?.parts?.[0]?.text || "";
  }
  if (!response.ok) throw Object.assign(new Error("The AI provider rejected the generation request."), { statusCode: 502 });
  try { const parsed = JSON.parse(text); if (!Array.isArray(parsed.drafts)) throw new Error(); return { provider, drafts: parsed.drafts }; } catch { throw Object.assign(new Error("The AI provider returned an invalid response."), { statusCode: 502 }); }
}
