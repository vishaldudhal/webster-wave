import { clearSessionCookies, requireAdmin, setCookies } from "./_auth.js";
import { assertSameOrigin, resolveUserVault } from "./_vault.js";
import { publishBlogArticle, uploadBlogImage } from "./_blog.js";

const json = (res, status, payload) => res.status(status).json(payload);

export default async function handler(req, res) {
  try {
    assertSameOrigin(req);
    const auth = await requireAdmin(req);
    setCookies(res, auth.cookies);
    if (req.method !== "POST" || !["publish", "upload-image"].includes(req.body?.action)) return json(res, 405, { error: "Method not allowed." });
    if (req.body.action === "upload-image") return json(res, 200, await uploadBlogImage(req.body?.image));
    const { vault } = await resolveUserVault(req, auth.user);
    const record = vault.integrations?.blog;
    if (!record?.credentials || record.status !== "Verified") return json(res, 409, { error: "Configure and verify the Blog integration before publishing." });
    const publication = await publishBlogArticle(record.credentials, req.body?.article);
    return json(res, 200, { publication });
  } catch (error) {
    if (error.clearCookies) setCookies(res, clearSessionCookies());
    return json(res, error.statusCode || 500, { error: error.message || "Server error." });
  }
}
