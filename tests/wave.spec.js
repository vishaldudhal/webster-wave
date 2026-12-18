import { expect, test } from "@playwright/test";

const iso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const shifted = (days) => { const date = new Date(); date.setDate(date.getDate() + days); return iso(date); };
const nextWeekday = (weekday, extraWeeks = 0) => { const date = new Date(); date.setHours(12, 0, 0, 0); date.setDate(date.getDate() + ((weekday - date.getDay() + 7) % 7) + (extraWeeks * 7)); return iso(date); };
const currentWeekday = (offset) => { const date = new Date(); date.setHours(12, 0, 0, 0); date.setDate(date.getDate() - ((date.getDay() + 6) % 7) + offset); return iso(date); };
const topic = "Why growing businesses lose customers to digital friction";
const imageFile = { name: "replacement.svg", mimeType: "image/svg+xml", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="#255c44"/></svg>') };

async function mockIntegrationApi(page) {
  await page.route("**/api/session", async (route) => {
    if (route.request().method() === "DELETE") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ user: { id: "admin-user", email: "admin@example.com" } }) });
  });
  let vault = { defaultProvider: "openai", integrations: Object.fromEntries(["openai", "instagram", "facebook", "x", "linkedin", "blog"].map((id) => [id, { id, label: id === "openai" ? "OpenAI (GPT)" : id === "x" ? "X (Twitter)" : id[0].toUpperCase() + id.slice(1), status: "Not configured", updatedAt: "", fields: {} }])) };
  const secretNames = new Set(["apiKey", "accessToken", "clientSecret", "token", "password"]);
  const fieldsFor = (credentials) => Object.fromEntries(Object.entries(credentials).map(([name, value]) => [name, secretNames.has(name) ? { saved: true, last4: String(value).slice(-4), secret: true } : { saved: true, value: String(value), secret: false }]));
  await page.route("**/api/integrations**", async (route) => {
    const request = route.request(); const method = request.method(); const body = request.postDataJSON?.() || {}; const url = new URL(request.url()); const id = body.id || url.searchParams.get("id");
    if (method === "PUT") vault.integrations[id] = { ...vault.integrations[id], definition: body.definition || vault.integrations[id].definition, status: "Saved", updatedAt: new Date().toISOString(), fields: { ...vault.integrations[id].fields, ...fieldsFor(body.credentials) } };
    if (method === "POST") {
      if (body.action === "create") { const customId = "custom_mock"; vault.integrations[customId] = { id: customId, custom: true, label: body.definition.label, definition: body.definition, status: "Saved", updatedAt: new Date().toISOString(), fields: fieldsFor(body.credentials) }; return route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify(vault) }); }
      const failed = id === "x" && vault.integrations[id].fields?.accessToken?.last4 === "fail";
      vault.integrations[id] = { ...vault.integrations[id], status: failed ? "Error" : "Verified", updatedAt: new Date().toISOString() };
      if (failed) return route.fulfill({ status: 422, contentType: "application/json", body: JSON.stringify({ ...vault, error: "Verification failed. Check the saved credentials." }) });
    }
    if (method === "DELETE") { if (vault.integrations[id]?.custom) delete vault.integrations[id]; else vault.integrations[id] = { ...vault.integrations[id], status: "Not configured", updatedAt: "", fields: {} }; }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(vault) });
  });
  await page.route("**/api/generate", async (route) => {
    const body = route.request().postDataJSON(); const drafts = Object.entries(body.formats).map(([channel, format]) => channel === "Blog" ? { channel, category: body.categories[channel], format, title: body.topic, summary: "A practical summary", body: `${body.topic}\n\n${"Detailed practical guidance for growing businesses. ".repeat(30)}`, seoTitle: `${body.topic} | Webster Solutions`, seoDescription: "A practical guide.", slug: "digital-friction", caption: "", hashtags: "" } : { channel, category: body.categories[channel], format, caption: `${body.topic}\n\nAI-generated ${channel} guidance.`, hashtags: "#WebsterSolutions" });
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ provider: vault.defaultProvider, drafts }) });
  });
  await page.route("**/api/blog", async (route) => {
    const request = route.request(); if (request.method() === "GET") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ jobs: [] }) });
    const body = request.postDataJSON();
    if (body.action === "upload-image") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ url: "https://wave.supabase.test/storage/v1/object/public/wave-blog-assets/published/digital-friction.webp" }) });
    if (body.action === "check-live") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ live: false }) });
    if (body.action === "schedule") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ job: { id: "scheduled-blog-job", title: body.article.title, slug: body.article.slug, scheduledFor: body.scheduledFor, status: "scheduled", attempts: 0, publication: null, error: "", createdAt: new Date().toISOString(), completedAt: "" } }) });
    if (body.action === "cancel-schedule") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ job: { id: body.jobId, status: "cancelled" } }) });
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ publication: { success: true, slug: body.article.slug, url: `https://webster.co.in/blog/${body.article.slug}`, publishedAt: new Date().toISOString(), status: "published", target: "production", build: "started", live: "after_build" } }) });
  });
}

