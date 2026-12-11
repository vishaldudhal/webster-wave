import { expect, test } from "@playwright/test";

const tomorrow = () => {
  const date = new Date(); date.setDate(date.getDate() + 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};
async function start(page) {
  await page.addInitScript(() => localStorage.setItem("webster.wave.session.v1", "active"));
  await page.goto("/");
}
async function generate(page, channels = ["LinkedIn", "Instagram"]) {
  await page.getByRole("button", { name: /Generate posts/ }).first().click();
  await page.locator("#postTopic").fill("Why your WooCommerce checkout loses sales");
  for (const channel of channels) await page.locator(`[data-channel="${channel}"]`).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.locator("#publishDate").fill(tomorrow());
  await page.locator("#publishTime").fill("10:00");
  await page.getByRole("button", { name: "Generate drafts" }).click();
  await expect(page.getByRole("heading", { name: "Why your WooCommerce checkout loses sales" })).toBeVisible();
}

test("social-only migration removes BD, demo and test records", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("webster.wave.session.v1", "active");
    localStorage.setItem("growth30.planner.v1", JSON.stringify({
      schemaVersion: 11, profile: { name: "Vishal", role: "Business Development" },
      activities: [
        { id: "bd", title: "Call prospect", kind: "activity", vertical: "Direct Outreach" },
        { id: "wave-demo-one", title: "Demo", kind: "content", vertical: "Marketing", publicationTargets: [{ channel: "LinkedIn" }] },
        { id: "test-post-one", title: "Test", kind: "content", vertical: "Marketing", publicationTargets: [{ channel: "X" }] },
        { id: "real", title: "Real social post", kind: "content", vertical: "Marketing", publicationTargets: [{ channel: "LinkedIn", status: "Ready for Review" }] },
      ],
    }));
  });
  await page.goto("/");
  await expect(page.locator(".side-nav button")).toHaveCount(4);
  for (const name of ["Overview", "Posts", "Calendar", "Settings"]) await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  await expect(page.getByText("Business Development", { exact: false })).toHaveCount(0);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("growth30.planner.v1")));
  expect(stored.schemaVersion).toBe(13);
  expect(stored.activities.map((post) => post.id)).toEqual(["real"]);
  expect(stored.profile.role).toBe("Social Media Manager");
});

test("generator validates the idea, remembers channels and creates all assets", async ({ page }) => {
  await start(page);
  await page.getByRole("button", { name: /Generate posts/ }).first().click();
  await expect(page.getByRole("heading", { name: "Idea" })).toBeVisible();
  const next = page.getByRole("button", { name: "Continue" });
  await expect(next).toBeDisabled();
  await page.locator("#postTopic").fill("Short");
  await expect(page.getByText(/more characters/)).toBeVisible();
  await page.getByRole("button", { name: "Why your WooCommerce checkout loses sales", exact: true }).click();
  await page.locator('[data-channel="LinkedIn"]').click();
  await page.locator('[data-channel="Instagram"]').click();
  await expect(next).toBeEnabled();
  await next.click();
  await expect(page.getByRole("heading", { name: "Timing & details" })).toBeVisible();
  await page.locator("#publishDate").fill(tomorrow());
  await page.locator("#publishTime").fill("10:00");
  await page.getByRole("button", { name: "Generate drafts" }).click();
  await expect(page.locator('[data-review-channel="LinkedIn"] .asset-card')).toHaveCount(3);
  await expect(page.locator('[data-review-channel="Instagram"] .asset-card')).toHaveCount(3);
  await page.getByRole("button", { name: /Assets/ }).click();
  await expect(page.getByText("6 of 6 assets ready")).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("webster.wave.lastChannels.v1")))).toEqual(["LinkedIn", "Instagram"]);
});

