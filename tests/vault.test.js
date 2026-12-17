import assert from "node:assert/strict";
import test from "node:test";
import { cleanCustomDefinition, generateWithProvider, loadVault, publicVault, saveVault, userVaultKey, verifyIntegration } from "../api/_vault.js";
import { BLOG_CATEGORIES, cleanBlogArticle, cleanBlogImage, publishBlogArticle, uploadBlogImage } from "../api/_blog.js";
import { cleanBlogSchedule, processDueBlogJobs, scheduleBlogArticle } from "../api/_blog-schedule.js";
import blogHandler from "../api/blog.js";
import integrationsHandler from "../api/integrations.js";
import sessionHandler from "../api/session.js";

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

test("blog publishing validates the Webster contract and keeps the token server-side", async () => {
  const article = { title: "A practical digital improvement guide", slug: "practical-digital-improvement", excerpt: "A practical guide for growing teams that need clearer digital systems.", body: `# A practical guide\n\n${"Useful Markdown guidance for growing businesses. ".repeat(8)}`, category: "Business Technology", tags: ["WebsterSolutions", "DigitalGrowth"], heroImageUrl: "https://images.example.com/hero.webp", seoTitle: "A practical digital improvement guide", seoDescription: "Practical steps for improving digital systems.", status: "published", target: "production", dryRun: true };
  let authorization = ""; let sent;
  const result = await publishBlogArticle({ endpointUrl: "https://example.com/api/blog/publish", apiKey: "blog-token-private" }, article, async (_url, options) => {
    authorization = options.headers.Authorization; sent = JSON.parse(options.body);
    return new Response(JSON.stringify({ success: true, slug: sent.slug, url: `https://webster.co.in/blog/${sent.slug}`, publishedAt: "2026-12-16T12:00:00.000Z", status: "published", target: "production", build: "started", live: "after_build" }), { status: 200 });
  });
  assert.deepEqual(BLOG_CATEGORIES, ["Web Design", "Applications", "Wordpress", "AI", "Digital Marketing", "E-Commerce", "Business Technology"]);
  assert.equal(authorization, "Bearer blog-token-private"); assert.equal(sent.dryRun, true); assert.equal(result.build, "started"); assert.equal(result.live, "after_build"); assert.equal(JSON.stringify(result).includes("blog-token-private"), false);
  assert.throws(() => cleanBlogArticle({ ...article, category: "Educational" }), /supported Webster Blog category/);
  assert.throws(() => cleanBlogArticle({ ...article, heroImageUrl: "data:image/png;base64,test" }), /public HTTPS hero image URL/);
  assert.throws(() => cleanBlogArticle({ ...article, body: `<script>alert(1)</script>${article.body}` }), /Markdown only/);
  assert.doesNotThrow(() => cleanBlogArticle({ ...article, body: `${article.body}\n\nRead <https://webster.co.in> for more.` }));
});

test("blog publishing retries the same slug with PUT when the build did not start", async () => {
  const article = { title: "A practical retry guide", slug: "practical-retry-guide", excerpt: "A practical retry guide for a production publishing workflow.", body: `# Retry guide\n\n${"Useful Markdown guidance for reliable publishing systems. ".repeat(8)}`, category: "Business Technology", heroImageUrl: "https://images.example.com/hero.webp" };
  const methods = [];
  const result = await publishBlogArticle({ endpointUrl: "https://example.com/api/blog/publish", apiKey: "private" }, article, async (_url, options) => {
    methods.push(options.method); const build = options.method === "POST" ? "not_started" : "started_by_hook";
    return new Response(JSON.stringify({ success: true, slug: article.slug, url: `https://webster.co.in/blog/${article.slug}`, status: "published", target: "production", build, live: build === "not_started" ? "build_not_started" : "after_build" }), { status: 200 });
  });
  assert.deepEqual(methods, ["POST", "PUT"]); assert.equal(result.retriedBuild, true); assert.equal(result.build, "started_by_hook");
});