test("administrator signs in with email and password and can sign out", async ({ page }) => {
  let authenticated = false;
  await page.route("**/api/session", async (route) => {
    const method = route.request().method(); const body = route.request().postDataJSON?.() || {};
    if (method === "GET" && !authenticated) return route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: "Your session has expired. Sign in again." }) });
    if (method === "POST" && (body.email !== "admin@example.com" || body.password !== "correct-password")) return route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: "Invalid email or password." }) });
    if (method === "POST") authenticated = true;
    if (method === "DELETE") { authenticated = false; return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) }); }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ user: { id: "admin-user", email: "admin@example.com" } }) });
  });
  await page.goto("/"); await expect(page.getByRole("heading", { name: "Sign in to WAVE" })).toBeVisible();
  await page.locator("#loginEmail").fill("admin@example.com"); await page.locator("#loginPassword").fill("wrong"); await page.getByRole("button", { name: "Sign in" }).click(); await expect(page.getByRole("alert")).toHaveText("Invalid email or password.");
  await page.locator("#loginPassword").fill("correct-password"); await page.getByRole("button", { name: "Sign in" }).click(); await expect(page.getByRole("button", { name: "Overview", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click(); await expect(page.getByRole("heading", { name: "Sign in to WAVE" })).toBeVisible();
});

async function start(page, activities = [], settings = {}) {
  await mockIntegrationApi(page);
  await page.addInitScript(({ activities, settings }) => {
    localStorage.setItem("webster.wave.session.v1", "active");
    localStorage.setItem("growth30.planner.v1", JSON.stringify({ schemaVersion: 16, profile: { name: "Control QA", email: "qa@webster.co.in", role: "Content Lead" }, settings: { notificationReviews: true, notificationPublishing: true, ...settings }, activities }));
  }, { activities, settings });
  await page.goto("/");
}
const oldPost = (id, title, date, channels, status = "Ready for Review") => ({ id, kind: "content", title, topic: title, date, time: "10:00", channels, channelDrafts: channels.map((channel) => ({ channel, status })) });
const formattedPost = (id, title, date, channel, format) => ({ ...oldPost(id, title, date, [channel], "Scheduled"), channelDrafts: [{ channel, format, status: "Scheduled" }] });
async function generate(page, channels = { LinkedIn: "Carousel (PDF)", Instagram: "Carousel" }) {
  await page.getByRole("button", { name: /Generate posts/ }).first().click();
  await page.locator("#postTopic").fill(topic);
  for (const [channel, format] of Object.entries(channels)) {
    await page.locator(`[data-channel="${channel}"]`).click();
    await page.locator(`[data-format="${channel}"]`).selectOption(format);
  }
  await page.getByRole("button", { name: "Continue" }).click();
  await page.locator("#publishDate").fill(shifted(1));
  await page.locator("#publishTime").fill("10:00");
  await page.getByRole("button", { name: "Generate drafts" }).click();
  await expect(page.getByRole("button", { name: "Back to posts" })).toBeVisible();
}

test("schema migration preserves real posts and adds refinement defaults", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("webster.wave.session.v1", "active");
    localStorage.setItem("growth30.planner.v1", JSON.stringify({ schemaVersion: 13, profile: { name: "Vishal", role: "Business Development" }, activities: [
      { id: "bd", title: "Call prospect", kind: "activity" },
      { id: "wave-demo-one", title: "Demo", kind: "content", channels: ["X"] },
      { id: "real", kind: "content", title: "Real social post", topic: "Real social post", date: "2027-01-01", time: "10:00", channels: ["LinkedIn"], channelDrafts: [{ channel: "LinkedIn", status: "Ready for Review" }] },
    ] }));
  });
  await page.goto("/");
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("growth30.planner.v1")));
  expect(stored.schemaVersion).toBe(20);
  expect(stored.activities.map((post) => post.id)).toEqual(["real"]);
  expect(stored.bdSchedule.templates.map((item) => item.title)).toEqual(["Local Business Development", "Past Clients and Existing Network", "Partnerships and Direct Outreach", "Marketing", "Follow-ups and Events & Networking"]);
  expect(stored.profile.role).toBe("Social Media Manager");
  expect(stored.settings.brandGuidelines.company).toContain("Webster Solutions");
  expect(stored.settings.notificationSuccess).toBe(true);
});