test("per-channel approval blocks then enables scheduling", async ({ page }) => {
  await start(page); await generate(page);
  await expect(page.getByRole("button", { name: "Schedule", exact: true })).toBeDisabled();
  await expect(page.getByText("Approve every selected channel before scheduling.")).toBeVisible();
  await page.getByRole("button", { name: "Approve all" }).click();
  await expect(page.getByRole("button", { name: "Schedule", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Schedule", exact: true }).click();
  await expect(page.locator(".drawer-header .status-pill")).toHaveText("Scheduled");
  await expect(page.getByRole("button", { name: "Mark published" })).toBeVisible();
});

test("blog generation includes structured article fields, images and tabbed review", async ({ page }) => {
  await start(page); await generate(page, ["Blog"]);
  await expect(page.locator(".review-tabs button")).toHaveCount(2);
  await expect(page.locator('[data-review-tab="Blog"]')).toBeVisible();
  for (const label of ["Article title", "Summary", "Full article body", "SEO title", "SEO description"]) await expect(page.getByText(label, { exact: true })).toBeVisible();
  await expect(page.locator('[data-review-channel="Blog"] .asset-card')).toHaveCount(3);
  await expect(page.locator('[data-review-channel="Blog"] .asset-info strong').nth(0)).toHaveText("Hero image");
  await page.getByRole("button", { name: /Assets/ }).click();
  await expect(page.getByText("3 of 3 assets ready")).toBeVisible();
  await expect(page.locator('[data-review-panel="Assets"] .asset-actions')).toHaveCount(3);
});

test("sidebar, editable profile, filters and safety prompts work", async ({ page }) => {
  await start(page);
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await expect(page.locator(".app-shell")).toHaveClass(/sidebar-collapsed/);
  expect(await page.evaluate(() => localStorage.getItem("webster.wave.ui.v1"))).toBe("collapsed");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.locator("#profilePhotoInput").setInputFiles({ name: "profile.svg", mimeType: "image/svg+xml", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#255c44"/><circle cx="200" cy="150" r="80" fill="#edf3ee"/></svg>') });
  await expect(page.getByRole("heading", { name: "Crop your photo" })).toBeVisible();
  await page.getByRole("button", { name: "Use photo" }).click();
  await expect(page.locator(".header-profile img.avatar")).toBeVisible();
  await page.locator('[name="name"]').fill("Vishal Wave");
  await page.locator('[name="role"]').fill("Content Lead");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.locator(".header-profile")).toContainText("Vishal Wave");
  await page.getByRole("button", { name: "Posts", exact: true }).click();
  for (const label of ["Date range", "Channel", "Status", "Post type", "Sort by"]) await expect(page.getByText(label, { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Clear filters" })).toBeVisible();
  await generate(page, ["Blog"]);
  await page.getByRole("button", { name: "Close" }).click();
  await page.locator('[data-filter-key="channel"]').selectOption("Blog");
  await expect(page.locator("#resultCount")).toHaveText("1 post");
  await page.locator('[data-filter-key="type"]').selectOption("Blog");
  await expect(page.locator("#resultCount")).toHaveText("1 post");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.locator("[data-open-post]").click();
  await page.locator('[data-copy="title"]').fill("An edited blog title");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("heading", { name: "Why your WooCommerce checkout loses sales" })).toBeVisible();
  await page.getByRole("button", { name: "Save changes" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page.locator(".drawer")).toHaveCount(0);
});

test("overview, calendar and settings expose the requested states", async ({ page }) => {
  await start(page);
  for (const label of ["Waiting for review", "Approved", "Scheduled this week", "Published this month"]) await expect(page.getByText(label, { exact: true })).toBeVisible();
  await expect(page.getByText("Nothing scheduled yet")).toBeVisible();
  await expect(page.getByText("Everything is on track")).toBeVisible();
  await page.getByRole("button", { name: "Calendar", exact: true }).click();
  await expect(page.locator(".calendar-grid")).toBeVisible();
  await expect(page.locator(".calendar-cell")).toHaveCount(42);
  await expect(page.locator('[data-filter-key="preset"]')).toBeVisible();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.locator(".settings-nav button")).toHaveCount(4);
  for (const label of ["My Profile", "Integrations", "Notifications", "Data Management"]) await expect(page.getByRole("button", { name: label, exact: true })).toBeVisible();
  await expect(page.getByText("Post Defaults", { exact: false })).toHaveCount(0);
});

for (const width of [1440, 1024, 768, 390]) {
  test(`layout has no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await start(page);
    for (const route of ["Overview", "Posts", "Calendar", "Settings"]) {
      if (width <= 768) await page.getByRole("button", { name: "Open navigation" }).click();
      await page.getByRole("button", { name: route, exact: true }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    }
    await page.getByRole("button", { name: /Generate posts/ }).first().click();
    const box = await page.locator(".generator-modal").boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  });
}
