import { expect, test } from "@playwright/test";

async function signIn(page) {
  await page.goto("/");
  await page.locator("#loginName").fill("Vishal Dudhal");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Posts", exact: true })).toBeVisible();
}

test("social-only shell and channel-first generator", async ({ page }) => {
  await signIn(page);
  await expect(page.locator(".side-nav button")).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Posts", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Calendar", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Settings", exact: true })).toBeVisible();
  await expect(page.getByText("Business Development", { exact: false })).toHaveCount(0);
  await expect(page.getByText("Daily briefing", { exact: false })).toHaveCount(0);

  await page.getByRole("button", { name: /Generate posts/ }).first().click();
  await expect(page.getByRole("heading", { name: "What do you want to post about?" })).toBeVisible();
  await page.locator("#postTopic").fill("How consistent social publishing builds trust");
  await page.locator(".channel-chips label").filter({ hasText: "Instagram" }).click();
  await page.locator(".channel-chips label").filter({ hasText: /^X$/ }).click();
  await page.getByRole("button", { name: /Generate drafts/ }).click();

  await expect(page.getByRole("heading", { name: "How consistent social publishing builds trust" })).toBeVisible();
  await expect(page.locator(".channel-draft-card")).toHaveCount(3);
  await expect(page.locator('.channel-draft-card[data-draft-card="LinkedIn"]')).toBeVisible();
  await expect(page.locator('.channel-draft-card[data-draft-card="Instagram"]')).toBeVisible();
  await expect(page.locator('.channel-draft-card[data-draft-card="X"]')).toBeVisible();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("growth30.planner.v1")));
  expect(stored.schemaVersion).toBe(11);
  expect(stored.activities.every((item) => item.kind === "content")).toBeTruthy();
});

test("channel drafts can be edited, approved, scheduled and published", async ({ page }) => {
  await signIn(page);
  await page.locator(".studio-row").first().click();
  const cards = page.locator(".channel-draft-card");
  await expect(cards).toHaveCount(2);

  const linkedin = page.locator('.channel-draft-card[data-draft-card="LinkedIn"]');
  await linkedin.getByRole("button", { name: "Edit" }).click();
  await linkedin.locator("[data-draft-editor]").fill("Edited LinkedIn draft for approval.");
  await linkedin.getByRole("button", { name: "Save changes" }).click();
  await page.locator('.channel-draft-card[data-draft-card="LinkedIn"]').getByRole("button", { name: "Approve" }).click();
  await page.locator('.channel-draft-card[data-draft-card="Instagram"]').getByRole("button", { name: "Approve" }).click();
  await expect(page.getByRole("button", { name: "Schedule", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Schedule", exact: true }).click();
  await expect(page.getByText("Scheduled", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Mark published" }).click();
  await expect(page.getByText("Published", { exact: true }).first()).toBeVisible();
});

test("schema 11 removes BD records while preserving social posts", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("webster.wave.session.v1", "active");
    localStorage.setItem("growth30.planner.v1", JSON.stringify({
      schemaVersion: 10,
      profile: { name: "Vishal", role: "Business Development" },
      team: ["Vishal"],
      activities: [
        { id: "bd", title: "Call prospect", vertical: "Direct Outreach", kind: "activity", date: "2026-12-11", items: [] },
        { id: "social", title: "Social insight", topic: "Social insight", vertical: "Marketing", kind: "content", date: "2026-12-12", contentStatus: "Ready for Review", publicationTargets: [{ channel: "LinkedIn", status: "Ready for Review" }], items: [] },
      ],
      recurrences: [],
    }));
  });
  await page.goto("/");
  const migrated = await page.evaluate(() => JSON.parse(localStorage.getItem("growth30.planner.v1")));
  expect(migrated.schemaVersion).toBe(11);
  expect(migrated.activities.map((item) => item.id)).toEqual(["social"]);
  expect(migrated.verticals).toEqual(["Marketing"]);
  expect(migrated.settings.reminderEnabled).toBe(false);
});

test("calendar, settings, and mobile layout remain contained", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: "Calendar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Calendar", exact: true })).toBeVisible();
  await expect(page.locator(".calendar-grid")).toBeVisible();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.locator(".settings-nav button")).toHaveCount(5);
  await expect(page.getByRole("button", { name: "Post Defaults" })).toBeVisible();
  await expect(page.getByText("Daily briefing", { exact: false })).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await expect(page.locator("#sidebar")).toHaveClass(/mobile-open/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
