import { INTEGRATIONS, assertSameOrigin, cleanCredentials, loadVault, publicVault, saveVault, vaultSession, verifyIntegration } from "./_vault.js";

const json = (res, status, payload, cookie = "") => { if (cookie) res.setHeader("Set-Cookie", cookie); res.status(status).json(payload); };
export default async function handler(req, res) {
  try {
    assertSameOrigin(req); const session = vaultSession(req); const vault = await loadVault(session.key); const id = String(req.body?.id || req.query?.id || "").toLowerCase();
    if (req.method === "GET") return json(res, 200, publicVault(vault), session.setCookie);
    if (req.method === "PATCH") { const provider = req.body?.defaultProvider; if (!["openai", "gemini"].includes(provider)) return json(res, 400, { error: "Choose a valid default provider." }, session.setCookie); vault.defaultProvider = provider; await saveVault(session.key, vault); return json(res, 200, publicVault(vault), session.setCookie); }
    if (!INTEGRATIONS[id]) return json(res, 400, { error: "Unknown integration." }, session.setCookie);
    if (req.method === "PUT") {
      const incoming = cleanCredentials(id, req.body?.credentials); const existing = vault.integrations[id]?.credentials || {};
      vault.integrations[id] = { credentials: { ...existing, ...incoming }, status: "Saved", updatedAt: new Date().toISOString() };
      await saveVault(session.key, vault); return json(res, 200, publicVault(vault), session.setCookie);
    }
    if (req.method === "POST" && req.body?.action === "test") {
      const record = vault.integrations[id]; if (!record?.credentials || !Object.keys(record.credentials).length) return json(res, 409, { error: "Save credentials before testing." }, session.setCookie);
      try { await verifyIntegration(id, record.credentials); record.status = "Verified"; } catch { record.status = "Error"; }
      record.updatedAt = new Date().toISOString(); await saveVault(session.key, vault);
      return json(res, record.status === "Verified" ? 200 : 422, { ...publicVault(vault), error: record.status === "Error" ? "Verification failed. Check the saved credentials." : undefined }, session.setCookie);
    }
    if (req.method === "DELETE") { delete vault.integrations[id]; await saveVault(session.key, vault); return json(res, 200, publicVault(vault), session.setCookie); }
    return json(res, 405, { error: "Method not allowed." }, session.setCookie);
  } catch (error) { return json(res, error.statusCode || 500, { error: error.message || "Server error." }); }
}
