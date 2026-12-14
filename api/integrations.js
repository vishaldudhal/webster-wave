import crypto from "node:crypto";
import { INTEGRATIONS, assertSameOrigin, cleanCredentials, cleanCustomCredentials, cleanCustomDefinition, loadVault, publicVault, saveVault, vaultSession, verifyIntegration } from "./_vault.js";

const json = (res, status, payload, cookie = "") => { if (cookie) res.setHeader("Set-Cookie", cookie); res.status(status).json(payload); };
export default async function handler(req, res) {
  try {
    assertSameOrigin(req); const session = vaultSession(req); const vault = await loadVault(session.key); const id = String(req.body?.id || req.query?.id || "").toLowerCase();
    if (req.method === "GET") return json(res, 200, publicVault(vault), session.setCookie);
    if (req.method === "POST" && req.body?.action === "create") {
      const definition = cleanCustomDefinition(req.body?.definition); const customId = `custom_${crypto.randomUUID()}`;
      const credentials = cleanCustomCredentials(definition, req.body?.credentials);
      vault.integrations[customId] = { definition, credentials, status: "Saved", updatedAt: new Date().toISOString() };
      await saveVault(session.key, vault); return json(res, 201, publicVault(vault), session.setCookie);
    }
    const existingRecord = vault.integrations?.[id]; const isCustom = id.startsWith("custom_") && existingRecord?.definition;
    if (!INTEGRATIONS[id] && !isCustom) return json(res, 400, { error: "Unknown integration." }, session.setCookie);
    if (req.method === "PUT") {
      if (isCustom) {
        const definition = cleanCustomDefinition(req.body?.definition || existingRecord.definition);
        const prior = definition.authType === existingRecord.definition.authType ? existingRecord.credentials || {} : {};
        const incoming = cleanCustomCredentials(definition, req.body?.credentials, Object.keys(prior).length > 0);
        vault.integrations[id] = { definition, credentials: { ...prior, ...incoming }, status: "Saved", updatedAt: new Date().toISOString() };
      } else {
        const incoming = cleanCredentials(id, req.body?.credentials); const existing = vault.integrations[id]?.credentials || {};
        vault.integrations[id] = { credentials: { ...existing, ...incoming }, status: "Saved", updatedAt: new Date().toISOString() };
      }
      await saveVault(session.key, vault); return json(res, 200, publicVault(vault), session.setCookie);
    }
    if (req.method === "POST" && req.body?.action === "test") {
      const record = vault.integrations[id]; const noAuthCustom = record?.definition?.authType === "none";
      if (!record || (!noAuthCustom && (!record.credentials || !Object.keys(record.credentials).length))) return json(res, 409, { error: "Save credentials before testing." }, session.setCookie);
      try { await verifyIntegration(id, record.credentials, fetch, record.definition || null); record.status = "Verified"; } catch { record.status = "Error"; }
      record.updatedAt = new Date().toISOString(); await saveVault(session.key, vault);
      return json(res, record.status === "Verified" ? 200 : 422, { ...publicVault(vault), error: record.status === "Error" ? "Verification failed. Check the saved credentials." : undefined }, session.setCookie);
    }
    if (req.method === "DELETE") { delete vault.integrations[id]; await saveVault(session.key, vault); return json(res, 200, publicVault(vault), session.setCookie); }
    return json(res, 405, { error: "Method not allowed." }, session.setCookie);
  } catch (error) { return json(res, error.statusCode || 500, { error: error.message || "Server error." }); }
}
