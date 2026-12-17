import { processDueBlogJobs } from "./_blog-schedule.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed." });
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: "Unauthorised." });
  try { return res.status(200).json({ ok: true, ...(await processDueBlogJobs()) }); }
  catch (error) { return res.status(error.statusCode || 500).json({ error: error.message || "Scheduled Blog processing failed." }); }
}