test("overview removes publishing metrics while post quick actions remain compact", async ({ page }) => {
  await start(page, [oldPost("review", "Review this complete title without truncation", shifted(1), ["LinkedIn"]), oldPost("approved", "Approved post", shifted(2), ["Instagram"], "Approved")]);
  await expect(page.locator(".metric-grid, .metric-card")).toHaveCount(0);
  await page.getByRole("button", { name: "Posts", exact: true }).click();
  await expect(page.getByText("Review this complete title without truncation", { exact: true })).toBeVisible();
  await page.locator(".post-row").filter({ hasText: "Review this complete title without truncation" }).locator(".quick-menu summary").click();
  await page.getByRole("button", { name: "Duplicate" }).click();
  await expect(page.getByRole("heading", { name: /copy/ })).toBeVisible();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("growth30.planner.v1")));
  expect(stored.activities).toHaveLength(3);
});

test("overview weekly planner mirrors calendar-backed BD and content once", async ({ page }) => {
  const activities = [
    formattedPost("mon-story", "Monday story", currentWeekday(0), "Instagram", "Story"),
    formattedPost("tue-blog", "Tuesday blog", currentWeekday(1), "Blog", "Article"),
    formattedPost("tue-story", "Tuesday story", currentWeekday(1), "Facebook", "Story"),
    formattedPost("wed-story", "Wednesday story", currentWeekday(2), "Instagram", "Story"),
    formattedPost("thu-social", "Thursday social post", currentWeekday(3), "LinkedIn", "Image post"),
    formattedPost("thu-story", "Thursday story", currentWeekday(3), "Instagram", "Story"),
    formattedPost("fri-story", "Friday story", currentWeekday(4), "Facebook", "Story"),
    formattedPost("sat-reel", "Saturday reel", currentWeekday(5), "Instagram", "Reel"),
    formattedPost("sat-story", "Saturday story", currentWeekday(5), "Instagram", "Story"),
  ];
  await start(page, activities);
  const planner = page.getByLabel("Monday to Saturday Weekly Planner");
  await expect(planner).toBeVisible();
  await expect(planner.locator(".planner-day")).toHaveCount(6);
  for (const label of ["Local BD", "Research & Planning", "Past Clients & Network", "Publish Blog", "Partnerships & Outreach", "Content Creation", "Email & WhatsApp", "Social Post", "Follow-ups", "Video Creation", "Events & Ads Review", "Reel / Short"]) await expect(planner.getByText(label, { exact: true })).toBeVisible();
  await expect(planner.getByText("Story", { exact: true })).toHaveCount(6);
  for (const post of activities) await expect(planner.locator(`[data-view-content="${post.id}"]`)).toHaveCount(1);
  await planner.locator('[data-view-content="tue-blog"]').click();
  await expect(page.getByRole("heading", { name: "Tuesday blog" })).toBeVisible();
  await expect(page.locator(".activity-readonly-modal input, .activity-readonly-modal textarea")).toHaveCount(0);
});

test("weekly planner BD category cards show simple bullet lists with no calendar links", async ({ page }) => {
  await start(page, []);
  const planner = page.getByLabel("Monday to Saturday Weekly Planner");
  await planner.locator('[data-bd-category="0"]').click();
  await expect(page.getByRole("heading", { name: "Monday \u2013 Local BD" })).toBeVisible();
  await expect(page.getByText("Identify local businesses.", { exact: true })).toBeVisible();
  await expect(page.getByText("Send outreach messages.", { exact: true })).toBeVisible();
  await expect(page.locator(".modal-body a, .modal-body button[data-open-post], .modal-body button[data-open-bd]")).toHaveCount(0);
  await page.locator("[data-close]").first().click();
  await planner.locator('[data-bd-category="5"]').click();
  await expect(page.getByRole("heading", { name: "Saturday \u2013 Events & Ads Review" })).toBeVisible();
  await expect(page.getByText("Review Google Ads and Meta Ads.", { exact: true })).toBeVisible();
});

test("official brand marks replace placeholder letters across channels and integrations", async ({ page }) => {
  await start(page, [oldPost("brands", "Brand icon coverage", shifted(1), ["LinkedIn", "Instagram", "Facebook", "X", "Blog"])]);
  await page.getByRole("button", { name: "Posts", exact: true }).click();
  await expect(page.locator(".row-channels .compact-brand-icon svg")).toHaveCount(5);
  await page.getByRole("button", { name: /Generate posts/ }).first().click();
  for (const channel of ["LinkedIn", "Instagram", "Facebook", "X"]) await expect(page.locator(`[data-channel="${channel}"] .channel-icon.${channel.toLowerCase()} svg path`)).toHaveCount(1);
  await expect(page.locator('[data-channel="Blog"]')).toHaveCount(0);
  await page.locator("[data-close]").click(); await page.getByRole("button", { name: "Settings", exact: true }).click(); await page.getByRole("button", { name: "Integrations", exact: true }).click();
  await expect(page.locator('[data-integration-form="openai"] .channel-icon.openai svg path')).toHaveCount(1);
  await expect(page.locator('[data-integration-form="instagram"] .channel-icon.instagram svg path')).toHaveCount(1);
  await expect(page.locator('[data-integration-form="blog"] .channel-icon.blog svg path')).toHaveCount(1);
});

