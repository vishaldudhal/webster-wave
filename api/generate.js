import { clearSessionCookies, requireAdmin, setCookies } from "./_auth.js";
import { assertSameOrigin, generateWithProvider, resolveUserVault } from "./_vault.js";
import { CONTENT_CATEGORIES, MARKETING_CHANNELS, POST_FORMATS } from "../src/config.js";

export default async function handler(req, res) {
  try {
    assertSameOrigin(req); if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
    const auth = await requireAdmin(req); setCookies(res, auth.cookies); const { vault } = await resolveUserVault(req, auth.user); const body = req.body || {};
    const channels = Array.isArray(body.channels) ? body.channels : [];
    const selectionsValid = channels.length > 0 && channels.length <= MARKETING_CHANNELS.length && channels.every((channel) => MARKETING_CHANNELS.includes(channel) && CONTENT_CATEGORIES[channel]?.includes(body.categories?.[channel]) && POST_FORMATS[channel]?.includes(body.formats?.[channel]));
    if (String(body.topic || "").trim().length < 15 || !selectionsValid) return res.status(400).json({ error: "A detailed topic, channel category and channel format are required." });
    return res.status(200).json(await generateWithProvider(vault, body));
  } catch (error) { if (error.clearCookies) setCookies(res, clearSessionCookies()); return res.status(error.statusCode || 500).json({ error: error.message || "Generation failed." }); }
}
