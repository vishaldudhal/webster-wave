import assert from "node:assert/strict";
import test from "node:test";
import { cleanCustomDefinition, generateWithProvider, loadVault, publicVault, saveVault, verifyIntegration } from "../api/_vault.js";
import integrationsHandler from "../api/integrations.js";

const env = {
  SUPABASE_URL: "https://wave.supabase.test",
  SUPABASE_SERVICE_ROLE_KEY: "server-service-role-token",
  WAVE_INTEGRATION_ENCRYPTION_KEY: "test-encryption-key-with-enough-entropy",
  WAVE_SESSION_SECRET: "test-session-key-with-enough-entropy",
};

test("vault encrypts credentials at rest and exposes only last four characters", async () => {
  const memory = new Map(); const originalFetch = global.fetch;
  global.fetch = async (url, options) => {
    if (options.method === "POST") { const row = JSON.parse(options.body); memory.set(row.vault_id, row.encrypted_payload); return new Response("", { status: 201 }); }
    const key = decodeURIComponent(new URL(url).searchParams.get("vault_id").replace("eq.", ""));
    return new Response(JSON.stringify(memory.has(key) ? [{ encrypted_payload: memory.get(key) }] : []), { status: 200 });
  };
  try {
    const vault = { defaultProvider: "openai", integrations: { openai: { status: "Saved", updatedAt: "2026-12-14T00:00:00.000Z", credentials: { apiKey: "sk-server-only-9876" } } } };
    await saveVault("vault:test", vault, env);
    const stored = memory.get("vault:test");
    assert.equal(stored.includes("sk-server-only-9876"), false);
    const restored = await loadVault("vault:test", env); assert.deepEqual(restored, vault);
    const visible = publicVault(restored);
    assert.equal(JSON.stringify(visible).includes("sk-server-only-9876"), false);
    assert.deepEqual(visible.integrations.openai.fields.apiKey, { saved: true, last4: "9876", secret: true });
  } finally { global.fetch = originalFetch; }
});

test("provider tests use credentials server-side", async () => {
  let authorization = "";
  await verifyIntegration("openai", { apiKey: "sk-private" }, async (_url, options) => { authorization = options.headers.Authorization; return new Response("{}", { status: 200 }); });
  assert.equal(authorization, "Bearer sk-private");
});

test("generation uses confirmed OpenAI configuration without returning its key", async () => {
  const vault = { defaultProvider: "openai", integrations: { openai: { status: "Verified", credentials: { apiKey: "openai-private", model: "gpt-4.1-mini" } } } };
  const output = await generateWithProvider(vault, { topic: "A useful topic", formats: { LinkedIn: "Text post" }, brandGuidelines: {} }, async (url) => {
    assert.match(url, /openai\.com/);
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ drafts: [{ channel: "LinkedIn", caption: "Draft" }] }) } }] }), { status: 200 });
  });
  assert.equal(output.provider, "openai"); assert.equal(output.drafts[0].caption, "Draft"); assert.equal(JSON.stringify(output).includes("openai-private"), false);
});

test("integration API handles built-in and custom API connections without returning secrets", async () => {
  const originalFetch = global.fetch; const originalEnv = { ...process.env }; const memory = new Map();
  Object.assign(process.env, env, { WAVE_ALLOWED_ORIGIN: "https://wave.test", NODE_ENV: "test" });
  global.fetch = async (url, options = {}) => {
    if (String(url).startsWith(env.SUPABASE_URL)) {
      if (options.method === "POST") { const row = JSON.parse(options.body); memory.set(row.vault_id, row.encrypted_payload); return new Response("", { status: 201 }); }
      const key = decodeURIComponent(new URL(url).searchParams.get("vault_id").replace("eq.", ""));
      return new Response(JSON.stringify(memory.has(key) ? [{ encrypted_payload: memory.get(key) }] : []), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };
  const call = async (method, body = {}, query = {}, cookie = "") => {
    const result = { statusCode: 0, payload: null, headers: {} };
    const req = { method, body, query, headers: { origin: "https://wave.test", host: "wave.test", cookie } };
    const res = { setHeader: (key, value) => { result.headers[key] = value; }, status: (code) => { result.statusCode = code; return res; }, json: (payload) => { result.payload = payload; return res; } };
    await integrationsHandler(req, res); return result;
  };
  try {
    const listed = await call("GET"); const cookie = listed.headers["Set-Cookie"].split(";")[0]; assert.equal(listed.statusCode, 200);
    const saved = await call("PUT", { id: "openai", credentials: { apiKey: "sk-never-return-4321" } }, {}, cookie);
    assert.equal(saved.payload.integrations.openai.status, "Saved"); assert.equal(saved.payload.integrations.openai.fields.apiKey.last4, "4321"); assert.equal(JSON.stringify(saved.payload).includes("sk-never-return"), false);
    const tested = await call("POST", { id: "openai", action: "test" }, {}, cookie); assert.equal(tested.payload.integrations.openai.status, "Verified");
    const created = await call("POST", { action: "create", definition: { label: "Canva later", type: "api", category: "other", endpointUrl: "https://api.canva.com/rest/v1/users/me", method: "GET", authType: "bearer" }, credentials: { token: "canva-secret-7788" } }, {}, cookie);
    assert.equal(created.statusCode, 201); const custom = Object.values(created.payload.integrations).find((item) => item.custom);
    assert.equal(custom.fields.token.last4, "7788"); assert.equal(JSON.stringify(created.payload).includes("canva-secret"), false);
    const edited = await call("PUT", { id: custom.id, definition: { ...custom.definition, label: "Canva API" }, credentials: {} }, {}, cookie); assert.equal(edited.payload.integrations[custom.id].label, "Canva API");
    const customTested = await call("POST", { id: custom.id, action: "test" }, {}, cookie); assert.equal(customTested.payload.integrations[custom.id].status, "Verified");
    const publicConnection = await call("POST", { action: "create", definition: { label: "Public MCP", type: "mcp", category: "other", endpointUrl: "https://example.com/mcp", transport: "streamable_http", authType: "none" }, credentials: {} }, {}, cookie);
    const publicMcp = Object.values(publicConnection.payload.integrations).find((item) => item.label === "Public MCP"); const publicTest = await call("POST", { id: publicMcp.id, action: "test" }, {}, cookie); assert.equal(publicTest.payload.integrations[publicMcp.id].status, "Verified");
    const removed = await call("DELETE", {}, { id: "openai" }, cookie); assert.equal(removed.payload.integrations.openai.status, "Not configured");
  } finally { global.fetch = originalFetch; process.env = originalEnv; }
});

test("custom connections reject local and non-HTTPS endpoints", () => {
  assert.throws(() => cleanCustomDefinition({ label: "Unsafe", type: "api", category: "other", authType: "none", endpointUrl: "http://127.0.0.1/admin" }), /public HTTPS/);
  assert.throws(() => cleanCustomDefinition({ label: "Unsafe", type: "mcp", category: "other", authType: "none", endpointUrl: "https://localhost/mcp" }), /public HTTPS/);
});