test("two-step generator uses per-channel categories and independent reference inputs", async ({ page }) => {
  await start(page);
  await page.getByRole("button", { name: /Generate posts/ }).first().click();
  await expect(page.getByRole("heading", { name: "Content & channels" })).toBeVisible();
  await expect(page.locator(".channel-chip.selected")).toHaveCount(0);
  await page.locator("#postTopic").fill(topic);
  await page.locator('[data-channel="LinkedIn"]').click();
  await expect(page.locator('[data-category="LinkedIn"]')).toHaveValue("Case Studies (Client Portfolio)");
  await expect(page.locator('[data-format="LinkedIn"]')).toBeVisible();
  await page.locator('[data-category="LinkedIn"]').selectOption("Trends & Tools");
  await page.locator('[data-format="LinkedIn"]').selectOption("Carousel (PDF)");
  await page.locator('[data-channel="Facebook"]').click();
  await page.locator('[data-format="Facebook"]').selectOption("Carousel");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText(/Publishing timezone:/)).toBeVisible();
  await expect(page.getByText("Share references for the style, tone, design or content you want WAVE to take inspiration from.")).toBeVisible();
  await expect(page.getByText("Add the actual images, links or documents you want WAVE to use in your content.")).toBeVisible();
  await page.locator("#creativeReferencesLinks").fill("https://example.com/style");
  await page.locator("#creativeReferencesFiles").setInputFiles({ name: "style.txt", mimeType: "text/plain", buffer: Buffer.from("style") });
  await page.locator("#contentToUseFiles").setInputFiles({ name: "brief.txt", mimeType: "text/plain", buffer: Buffer.from("brief") });
  await expect(page.locator("#creativeReferencesFileList")).toContainText("style.txt");
  await expect(page.locator("#contentToUseFileList")).toContainText("brief.txt");
  await page.getByRole("button", { name: "Generate drafts" }).click();
  await page.locator('[data-review-tab="Assets"]').click();
  await expect(page.locator('[data-review-panel="Assets"] .asset-group').nth(0).locator(".asset-card")).toHaveCount(4);
  await expect(page.locator('[data-review-panel="Assets"] .asset-group').nth(1).locator(".asset-card")).toHaveCount(3);
});

test("content-to-use images become exact assets while creative references remain inspiration only", async ({ page }) => {
  await start(page); await page.getByRole("button", { name: /Generate posts/ }).first().click(); await page.locator("#postTopic").fill(topic); await page.locator('[data-channel="Instagram"]').click(); await page.getByRole("button", { name: "Continue" }).click();
  await page.locator("#creativeReferencesFiles").setInputFiles({ ...imageFile, name: "inspiration.svg" });
  await page.locator("#contentToUseFiles").setInputFiles({ ...imageFile, name: "use-this.svg" });
  await page.getByRole("button", { name: "Generate drafts" }).click(); await page.locator('[data-review-tab="Assets"]').click();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("growth30.planner.v1")).activities[0]); const assets = stored.channelDrafts[0].assets;
  expect(assets).toHaveLength(1); expect(assets[0].name).toBe("use-this.svg"); expect(assets[0].source).toBe("content-to-use"); expect(assets[0].url).toContain("data:image/svg+xml");
  await expect(page.locator('[data-review-panel="Assets"] .asset-info strong')).toHaveText("Content image 1");
});

test("generator layout stays spacious without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 }); await start(page); await page.getByRole("button", { name: /Generate posts/ }).first().click(); await page.locator("#postTopic").fill(topic); await page.getByRole("button", { name: "Select all" }).click();
  const modal = page.locator(".generator-modal"); expect((await modal.boundingBox()).width).toBeGreaterThan(850); expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  const categoryBox = await page.locator('[data-category="Instagram"]').boundingBox(); const formatBox = await page.locator('[data-format="Instagram"]').boundingBox(); expect(categoryBox.y).toBe(formatBox.y); expect(categoryBox.x).toBeLessThan(formatBox.x);
  await page.getByRole("button", { name: "Continue" }).click(); const panels = await page.locator(".reference-panel").all(); const first = await panels[0].boundingBox(); const second = await panels[1].boundingBox(); expect(first.y).toBe(second.y); expect(first.x).toBeLessThan(second.x);
});

test("generator remains aligned and navigable on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await start(page); await page.getByRole("button", { name: /Generate posts/ }).first().click(); await page.locator("#postTopic").fill(topic); await page.locator('[data-channel="Instagram"]').click();
  const category = await page.locator('[data-category="Instagram"]').boundingBox(); const format = await page.locator('[data-format="Instagram"]').boundingBox(); expect(category.y).toBe(format.y); expect(category.x).toBeLessThan(format.x); expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "Continue" }).click(); const panels = await page.locator(".reference-panel").all(); const first = await panels[0].boundingBox(); const second = await panels[1].boundingBox(); expect(second.y).toBeGreaterThan(first.y); await expect(page.locator(".generator-modal .modal-footer")).toBeVisible();
});

