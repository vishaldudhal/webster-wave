import { assertSameOrigin, generateWithProvider, loadVault, vaultSession } from "./_vault.js";

export default async function handler(req, res) {
  try {
    assertSameOrigin(req); if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
    const session = vaultSession(req); if (session.setCookie) res.setHeader("Set-Cookie", session.setCookie);
    const vault = await loadVault(session.key); const body = req.body || {};
    if (!String(body.topic || "").trim() || !body.formats || typeof body.formats !== "object") return res.status(400).json({ error: "Topic and channel formats are required." });
    return res.status(200).json(await generateWithProvider(vault, body));
  } catch (error) { return res.status(error.statusCode || 500).json({ error: error.message || "Generation failed." }); }
}