test("blog publishing updates an existing slug only when conflict recovery is explicit", async () => {
  const article = { title: "An existing practical digital guide", slug: "existing-practical-digital-guide", excerpt: "A practical guide for growing teams improving existing digital systems.", body: `# Existing guide\n\n${"Useful Markdown guidance for growing businesses. ".repeat(8)}`, category: "Business Technology", heroImageUrl: "https://images.example.com/existing.webp" };
  const methods = [];
  const result = await publishBlogArticle({ endpointUrl: "https://example.com/api/blog/publish", apiKey: "private" }, article, async (_url, options) => { methods.push(options.method); if (options.method === "POST") return new Response(JSON.stringify({ error: "conflict" }), { status: 409 }); return new Response(JSON.stringify({ success: true, slug: article.slug, url: `https://example.com/blog/${article.slug}`, status: "published", target: "production", build: "started", live: "after_build" }), { status: 200 }); }, { recoverConflict: true });
  assert.deepEqual(methods, ["POST", "PUT"]); assert.equal(result.recoveredConflict, true);
});

test("scheduled Blogs remain encrypted server-side and publish when due", async () => {
  const originalFetch = global.fetch; const memory = new Map(); const key = userVaultKey("scheduled-admin", env); const scheduledFor = new Date(Date.now() + 2 * 60_000).toISOString();
  global.fetch = async (url, options = {}) => {
    if (String(url).startsWith(env.SUPABASE_URL)) {
      if (options.method === "POST") { const row = JSON.parse(options.body); memory.set(row.vault_id, row.encrypted_payload); return new Response("", { status: 201 }); }
      const query = new URL(url).searchParams; const filter = query.get("vault_id");
      if (filter?.startsWith("eq.")) { const id = decodeURIComponent(filter.slice(3)); return new Response(JSON.stringify(memory.has(id) ? [{ encrypted_payload: memory.get(id) }] : []), { status: 200 }); }
      return new Response(JSON.stringify([...memory].map(([vault_id, encrypted_payload]) => ({ vault_id, encrypted_payload }))), { status: 200 });
    }
    throw new Error(`Unexpected request: ${url}`);
  };
  const article = { title: "A scheduled practical digital guide", slug: "scheduled-practical-digital-guide", excerpt: "A practical scheduled guide for growing teams improving digital systems.", body: `# Scheduled guide\n\n${"Useful Markdown guidance for growing businesses. ".repeat(8)}`, category: "Business Technology", heroImageUrl: "https://images.example.com/scheduled.webp" };
  try {
    const vault = { integrations: { blog: { status: "Verified", credentials: { endpointUrl: "https://example.com/api/blog/publish", apiKey: "scheduled-private-token" } } } };
    await saveVault(key, vault, env); const job = await scheduleBlogArticle(key, vault, article, scheduledFor, env); assert.equal(job.status, "scheduled"); assert.equal(memory.get(key).includes(article.title), false);
    const due = new Date(Date.parse(scheduledFor) + 60_000);
    const first = await processDueBlogJobs(env, async (_url, options) => new Response(JSON.stringify({ success: true, slug: article.slug, url: `https://example.com/blog/${article.slug}`, publishedAt: due.toISOString(), status: "published", target: "production", build: "started", live: "after_build" }), { status: 200 }), due);
    let stored = await loadVault(key, env); assert.equal(first.submitted, 1, stored.blogJobs[0].error); assert.equal(stored.blogJobs[0].status, "publishing");
    const second = await processDueBlogJobs(env, async () => new Response("ok", { status: 200 }), new Date(due.getTime() + 60_000));
    assert.equal(second.published, 1); stored = await loadVault(key, env); assert.equal(stored.blogJobs[0].status, "published");
    assert.throws(() => cleanBlogSchedule(article, new Date(Date.now() - 60_000).toISOString()), /at least one minute/);
  } finally { global.fetch = originalFetch; }
});

test("blog hero images upload to a private-service public Supabase bucket", async () => {
  const calls = []; const image = `data:image/png;base64,${Buffer.from("small-png-fixture").toString("base64")}`;
  const result = await uploadBlogImage({ dataUrl: image, slug: "Useful Blog Guide" }, env, async (url, options) => {
    calls.push({ url: String(url), options });
    if (String(url).endsWith("/storage/v1/bucket/wave-blog-assets")) return new Response("{}", { status: 400 });
    return new Response("{}", { status: 200 });
  });
  assert.equal(calls.length, 3); assert.equal(calls[1].options.headers.Authorization, `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`);
  assert.equal(calls[2].options.headers["Content-Type"], "image/png"); assert.match(result.url, /\/storage\/v1\/object\/public\/wave-blog-assets\/published\/useful-blog-guide-.+\.png$/);
  assert.throws(() => cleanBlogImage({ dataUrl: "data:image/svg+xml;base64,dGVzdA==" }), /JPEG, PNG or WebP/);
});