test("dedicated editor handles previews, independent approval, scheduling and asset deletion", async ({ page }) => {
  await start(page); await generate(page);
  await expect(page.locator(".platform-preview.linkedin")).toBeVisible();
  await page.getByRole("button", { name: "Next slide" }).click();
  await expect(page.locator(".platform-preview.linkedin .preview-media small")).toHaveText("2/4");
  await page.getByRole("button", { name: "Approve all" }).click();
  await page.locator('[data-review-tab="Instagram"]').click();
  await page.locator('.schedule-channel[data-channel="Instagram"]').click();
  let stored = await page.evaluate(() => JSON.parse(localStorage.getItem("growth30.planner.v1")).activities[0]);
  expect(stored.channelDrafts.find((draft) => draft.channel === "Instagram").status).toBe("Scheduled");
  expect(stored.channelDrafts.find((draft) => draft.channel === "LinkedIn").status).toBe("Approved");
  await page.locator('[data-review-tab="LinkedIn"]').click();
  await page.locator('[data-copy="caption"][data-channel="LinkedIn"]').fill("A sharper, edited LinkedIn caption.");
  await page.getByRole("button", { name: "Save changes" }).click();
  stored = await page.evaluate(() => JSON.parse(localStorage.getItem("growth30.planner.v1")).activities[0]);
  expect(stored.channelDrafts.find((draft) => draft.channel === "LinkedIn").status).toBe("Ready for Review");
  const before = stored.channelDrafts.find((draft) => draft.channel === "LinkedIn").assets.length;
  await page.locator('[data-review-tab="Assets"]').click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.locator('[data-review-panel="Assets"] [data-asset-action="delete"]').first().click();
  stored = await page.evaluate(() => JSON.parse(localStorage.getItem("growth30.planner.v1")).activities[0]);
  expect(stored.channelDrafts.find((draft) => draft.channel === "LinkedIn").assets).toHaveLength(before - 1);
});

test("caption and creative regeneration are independent and uploads still work", async ({ page }) => {
  await start(page); await generate(page, { Instagram: "Feed post" });
  const original = await page.locator('[data-copy="caption"]').inputValue();
  await page.getByRole("button", { name: "Regenerate caption" }).click();
  await expect(page.locator('[data-copy="caption"]')).not.toHaveValue(original);
  await page.getByRole("button", { name: "Regenerate creative" }).click();
  await expect(page.locator(".toast")).toContainText("creatives regenerated");
  await page.locator('[data-review-tab="Assets"]').click();
  const fileChooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Replace" }).click();
  await (await fileChooser).setFiles(imageFile);
  await expect(page.locator(".toast")).toContainText("Asset uploaded");
});

