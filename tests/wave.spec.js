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
  expect(stored.schemaVersion).toBe(12);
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
  await expect(page.getByText("Scheduled", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark published" })).toBeVisible();
});

test("overview, calendar and settings expose the requested states", async ({ page }) => {
  await start(page);
  for (const label of ["Waiting for review", "Approved", "Scheduled this week", "Published this month"]) await expect(page.getByText(label, { exact: true })).toBeVisible();
  await expect(page.getByText("Nothing scheduled yet")).toBeVisible();
  await expect(page.getByText("Everything is on track")).toBeVisible();
  await page.getByRole("button", { name: "Calendar", exact: true }).click();
  await expect(page.locator(".calendar-grid")).toBeVisible();
  await expect(page.locator(".calendar-cell")).toHaveCount(42);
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