test("blog API publishes with the authenticated user's verified encrypted integration", async () => {
  const originalFetch = global.fetch; const originalEnv = { ...process.env }; const memory = new Map(); let upstreamAuthorization = "";
  Object.assign(process.env, env, { WAVE_ALLOWED_ORIGIN: "https://wave.test", NODE_ENV: "test" });
  global.fetch = async (url, options = {}) => {
    if (String(url).includes("/auth/v1/user")) return new Response(JSON.stringify({ id: "admin-user", email: "admin@example.com" }), { status: 200 });
    if (String(url).startsWith(env.SUPABASE_URL)) {
      if (options.method === "POST") { const row = JSON.parse(options.body); memory.set(row.vault_id, row.encrypted_payload); return new Response("", { status: 201 }); }
      const key = decodeURIComponent(new URL(url).searchParams.get("vault_id").replace("eq.", ""));
      return new Response(JSON.stringify(memory.has(key) ? [{ encrypted_payload: memory.get(key) }] : []), { status: 200 });
    }
    upstreamAuthorization = options.headers.Authorization;
    return new Response(JSON.stringify({ success: true, slug: "server-adapter", url: "https://webster.co.in/blog/server-adapter", publishedAt: "2026-12-16T12:00:00.000Z", status: "published", target: "production", live: false }), { status: 200 });
  };
  const article = { title: "Server adapter article", slug: "server-adapter", excerpt: "A sufficiently detailed excerpt for the server adapter article.", body: `# Server adapter\n\n${"Useful Markdown guidance for growing businesses. ".repeat(8)}`, category: "Web Design", heroImageUrl: "https://images.example.com/hero.webp" };
  const result = { statusCode: 0, payload: null, headers: {} };
  const req = { method: "POST", body: { action: "publish", article }, query: {}, headers: { origin: "https://wave.test", host: "wave.test", cookie: "wave_access=valid-admin-token" } };
  const res = { getHeader: (key) => result.headers[key], setHeader: (key, value) => { result.headers[key] = value; }, status: (code) => { result.statusCode = code; return res; }, json: (payload) => { result.payload = payload; return res; } };
  try {
    await saveVault(userVaultKey("admin-user", env), { integrations: { blog: { status: "Verified", credentials: { endpointUrl: "https://example.com/api/blog/publish", apiKey: "route-private-token" } } } }, env);
    await blogHandler(req, res);
    assert.equal(result.statusCode, 200); assert.equal(result.payload.publication.slug, "server-adapter"); assert.equal(upstreamAuthorization, "Bearer route-private-token"); assert.equal(JSON.stringify(result.payload).includes("route-private-token"), false);
  } finally { global.fetch = originalFetch; process.env = originalEnv; }
});

test("generation uses confirmed OpenAI configuration without returning its key", async () => {
  const vault = { defaultProvider: "openai", integrations: { openai: { status: "Verified", credentials: { apiKey: "openai-private", model: "gpt-4.1-mini" } } } };
  let requestBody;
  const output = await generateWithProvider(vault, { topic: "A useful topic", channels: ["LinkedIn"], categories: { LinkedIn: "Educational" }, formats: { LinkedIn: "Text post" }, creativeReferences: { links: [], files: [{ name: "style.png", type: "image/png", size: 4, dataUrl: "data:image/png;base64,dGVzdA==" }] }, contentToUse: { links: [], files: [{ name: "brief.pdf", type: "application/pdf", size: 4, dataUrl: "data:application/pdf;base64,dGVzdA==" }] }, brandGuidelines: {} }, async (url, options) => {
    assert.match(url, /openai\.com\/v1\/responses/); requestBody = JSON.parse(options.body);
    return new Response(JSON.stringify({ output: [{ content: [{ type: "output_text", text: JSON.stringify({ drafts: [{ channel: "LinkedIn", category: "Educational", format: "Text post", caption: "Draft" }] }) }] }] }), { status: 200 });
  });
  const content = requestBody.input[0].content; assert.equal(content.some((item) => item.type === "input_image"), true); assert.equal(content.some((item) => item.type === "input_file"), true); assert.match(content[0].text, /inspiration only/); assert.match(content[0].text, /source material/);
  assert.equal(output.provider, "openai"); assert.equal(output.drafts[0].caption, "Draft"); assert.equal(JSON.stringify(output).includes("openai-private"), false);
});

