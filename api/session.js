import { assertSameOrigin } from "./_vault.js";
import { clearSessionCookies, publicUser, requireAdmin, revokeSession, setCookies, signInWithPassword } from "./_auth.js";

export default async function handler(req, res) {
  try {
    assertSameOrigin(req);
    if (req.method === "POST") {
      const session = await signInWithPassword(req.body?.email, req.body?.password); setCookies(res, session.cookies);
      return res.status(200).json({ user: publicUser(session.user) });
    }
    if (req.method === "GET") {
      const session = await requireAdmin(req); setCookies(res, session.cookies);
      return res.status(200).json({ user: publicUser(session.user) });
    }
    if (req.method === "DELETE") {
      await revokeSession(req); setCookies(res, clearSessionCookies()); return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: "Method not allowed." });
  } catch (error) {
    if (error.clearCookies || error.statusCode === 401) setCookies(res, clearSessionCookies());
    return res.status(error.statusCode || 500).json({ error: error.message || "Authentication failed." });
  }
}