test("direct Blog form publishes API-ready content without OpenAI or approval", async ({ page }) => {
  await start(page); await page.getByRole("button", { name: "Publish blog" }).click();
  await expect(page.getByText("Paste the final API-ready content, then publish immediately or choose a future time.")).toBeVisible();
  await page.locator('[name="title"]').fill("Digital friction costs growing businesses customers");
  await expect(page.locator('[name="slug"]')).toHaveValue("digital-friction-costs-growing-businesses-customers");
  await page.locator('[name="slug"]').fill("digital-friction");
  await page.locator('[name="category"]').selectOption("Business Technology");
  await page.locator('[name="excerpt"]').fill("A practical guide to identifying and removing digital friction across the customer journey.");
  const richBody = `<b id="docs-internal-guid-test" style="font-weight: normal"><h1>Planning to build a mobile application for your business? One of the first questions you are likely to have is how much it will cost. The next is whether you should build it using Flutter, React Native or native development.</h1><h2>Digital friction</h2><p><span style="font-weight: 700">Detailed practical guidance</span> for <a href="https://webster.co.in/services">growing businesses</a> that want a clearer customer journey. ${"Useful evidence and specific actions help teams improve results. ".repeat(5)}</p><ul><li>Review the journey</li><li>Remove friction</li></ul><table><tbody>\n<tr>\n<td><p>Problem</p></td>\n<td><p>Action</p></td>\n</tr>\n<tr>\n<td><p>Slow checkout</p></td>\n<td><p>Simplify the form</p></td>\n</tr>\n</tbody></table><p><img src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=" alt="Customer journey"></p></b>`;
  await page.locator("#directBlogBody").evaluate((editor, html) => { editor.focus(); const data = new DataTransfer(); data.setData("text/html", html); editor.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true })); }, richBody);
  await expect(page.locator("#directBlogBody h2")).toHaveText("Digital friction");
  await expect(page.locator("#directBlogBody h1")).toHaveCount(0);
  await expect(page.locator("#directBlogBody > p").first()).toContainText("Planning to build a mobile application");
  await expect(page.locator("#directBlogBody table")).toBeVisible();
  await expect(page.locator("#directBlogBody > b")).toHaveCount(0);
  await expect(page.locator("#directBlogBody p strong")).toHaveCount(1);
  await page.locator('[name="tags"]').fill("Conversion, Customer Experience");
  await page.locator('[name="seoTitle"]').fill("Digital Friction Guide | Webster Solutions");
  await page.locator('[name="seoDescription"]').fill("Learn how to identify and remove digital friction from your customer journey.");
  await page.locator('[name="heroFile"]').setInputFiles(imageFile);
  await page.getByRole("button", { name: "Publish now" }).click();
  await expect(page.locator(".toast")).toContainText("Waiting for the live page");
  await expect(page.getByRole("button", { name: "Back to posts" })).toBeVisible();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("growth30.planner.v1")).activities[0].channelDrafts[0]);
  expect(stored.title).toBe("Digital friction costs growing businesses customers"); expect(stored.category).toBe("Business Technology"); expect(stored.body).toContain("## Digital friction"); expect(stored.body).toContain("**Detailed practical guidance** for [growing businesses]"); expect(stored.body).not.toContain("**## Digital friction"); expect(stored.body).toContain("| Problem | Action |\n| --- | --- |\n| Slow checkout | Simplify the form |"); expect(stored.body).toContain("![Customer journey](https://wave.supabase.test/storage/v1/object/public/wave-blog-assets/published/digital-friction.webp)"); expect(stored.heroImageUrl).toContain("/wave-blog-assets/published/digital-friction.webp"); expect(stored.remoteUrl).toBe("https://webster.co.in/blog/digital-friction"); expect(stored.remoteBuild).toBe("started"); expect(stored.remoteLiveState).toBe("after_build"); expect(stored.remoteLive).toBe(false); expect(stored.status).toBe("Scheduled");
  expect(stored.body).not.toMatch(/<\/?(?:table|tbody|tr|td|th)>/i);
  expect(stored.body).not.toMatch(/^#\s/m);
});

test("direct Blog form can schedule a server-side publish", async ({ page }) => {
  await start(page); await page.getByRole("button", { name: "Publish blog" }).click();
  await page.getByText("Schedule", { exact: true }).click();
  await expect(page.locator("#blogScheduleField")).toBeVisible();
  const future = new Date(Date.now() + 2 * 60 * 60_000); future.setSeconds(0, 0); const value = `${iso(future)}T${String(future.getHours()).padStart(2, "0")}:${String(future.getMinutes()).padStart(2, "0")}`;
  await page.locator('[name="scheduledFor"]').fill(value);
  await page.locator('[name="title"]').fill("A scheduled practical business technology guide");
  await page.locator('[name="category"]').selectOption("Business Technology");
  await page.locator('[name="excerpt"]').fill("A practical scheduled guide for growing teams improving digital systems.");
  await page.locator("#directBlogBody").fill(`A scheduled guide\n\n${"Useful Markdown guidance for growing businesses and their digital systems. ".repeat(8)}`);
  await page.locator('[name="heroImageUrl"]').fill("https://images.example.com/scheduled-guide.webp");
  await page.getByRole("button", { name: "Schedule article" }).click();
  await expect(page.locator(".toast")).toContainText("Article scheduled for");
  await expect(page.locator(".status-pill.scheduled").first()).toBeVisible();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("growth30.planner.v1")).activities[0].channelDrafts[0]);
  expect(stored.scheduledJobId).toBe("scheduled-blog-job"); expect(stored.status).toBe("Scheduled");
});

test("calendar provides status icons, complete day details, Today and date generation", async ({ page }) => {
  const today = shifted(1);
  await start(page, [oldPost("scheduled", "Complete scheduled post title", today, ["LinkedIn", "Instagram"], "Scheduled")]);
  await page.getByRole("button", { name: "Calendar", exact: true }).click();
  await expect(page.getByText("Plan and manage BD activities, social media and Blog publishing.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Today" })).toBeVisible();
  await page.locator(`[data-day="${today}"]`).click();
  await expect(page.getByText("Complete scheduled post title", { exact: true })).toBeVisible();
  await expect(page.getByText(/10:00 · Scheduled/)).toBeVisible();
  await page.getByRole("button", { name: "Generate content for this date" }).click();
  await page.locator("#postTopic").fill(topic);
  await page.locator('[data-channel="X"]').click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.locator("#publishDate")).toHaveValue(today);
});