test("generation blocks private reference URLs before calling OpenAI", async () => {
  const vault = { integrations: { openai: { credentials: { apiKey: "openai-private" } } } }; let providerCalled = false;
  await assert.rejects(() => generateWithProvider(vault, { topic: "A detailed useful topic", channels: ["Blog"], categories: { Blog: "Educational" }, formats: { Blog: "Article" }, creativeReferences: { links: "https://localhost/private", files: [] }, contentToUse: { links: [], files: [] } }, async () => { providerCalled = true; return new Response("{}", { status: 200 }); }), /public HTTPS reference URL/);
  assert.equal(providerCalled, false);
});

test("integration API handles built-in and custom API connections without returning secrets", async () => {
  const originalFetch = global.fetch; const originalEnv = { ...process.env }; const memory = new Map();
  Object.assign(process.env, env, { WAVE_ALLOWED_ORIGIN: "https://wave.test", NODE_ENV: "test" });
  global.fetch = async (url, options = {}) => {
    if (String(url).includes("/auth/v1/user")) return new Response(JSON.stringify({ id: "admin-user", email: "admin@example.com" }), { status: 200 });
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
    const unauthorized = await call("GET"); assert.equal(unauthorized.statusCode, 401);
    const cookie = "wave_access=valid-admin-token"; const listed = await call("GET", {}, {}, cookie); assert.equal(listed.statusCode, 200);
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

test("session API signs in, restores and clears an HttpOnly admin session", async () => {
  const originalFetch = global.fetch; const originalEnv = { ...process.env };
  Object.assign(process.env, env, { WAVE_ALLOWED_ORIGIN: "https://wave.test", NODE_ENV: "test" });
  global.fetch = async (url, options = {}) => {
    if (String(url).includes("grant_type=password")) return new Response(JSON.stringify({ access_token: "access-secret", refresh_token: "refresh-secret", expires_in: 3600, user: { id: "admin-user", email: "admin@example.com" } }), { status: 200 });
    if (String(url).includes("/auth/v1/user")) return new Response(JSON.stringify({ id: "admin-user", email: "admin@example.com" }), { status: 200 });
    if (String(url).includes("/auth/v1/logout")) return new Response("{}", { status: 204 });
    return new Response("{}", { status: 500 });
  };
  const call = async (method, body = {}, cookie = "") => {
    const result = { statusCode: 0, payload: null, headers: {} }; const req = { method, body, headers: { origin: "https://wave.test", host: "wave.test", cookie } };
    const res = { getHeader: (key) => result.headers[key], setHeader: (key, value) => { result.headers[key] = value; }, status: (code) => { result.statusCode = code; return res; }, json: (payload) => { result.payload = payload; return res; } };
    await sessionHandler(req, res); return result;
  };
  try {
    const signedIn = await call("POST", { email: "admin@example.com", password: "not-returned" }); assert.equal(signedIn.statusCode, 200); assert.equal(signedIn.payload.user.email, "admin@example.com"); assert.equal(JSON.stringify(signedIn.payload).includes("secret"), false);
    assert.equal(signedIn.headers["Set-Cookie"].length, 2); assert.match(signedIn.headers["Set-Cookie"][0], /HttpOnly/);
    const restored = await call("GET", {}, "wave_access=access-secret; wave_refresh=refresh-secret"); assert.equal(restored.statusCode, 200);
    const signedOut = await call("DELETE", {}, "wave_access=access-secret"); assert.equal(signedOut.statusCode, 200); assert.match(signedOut.headers["Set-Cookie"][0], /Max-Age=0/);
  } finally { global.fetch = originalFetch; process.env = originalEnv; }
});

test("custom connections reject local and non-HTTPS endpoints", () => {
  assert.throws(() => cleanCustomDefinition({ label: "Unsafe", type: "api", category: "other", authType: "none", endpointUrl: "http://127.0.0.1/admin" }), /public HTTPS/);
  assert.throws(() => cleanCustomDefinition({ label: "Unsafe", type: "mcp", category: "other", authType: "none", endpointUrl: "https://localhost/mcp" }), /public HTTPS/);
});
