import { expect, test } from "@playwright/test";

const iso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const shifted = (days) => { const date = new Date(); date.setDate(date.getDate() + days); return iso(date); };
const topic = "Why growing businesses lose customers to digital friction";
const imageFile = { name: "replacement.svg", mimeType: "image/svg+xml", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#255c44"/></svg>') };

async function start(page, activities = [], settings = {}) {
  await page.addInitScript(({ activities, settings }) => {
    localStorage.setItem("webster.wave.session.v1", "active");
    localStorage.setItem("growth30.planner.v1", JSON.stringify({ schemaVersion: 14, profile: { name: "Control QA", email: "qa@webster.co.in", role: "Content Lead" }, settings: { notificationReviews: true, notificationPublishing: true, ...settings }, activities }));
  }, { activities, settings });
  await page.goto("/");
}
const oldPost = (id, title, date, channels, status = "Ready for Review") => ({ id, kind: "content", title, topic: title, date, time: "10:00", channels, channelDrafts: channels.map((channel) => ({ channel, status })) });
async function generate(page, channels = { LinkedIn: "Carousel", Instagram: "Carousel" }) {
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
  expect(stored.schemaVersion).toBe(14);
  expect(stored.activities.map((post) => post.id)).toEqual(["real"]);
  expect(stored.profile.role).toBe("Social Media Manager");
  expect(stored.settings.brandGuidelines.company).toContain("Webster Solutions");
  expect(stored.settings.notificationSuccess).toBe(true);
});

test("overview metrics filter posts and quick actions remain compact", async ({ page }) => {
  await start(page, [oldPost("review", "Review this complete title without truncation", shifted(1), ["LinkedIn"]), oldPost("approved", "Approved post", shifted(2), ["Instagram"], "Approved")]);
  await expect(page.getByRole("button", { name: /Waiting for review 1/ })).toBeVisible();
  await page.getByRole("button", { name: /Waiting for review 1/ }).click();
  await expect(page.locator('[data-filter-key="status"]')).toHaveValue("Ready for Review");
  await expect(page.locator("#resultCount")).toHaveText("1 post");
  await expect(page.getByText("Review this complete title without truncation", { exact: true })).toBeVisible();
  await page.locator(".quick-menu summary").click();
  await page.getByRole("button", { name: "Duplicate" }).click();
  await expect(page.getByRole("heading", { name: /copy/ })).toBeVisible();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("growth30.planner.v1")));
  expect(stored.activities).toHaveLength(3);
});

test("two-step generator exposes relevant formats, timezone and reference upload", async ({ page }) => {
  await start(page);
  await page.getByRole("button", { name: /Generate posts/ }).first().click();
  await expect(page.getByRole("heading", { name: "Idea" })).toBeVisible();
  await page.locator("#postTopic").fill(topic);
  await page.locator('[data-channel="LinkedIn"]').click();
  await expect(page.locator('[data-format="LinkedIn"]')).toBeVisible();
  await page.locator('[data-format="LinkedIn"]').selectOption("Document");
  await page.locator('[data-channel="Blog"]').click();
  await expect(page.locator('[data-format="Blog"]')).toHaveValue("Article");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText(/Publishing timezone:/)).toBeVisible();
  await page.locator("#referenceFiles").setInputFiles({ name: "brief.txt", mimeType: "text/plain", buffer: Buffer.from("brief") });
  await expect(page.locator("#referenceFileList")).toContainText("brief.txt");
  await page.getByRole("button", { name: "Generate drafts" }).click();
  await page.locator('[data-review-tab="Assets"]').click();
  await expect(page.locator('[data-review-panel="Assets"] .asset-group').nth(0).locator(".asset-card")).toHaveCount(4);
  await expect(page.locator('[data-review-panel="Assets"] .asset-group').nth(1).locator(".asset-card")).toHaveCount(3);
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
  await start(page); await generate(page, { Instagram: "Feed image" });
  const original = await page.locator('[data-copy="caption"]').inputValue();
  await page.getByRole("button", { name: "Regenerate caption" }).click();
  await expect(page.locator('[data-copy="caption"]')).toHaveValue(original);
  await page.getByRole("button", { name: "Regenerate creative" }).click();
  await expect(page.locator(".toast")).toContainText("creatives regenerated");
  await page.locator('[data-review-tab="Assets"]').click();
  const fileChooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Replace" }).click();
  await (await fileChooser).setFiles(imageFile);
  await expect(page.locator(".toast")).toContainText("Asset uploaded");
});

test("blog generation includes the full article and SEO package", async ({ page }) => {
  await start(page); await generate(page, { Blog: "Article" });
  for (const label of ["Article title", "Summary", "Full article body", "SEO title", "Slug", "Meta description"]) await expect(page.getByText(label, { exact: true })).toBeVisible();
  expect((await page.locator('[data-copy="body"]').inputValue()).length).toBeGreaterThan(1000);
  await page.locator('[data-review-tab="Assets"]').click();
  await expect(page.locator('[data-review-panel="Assets"] .asset-card')).toHaveCount(3);
  await expect(page.locator('[data-review-panel="Assets"] .asset-info strong').first()).toHaveText("Featured image");
});

test("calendar provides status icons, complete day details, Today and date generation", async ({ page }) => {
  const today = shifted(1);
  await start(page, [oldPost("scheduled", "Complete scheduled post title", today, ["LinkedIn", "Instagram"], "Scheduled")]);
  await page.getByRole("button", { name: "Calendar", exact: true }).click();
  await expect(page.getByText("Plan, track and manage your publishing schedule.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Today" })).toBeVisible();
  await page.locator(`[data-day="${today}"]`).click();
  await expect(page.getByText("Complete scheduled post title", { exact: true })).toBeVisible();
  await expect(page.getByText(/10:00 · Scheduled/)).toBeVisible();
  await page.getByRole("button", { name: "Generate post for this date" }).click();
  await page.locator("#postTopic").fill(topic);
  await page.locator('[data-channel="X"]').click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.locator("#publishDate")).toHaveValue(today);
});

test("settings use toggles, show honest connection details and apply brand guidelines", async ({ page }) => {
  await start(page);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Integrations", exact: true }).click();
  await expect(page.getByText("No account connected").first()).toBeVisible();
  await expect(page.getByText("WAVE does not simulate publishing.")).toBeVisible();
  await page.getByRole("button", { name: "Notifications", exact: true }).click();
  await expect(page.locator(".switch")).toHaveCount(4);
  await page.locator('[data-notification="notificationFailure"]').uncheck();
  await page.getByRole("button", { name: "Brand Guidelines", exact: true }).click();
  await page.locator('[name="callsToAction"]').fill("Book a focused digital systems review with Webster Solutions");
  await page.getByRole("button", { name: "Save guidelines" }).click();
  await generate(page, { LinkedIn: "Text post" });
  await expect(page.locator('[data-copy="caption"]')).toContainText("Book a focused digital systems review");
});

for (const width of [1440, 1024, 768, 390]) {
  test(`refined routes and editor have no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 }); await start(page, [oldPost("post", topic, shifted(1), ["LinkedIn", "Instagram"])]);
    for (const route of ["Overview", "Posts", "Calendar", "Settings"]) {
      if (width <= 768) await page.getByRole("button", { name: "Open navigation" }).click();
      await page.getByRole("button", { name: route, exact: true }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    }
    if (width <= 768) await page.getByRole("button", { name: "Open navigation" }).click();
    await page.getByRole("button", { name: "Posts", exact: true }).click();
    await page.locator("[data-open-post]").click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    await expect(page.locator(".editor-workspace:not(.hidden)")).toBeVisible();
  });
}