test("calendar combines recurring BD and content with occurrence-only editing", async ({ page }) => {
  const monday = nextWeekday(1); const tuesdayDate = new Date(`${monday}T12:00:00`); tuesdayDate.setDate(tuesdayDate.getDate() + 1); const tuesday = iso(tuesdayDate); const nextMonday = nextWeekday(1, 1);
  await start(page, [oldPost("monday-content", "Monday content review", monday, ["LinkedIn"], "Scheduled"), oldPost("today-content", "Today's content task", shifted(0), ["X"], "Scheduled")]);
  await expect(page.getByRole("heading", { name: "Today's activities" })).toBeVisible();
  await expect(page.locator(".today-card").getByText("Today's content task", { exact: true })).toBeVisible();
  await page.locator('.today-card [data-view-content="today-content"]').click();
  await expect(page.getByRole("heading", { name: "Today's content task" })).toBeVisible();
  await expect(page.getByText("Open this activity from Calendar to edit, reschedule or delete it.")).toBeVisible();
  await expect(page.locator(".activity-readonly-modal input, .activity-readonly-modal textarea")).toHaveCount(0);
  await page.getByRole("button", { name: "Mark as Completed" }).click();
  await expect(page.locator('.today-card [data-view-content="today-content"]')).toHaveClass(/completed/);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("growth30.planner.v1")).activities.find((post) => post.id === "today-content").completed)).toBe(true);
  await page.getByRole("button", { name: "Calendar", exact: true }).click();
  await expect(page.getByRole("group", { name: "Calendar activity filter" })).toBeVisible();
  const legend = page.getByLabel("Activity colour legend");
  for (const label of ["Local BD", "Past Clients", "Partnerships", "Marketing", "Follow-ups", "Events", "Content"]) await expect(legend.getByText(label, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "BD", exact: true }).click();
  await expect(page.locator(`[data-day="${monday}"] .calendar-activity-label`)).toHaveText("Local BD");
  await page.locator(`[data-day="${monday}"]`).click();
  await page.getByRole("button", { name: /Local Business Development/ }).click();
  await expect(page.getByText("Changes apply only to this occurrence.")).toBeVisible();
  await page.locator('#bdActivityForm [name="title"]').fill("Local pipeline review");
  await page.locator('#bdActivityForm [name="details"]').fill("Review the local prospect pipeline and choose next actions.");
  await page.locator('#bdActivityForm [name="date"]').fill(tuesday);
  await page.locator('#bdActivityForm [name="time"]').fill("11:30");
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.locator(`[data-day="${tuesday}"]`).click();
  await page.getByRole("button", { name: /Local pipeline review/ }).click();
  await page.getByRole("button", { name: "Mark completed" }).click();
  await page.locator(`[data-day="${tuesday}"]`).click();
  await expect(page.getByText(/11:30 · Completed/)).toBeVisible();
  await page.getByRole("button", { name: /Local pipeline review/ }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete occurrence" }).click();
  await page.locator(`[data-day="${nextMonday}"]`).click();
  await expect(page.getByText("Local Business Development", { exact: true })).toBeVisible();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("growth30.planner.v1")));
  expect(stored.bdSchedule.templates.find((item) => item.id === "local-business-development").title).toBe("Local Business Development");
  expect(stored.bdSchedule.overrides[`bd:local-business-development:${monday}`]).toMatchObject({ title: "Local pipeline review", date: tuesday, time: "11:30", completed: true, deleted: true });
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Content", exact: true }).click();
  await expect(page.locator(`[data-day="${monday}"] .calendar-activity-label`)).toHaveText("Content");
  await page.locator(`[data-day="${monday}"]`).click();
  await expect(page.getByText("Monday content review", { exact: true })).toBeVisible();
  await expect(page.getByText("Local Business Development", { exact: true })).toHaveCount(0);
});

test("integration manager saves, masks, tests and removes every confirmed provider", async ({ page }) => {
  await start(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Integrations", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Content Generation" })).toBeVisible();
  await expect(page.getByText("Gemini", { exact: true })).toHaveCount(0);
  for (const id of ["openai", "instagram", "facebook", "x", "linkedin", "blog"]) {
    const row = page.locator(`[data-integration-form="${id}"]`); const secretInput = row.locator('input[type="password"]').first();
    if (id === "blog") await row.locator('[name="endpointUrl"]').fill("https://blog.example.com/api");
    await secretInput.fill(`secret-${id}-1234`);
    await row.getByRole("button", { name: "Save" }).click();
    await expect(row.getByText("Saved", { exact: true })).toBeVisible();
    await expect(secretInput).toHaveValue("");
    await expect(secretInput).toHaveAttribute("placeholder", /Saved value ending/);
    await row.getByRole("button", { name: "Test" }).click();
    await expect(row.getByText("Verified", { exact: true })).toBeVisible();
    page.once("dialog", (dialog) => dialog.accept());
    await row.getByRole("button", { name: "Remove" }).click();
    await expect(row.getByText("Not configured", { exact: true })).toBeVisible();
  }
  const xRow = page.locator('[data-integration-form="x"]');
  await xRow.locator('input[type="password"]').first().fill("invalid-token-fail"); await xRow.getByRole("button", { name: "Save" }).click(); await xRow.getByRole("button", { name: "Test" }).click();
  await expect(xRow.getByText("Error", { exact: true })).toBeVisible();
  const openaiRow = page.locator('[data-integration-form="openai"]');
  await openaiRow.locator('input[type="password"]').fill("openai-key-1234"); await openaiRow.getByRole("button", { name: "Save" }).click();
  await generate(page, { LinkedIn: "Text post" });
  await expect(page.locator(".toast")).toContainText("OpenAI");
});

