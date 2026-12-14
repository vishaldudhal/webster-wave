import crypto from "node:crypto";
import { clearSessionCookies, requireAdmin, setCookies } from "./_auth.js";
import { INTEGRATIONS, assertSameOrigin, cleanCredentials, cleanCustomCredentials, cleanCustomDefinition, publicVault, resolveUserVault, saveVault, verifyIntegration } from "./_vault.js";

const json = (res, status, payload) => res.status(status).json(payload);
export default async function handler(req, res) {
  try {
    assertSameOrigin(req); const auth = await requireAdmin(req); setCookies(res, auth.cookies); const { key, vault } = await resolveUserVault(req, auth.user); const id = String(req.body?.id || req.query?.id || "").toLowerCase();
    if (req.method === "GET") return json(res, 200, publicVault(vault));
    if (req.method === "POST" && req.body?.action === "create") {
      const definition = cleanCustomDefinition(req.body?.definition); const customId = `custom_${crypto.randomUUID()}`;
      const credentials = cleanCustomCredentials(definition, req.body?.credentials);
      vault.integrations[customId] = { definition, credentials, status: "Saved", updatedAt: new Date().toISOString() };
      await saveVault(key, vault); return json(res, 201, publicVault(vault));
    }
    const existingRecord = vault.integrations?.[id]; const isCustom = id.startsWith("custom_") && existingRecord?.definition;
    if (!INTEGRATIONS[id] && !isCustom) return json(res, 400, { error: "Unknown integration." });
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
      await saveVault(key, vault); return json(res, 200, publicVault(vault));
    }
    if (req.method === "POST" && req.body?.action === "test") {
      const record = vault.integrations[id]; const noAuthCustom = record?.definition?.authType === "none";
      if (!record || (!noAuthCustom && (!record.credentials || !Object.keys(record.credentials).length))) return json(res, 409, { error: "Save credentials before testing." });
      try { await verifyIntegration(id, record.credentials, fetch, record.definition || null); record.status = "Verified"; } catch { record.status = "Error"; }
      record.updatedAt = new Date().toISOString(); await saveVault(key, vault);
      return json(res, record.status === "Verified" ? 200 : 422, { ...publicVault(vault), error: record.status === "Error" ? "Verification failed. Check the saved credentials." : undefined });
    }
    if (req.method === "DELETE") { delete vault.integrations[id]; await saveVault(key, vault); return json(res, 200, publicVault(vault)); }
    return json(res, 405, { error: "Method not allowed." });
  } catch (error) { if (error.clearCookies) setCookies(res, clearSessionCookies()); return json(res, error.statusCode || 500, { error: error.message || "Server error." }); }
}
