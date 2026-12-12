import { expect, test } from "@playwright/test";

const iso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const shifted = (days) => { const date = new Date(); date.setDate(date.getDate() + days); return iso(date); };
const topic = "Why your WooCommerce checkout loses sales";
const imageFile = { name: "visual.svg", mimeType: "image/svg+xml", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#255c44"/><circle cx="200" cy="150" r="80" fill="#edf3ee"/></svg>') };

async function start(page, activities = []) {
  await page.addInitScript(({ activities }) => {
    localStorage.setItem("webster.wave.session.v1", "active");
    localStorage.setItem("growth30.planner.v1", JSON.stringify({ schemaVersion: 13, profile: { name: "Control QA", role: "Content Lead" }, settings: { notificationReviews: true, notificationPublishing: true }, activities }));
  }, { activities });
  await page.goto("/");
}
const draft = (channel, status = "Ready for Review") => ({ channel, status });
const post = (id, title, date, channels, status = "Ready for Review", updatedAt = new Date().toISOString()) => ({ id, title, topic: title, date, time: "10:00", channels, channelDrafts: channels.map((channel) => draft(channel, status)), updatedAt });
async function go(page, name, mobile = false) { if (mobile) await page.getByRole("button", { name: "Open navigation" }).click(); await page.getByRole("button", { name, exact: true }).click(); }

test("all post and calendar filters apply, validate and clear", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const today = shifted(0); const tomorrow = shifted(1); const later = shifted(5);
  await start(page, [
    post("today-x", "Alpha today", today, ["X"]),
    post("tomorrow-blog", "Bravo blog", tomorrow, ["Blog"], "Approved"),
    post("mixed", "Charlie mixed", later, ["Instagram", "Blog"], "Scheduled"),
    post("published", "Delta published", today, ["LinkedIn"], "Published"),
  ]);
  await go(page, "Posts", true);
  await expect(page.locator("#resultCount")).toHaveText("4 posts");

  await page.locator('[data-filter-key="preset"]').selectOption("Custom");
  await expect(page.locator(".custom-dates")).toBeVisible();
  await page.getByRole("button", { name: "Apply dates" }).click();
  await expect(page.locator("#customDateError")).toHaveText("Choose both a start and end date.");
  await page.locator("#customDateFrom").fill(tomorrow);
  await page.locator("#customDateTo").evaluate((input, value) => { input.removeAttribute("min"); input.value = value; }, today);
  await page.getByRole("button", { name: "Apply dates" }).click();
  await expect(page.locator("#customDateError")).toHaveText("The end date must be on or after the start date.");
  await page.locator("#customDateFrom").fill(today);
  await page.locator("#customDateTo").fill(today);
  await page.getByRole("button", { name: "Apply dates" }).click();
  await expect(page.locator("#resultCount")).toHaveText("2 posts");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.locator("#resultCount")).toHaveText("4 posts");

  for (const preset of ["Today", "This week", "This month", "All dates"]) {
    await page.locator('[data-filter-key="preset"]').selectOption(preset);
    await expect(page.locator("#resultCount")).not.toBeEmpty();
  }
  await page.locator('[data-filter-key="channel"]').selectOption("Blog");
  await expect(page.locator("#resultCount")).toHaveText("2 posts");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.locator('[data-filter-key="status"]').selectOption("Approved");
  await expect(page.locator("#resultCount")).toHaveText("1 post");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.locator('[data-filter-key="type"]').selectOption("Mixed");
  await expect(page.locator("#resultCount")).toHaveText("1 post");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.locator('[data-filter-key="sort"]').selectOption("Title A–Z");
  await expect(page.locator(".post-row-main strong").first()).toHaveText("Alpha today");
  for (const sort of ["Updated newest", "Updated oldest", "Publish date ↑", "Publish date ↓"]) await page.locator('[data-filter-key="sort"]').selectOption(sort);
  await page.locator("#postSearch").fill("z".repeat(600));
  await expect(page.getByText("No matching posts")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "Clear filters" }).click();

  await go(page, "Calendar", true);
  await page.locator('[data-filter-key="preset"]').selectOption("Custom");
  await page.locator("#customDateFrom").fill(today); await page.locator("#customDateTo").fill(today);
  await page.getByRole("button", { name: "Apply dates" }).click();
  await expect(page.getByText("2 posts shown")).toBeVisible();
  await page.getByRole("button", { name: "Previous month" }).click(); await page.getByRole("button", { name: "Next month" }).click();
  await page.locator(`[data-day="${today}"]`).click(); await expect(page.getByRole("heading", { name: new RegExp(new Date(`${today}T12:00:00`).getDate()) })).toBeVisible(); await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page.locator('[data-filter-key="channel"]').selectOption("Blog"); await expect(page.getByText("2 posts shown")).toBeVisible(); await page.getByRole("button", { name: "Clear filters" }).click();
  await page.locator('[data-filter-key="status"]').selectOption("Approved"); await expect(page.getByText("1 post shown")).toBeVisible(); await page.getByRole("button", { name: "Clear filters" }).click();
  await page.locator('[data-filter-key="type"]').selectOption("Mixed"); await expect(page.getByText("1 post shown")).toBeVisible(); await page.getByRole("button", { name: "Clear filters" }).click();
  await page.locator('[data-filter-key="sort"]').selectOption("Title A–Z"); await page.locator(`[data-day="${today}"]`).click(); await expect(page.locator(".post-row-main strong").first()).toHaveText("Alpha today"); await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Clear filters" }).click();
});