test("custom API and MCP setup can be added, edited, tested and removed", async ({ page }) => {
  await start(page); await page.getByRole("button", { name: "Settings", exact: true }).click(); await page.getByRole("button", { name: "Integrations", exact: true }).click();
  await page.getByRole("button", { name: "+ Add Integration" }).first().click();
  const modal = page.locator("#integrationSetupForm"); await modal.locator('[name="label"]').fill("Canva API"); await modal.locator('[name="endpointUrl"]').fill("https://api.canva.com/rest/v1/users/me"); await modal.locator('[name="authType"]').selectOption("bearer"); await modal.locator('[name="credential_token"]').fill("canva-private-7788");
  await modal.getByRole("button", { name: "Add integration" }).click();
  const row = page.locator('[data-integration-form="custom_mock"]'); await expect(row.getByText("Canva API", { exact: true })).toBeVisible(); await expect(row.locator('input[type="password"]')).toHaveAttribute("placeholder", /7788/);
  await row.getByRole("button", { name: "Test" }).click(); await expect(row.getByText("Verified", { exact: true })).toBeVisible();
  await row.getByRole("button", { name: "Edit setup" }).click(); await page.locator('#integrationSetupForm [name="type"]').selectOption("mcp"); await page.locator('#integrationSetupForm [name="endpointUrl"]').fill("https://mcp.example.com/mcp"); await page.locator('#integrationSetupForm').getByRole("button", { name: "Save changes" }).click();
  await expect(row.getByText(/MCP/)).toBeVisible(); page.once("dialog", (dialog) => dialog.accept()); await row.getByRole("button", { name: "Remove" }).click(); await expect(row).toHaveCount(0);
});

test("Add Integration form scrolls inside the modal on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 }); await start(page); await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("button", { name: "Settings", exact: true }).click(); await page.getByRole("button", { name: "Integrations", exact: true }).click(); await page.getByRole("button", { name: "+ Add Integration" }).first().click();
  const body = page.locator(".integration-setup-modal .modal-body");
  const before = await body.evaluate((node) => ({ clientHeight: node.clientHeight, scrollHeight: node.scrollHeight, scrollTop: node.scrollTop }));
  expect(before.scrollHeight).toBeGreaterThan(before.clientHeight); await body.evaluate((node) => { node.scrollTop = node.scrollHeight; });
  await expect.poll(() => body.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
  await expect(page.locator(".integration-setup-modal .modal-footer")).toBeVisible();
});

test("settings toggles and brand guidelines still apply", async ({ page }) => {
  await start(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Notifications", exact: true }).click();
  await expect(page.locator(".switch")).toHaveCount(4);
  await page.locator('[data-notification="notificationFailure"]').uncheck();
  await page.getByRole("button", { name: "Brand Guidelines", exact: true }).click();
  await page.locator('[name="callsToAction"]').fill("Book a focused digital systems review with Webster Solutions");
  await page.getByRole("button", { name: "Save guidelines" }).click();
  await generate(page, { LinkedIn: "Text post" });
  await expect(page.locator('[data-copy="caption"]')).toContainText("AI-generated LinkedIn guidance");
});

for (const width of [1440, 1024, 768, 390]) {
  test(`refined routes and editor have no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 }); await start(page, [oldPost("post", topic, shifted(1), ["LinkedIn", "Instagram"])]);
    for (const route of ["Overview", "Posts", "Calendar", "Settings"]) {
      if (width <= 768) await page.getByRole("button", { name: "Open navigation" }).click();
      await page.getByRole("button", { name: route, exact: true }).click();
      if (route === "Settings") { await page.getByRole("button", { name: "Integrations", exact: true }).click(); await expect(page.getByRole("heading", { name: "Content Generation" })).toBeVisible(); }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    }
    if (width <= 768) await page.getByRole("button", { name: "Open navigation" }).click();
    await page.getByRole("button", { name: "Posts", exact: true }).click();
    await page.locator("[data-open-post]").click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    await expect(page.locator(".editor-workspace:not(.hidden)")).toBeVisible();
  });
}