test("sidebar, generator and profile controls handle empty, invalid and long values", async ({ page }) => {
  await start(page);
  await page.getByRole("button", { name: "Collapse sidebar" }).click(); await expect(page.locator(".app-shell")).toHaveClass(/sidebar-collapsed/);
  await page.getByRole("button", { name: "Expand sidebar" }).click(); await expect(page.locator(".app-shell")).not.toHaveClass(/sidebar-collapsed/);
  await page.getByRole("button", { name: /Generate posts/ }).click(); await page.getByRole("button", { name: "Close" }).click(); await expect(page.locator(".generator-modal")).toHaveCount(0);
  await page.getByRole("button", { name: /Generate posts/ }).click();
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  await page.locator("#postTopic").fill("short"); await expect(page.getByText(/more characters/)).toBeVisible();
  await page.locator("#postTopic").fill("L".repeat(2000));
  await page.getByRole("button", { name: "Select all" }).click();
  for (const channel of ["LinkedIn", "Instagram", "Facebook", "X", "Blog"]) await expect(page.locator(`[data-channel="${channel}"]`)).toHaveAttribute("aria-pressed", "true");
  await page.locator('[data-channel="X"]').click(); await page.locator('[data-channel="X"]').click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.locator("#publishDate").fill(shifted(-1)); await expect(page.getByRole("button", { name: "Generate drafts" })).toBeDisabled();
  await page.getByRole("button", { name: "Back" }).click(); await expect(page.locator("#postTopic")).toHaveValue("L".repeat(2000));
  await page.getByRole("button", { name: "Continue" }).click(); await page.locator("#publishDate").fill(shifted(1)); await page.locator("#publishTime").fill("10:00");
  await page.locator("#extraInstructions").fill("I".repeat(1000)); await page.locator("#referenceLinks").fill("not-a-url\nhttps://example.com");
  await page.locator("#referenceFiles").setInputFiles({ name: "brief.txt", mimeType: "text/plain", buffer: Buffer.from("brief") });
  await page.getByRole("button", { name: "Generate drafts" }).click(); await expect(page.locator(".review-tabs button")).toHaveCount(6); await page.getByRole("button", { name: "Close" }).click();

  await page.locator(".profile-mini").click();
  await page.locator('[name="name"]').fill(""); await page.locator('[name="email"]').fill("invalid"); expect(await page.locator("#profileForm").evaluate((form) => form.checkValidity())).toBe(false);
  await page.locator('[name="name"]').fill("N".repeat(180)); await page.locator('[name="email"]').fill("qa@example.com"); await page.locator('[name="role"]').fill("R".repeat(120)); await page.getByRole("button", { name: "Save profile" }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  await page.locator(".header-profile").click();
  await page.locator("#profilePhotoInput").setInputFiles({ name: "bad.txt", mimeType: "text/plain", buffer: Buffer.from("bad") }); await expect(page.locator(".toast.error")).toContainText("Choose an image file");
  await page.locator("#profilePhotoInput").setInputFiles(imageFile); await expect(page.getByRole("button", { name: "Use photo" })).toBeEnabled(); await page.locator("#cropZoom").fill("1.5"); await page.locator("#cropCanvas").dragTo(page.locator("#cropCanvas"), { sourcePosition: { x: 120, y: 120 }, targetPosition: { x: 145, y: 135 } }); await page.getByRole("button", { name: "Cancel" }).click();
  await page.locator("#profilePhotoInput").setInputFiles(imageFile); await expect(page.getByRole("button", { name: "Use photo" })).toBeEnabled(); await page.getByRole("button", { name: "Use photo" }).click(); await expect(page.locator(".header-profile img.avatar")).toBeVisible();
  await expect(page.locator(".profile-mini img.avatar")).toBeVisible(); await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Integrations", exact: true }).click(); await expect(page.getByText("Blog", { exact: true })).toBeVisible(); await expect(page.getByRole("button", { name: "Connect" }).last()).toBeDisabled();
  await page.getByRole("button", { name: "Notifications", exact: true }).click(); const reviewToggle = page.locator('[data-notification="notificationReviews"]'); await reviewToggle.uncheck(); expect(await page.evaluate(() => JSON.parse(localStorage.getItem("growth30.planner.v1")).settings.notificationReviews)).toBe(false);
  await page.getByRole("button", { name: "My Profile", exact: true }).click(); await page.getByRole("button", { name: "Remove photo" }).click(); await expect(page.locator(".header-profile img.avatar")).toHaveCount(0);
});

test("tabbed review, asset actions, edit warnings, approval, scheduling and deletion work", async ({ page }) => {
  test.setTimeout(60000);
  await start(page, [post("review", topic, shifted(1), ["LinkedIn", "Instagram", "Facebook", "X", "Blog"])]); await page.getByRole("button", { name: "Posts", exact: true }).click(); await page.locator("[data-open-post]").click();
  for (const channel of ["LinkedIn", "Instagram", "Facebook", "X", "Blog", "Assets"]) { await page.locator(`[data-review-tab="${channel}"]`).click(); await expect(page.locator(`[data-review-panel="${channel}"]`)).toBeVisible(); }
  await page.locator('[data-review-tab="Blog"]').click();
  await page.locator('[data-copy="title"]').fill("Edited article title"); await page.locator('[data-copy="summary"]').fill("S".repeat(500)); await page.locator('[data-copy="body"]').fill("B".repeat(5000)); await page.locator('[data-copy="seoTitle"]').fill("SEO title"); await page.locator('[data-copy="seoDescription"]').fill("D".repeat(180)); await page.locator('[data-copy="link"][data-channel="Blog"]').fill("invalid-url");
  page.once("dialog", (dialog) => dialog.dismiss()); await page.getByRole("button", { name: "Close" }).click(); await expect(page.locator(".drawer")).toBeVisible();
  await page.getByRole("button", { name: "Save changes" }).click(); await expect(page.locator('[data-copy="title"]')).toHaveValue("Edited article title");
  await page.locator('[data-review-tab="LinkedIn"]').click(); await page.locator('[data-copy="caption"][data-channel="LinkedIn"]').fill("C".repeat(1200)); await page.locator('[data-copy="hashtags"][data-channel="LinkedIn"]').fill("#One #Two"); await page.locator('[data-copy="link"][data-channel="LinkedIn"]').fill("https://example.com"); await page.getByRole("button", { name: "Save changes" }).click();
  await page.getByRole("button", { name: "Approve channel" }).click(); await expect(page.locator('[data-review-channel="LinkedIn"] .channel-review-heading .status-pill')).toHaveText("Approved");
  await page.locator('[data-review-tab="Blog"]').click();
  await page.locator('[data-review-panel="Blog"] [data-asset-action="regenerate"]').first().click();
  const replace = page.locator('[data-review-panel="Blog"] [data-asset-action="replace"]').first(); const chooserPromise = page.waitForEvent("filechooser"); await replace.click(); const chooser = await chooserPromise; await chooser.setFiles(imageFile); await expect(page.locator(".toast")).toContainText("Asset uploaded");
  await page.locator('[data-review-tab="Blog"]').click(); await page.locator('[data-review-panel="Blog"] [data-upload]').first().setInputFiles(imageFile); await expect(page.locator(".toast")).toContainText("Asset uploaded");
  const downloadPromise = page.waitForEvent("download"); await page.locator('[data-review-panel="Blog"] .asset-actions a').first().click(); const download = await downloadPromise; expect(download.suggestedFilename()).toBeTruthy();
  await page.getByRole("button", { name: "Approve all" }).click(); await expect(page.getByRole("button", { name: "Schedule", exact: true })).toBeEnabled(); await page.getByRole("button", { name: "Schedule", exact: true }).click(); await expect(page.locator(".drawer-header .status-pill")).toHaveText("Scheduled"); await page.getByRole("button", { name: "Mark published" }).click();
  page.once("dialog", (dialog) => dialog.dismiss()); await page.getByRole("button", { name: "Delete" }).click(); await expect(page.locator(".drawer")).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept()); await page.getByRole("button", { name: "Delete" }).click(); await expect(page.locator(".drawer")).toHaveCount(0);
});
