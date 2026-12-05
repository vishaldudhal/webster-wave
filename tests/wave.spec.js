import { expect, test } from "@playwright/test";

test("login, modules, multi-channel planning and mobile containment", async ({ page }) => {
  const html = await (await page.request.get("/")).text();
  expect(html).toContain('class="brand-loader"');
  expect((await page.request.get("/favicon.svg")).ok()).toBeTruthy();
  expect((await page.request.get("/brand/wave-momentum-mark.svg")).ok()).toBeTruthy();
  expect((await page.request.get("/brand/wave-momentum-mark-light.svg")).ok()).toBeTruthy();
  expect((await page.request.get("/brand/wave-momentum-lockup.svg")).ok()).toBeTruthy();
  expect((await page.request.get("/brand/wave-momentum-lockup-light.svg")).ok()).toBeTruthy();
  expect(await (await page.request.get("/favicon.svg")).text()).not.toContain('<rect width="128"');
  await page.goto("/");
  await expect(page.locator(".minimal-login .approved-brand-lockup")).toHaveAttribute("src", "/brand/wave-momentum-lockup.svg");
  await expect(page.locator(".minimal-login .approved-brand-lockup")).toHaveAttribute("alt", "wave by Webster");
  await expect(page.locator(".login-brand-panel, .login-promise, .login-proof")).toHaveCount(0);
  await expect(page.locator("#loginName")).toBeVisible();
  await expect(page.locator("#loginEmail")).toBeVisible();
  await expect(page.locator(".brand-mark")).toHaveCount(0);
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute("href", "/favicon.svg");
  await page.screenshot({ path: "test-results/wave-login.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".minimal-login-brand img")).toBeVisible();
  await page.screenshot({ path: "test-results/wave-login-mobile.png", fullPage: true });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.locator("#loginName").fill("Vishal Dudhal");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
  await expect(page.locator(".sidebar-brand .brand-lockup-image")).toBeVisible();
  await expect(page.locator(".sidebar-brand .brand-lockup-image")).toHaveAttribute("src", "/brand/wave-momentum-lockup-light.svg");
  await expect(page.locator(".sidebar-brand .momentum-mark")).toBeHidden();
  const profileEdgeGap = await page.evaluate(() => Math.round(window.innerWidth - document.querySelector(".profile-button").getBoundingClientRect().right));
  expect(profileEdgeGap).toBeLessThanOrEqual(10);
  await expect(page.locator("#viewRoot").getByRole("button", { name: /Add activity/i })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Open planner/ })).toBeVisible();
  await expect(page.locator(".app-main > .footer")).toHaveCount(0);
  await expect(page.getByText("At a glance", { exact: true })).toBeVisible();
  await expect(page.getByText("Activity & publishing trends", { exact: true })).toBeVisible();
  await expect(page.getByText("Needs your attention", { exact: true })).toBeVisible();
  await expect(page.locator(".glance-summary > button")).toHaveCount(3);
  await expect(page.locator(".data-ring, .snapshot-metric, .momentum-chart, .outcome-grid, .vertical-balance")).toHaveCount(0);
  const overviewShell = await page.evaluate(() => ({
    shellHeight: Math.round(document.querySelector(".saas-shell").getBoundingClientRect().height),
    railHeight: Math.round(document.querySelector(".sidebar-rail").getBoundingClientRect().height),
    sidebarHeight: Math.round(document.querySelector(".sidebar").getBoundingClientRect().height),
    footerBottomGap: Math.round(document.querySelector(".saas-shell").getBoundingClientRect().bottom - document.querySelector(".sidebar-foot").getBoundingClientRect().bottom),
  }));
  expect(overviewShell.railHeight).toBe(overviewShell.shellHeight);
  expect(overviewShell.sidebarHeight).toBe(overviewShell.shellHeight);
  expect(overviewShell.footerBottomGap).toBe(0);
  await page.getByRole("button", { name: "Content Publishing", exact: true }).click();
  await expect(page.getByRole("button", { name: "Content Publishing", exact: true })).toHaveClass(/active/);
  await page.getByRole("button", { name: "30 days", exact: true }).click();
  await expect(page.getByRole("button", { name: "30 days", exact: true })).toHaveClass(/active/);
  await expect(page.locator(".trend-chart, .trend-empty")).toBeVisible();
  await expect(page.locator("#notificationButton svg")).toBeVisible();
  await page.locator("#notificationButton").click();
  await expect(page.locator("#notificationsPopover").getByText("Notifications", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Daily briefing/ })).toHaveCount(0);
  await page.screenshot({ path: "test-results/wave-notifications.png" });
  await page.locator("#notificationButton").click();
  await page.locator("#sidebarToggle").click();
  await expect(page.locator(".saas-shell")).toHaveClass(/sidebar-collapsed/);
  await expect(page.locator(".sidebar-brand .momentum-mark")).toBeVisible();
  await expect(page.locator(".sidebar-brand .momentum-mark")).toHaveAttribute("src", "/brand/wave-momentum-mark-light.svg");
  await expect(page.locator(".sidebar-brand .brand-lockup-image")).toBeHidden();
  await expect(page.locator('[data-module="planner"]')).toHaveAttribute("data-tooltip", "Planner");
  await page.waitForTimeout(250);
  await page.screenshot({ path: "test-results/wave-sidebar-collapsed.png", fullPage: true });
  await page.locator("#sidebarToggle").click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "test-results/wave-overview.png", fullPage: true });

  await page.getByRole("button", { name: /New activity/ }).click();
  await page.getByRole("button", { name: /Plan Content/ }).click();
  await page.waitForTimeout(250);
  await page.screenshot({ path: "test-results/wave-content-form.png", fullPage: true });
  await expect(page.locator("#activityTopic")).toBeVisible();
  await expect(page.locator("#contentInstructions")).toBeVisible();
  await expect(page.locator("#contentResources")).toBeVisible();
  await expect(page.locator("#contentAttachmentInput")).toBeAttached();
  await expect(page.locator("#activityCategory")).toContainText("Brand Awareness");
  await expect(page.getByText("Content Details", { exact: true })).toBeVisible();
  await expect(page.locator("#activityPriority, .production-checklist, .more-options")).toHaveCount(0);
  const formUi = await page.evaluate(() => {
    const modal = document.querySelector(".form-modal");
    const header = modal.querySelector(".modal-head");
    const scroll = modal.querySelector(".form-scroll-region");
    const footer = modal.querySelector(".form-actions");
    const buttonHeights = [...footer.querySelectorAll(".button:not(.hidden)")].map((button) => button.getBoundingClientRect().height);
    const selectStyle = getComputedStyle(document.querySelector("#contentFormat"));
    return {
      modalOverflow: getComputedStyle(modal).overflow,
      scrollOverflow: getComputedStyle(scroll).overflowY,
      headerTop: Math.round(header.getBoundingClientRect().top),
      modalTop: Math.round(modal.getBoundingClientRect().top),
      footerBottom: Math.round(footer.getBoundingClientRect().bottom),
      modalBottom: Math.round(modal.getBoundingClientRect().bottom),
      buttonHeights,
      selectBackgroundPosition: selectStyle.backgroundPosition,
    };
  });
  expect(formUi.modalOverflow).toBe("hidden");
  expect(formUi.scrollOverflow).toBe("auto");
  expect(Math.abs(formUi.headerTop - formUi.modalTop)).toBeLessThanOrEqual(1);
  expect(Math.abs(formUi.footerBottom - formUi.modalBottom)).toBeLessThanOrEqual(1);
  expect(formUi.buttonHeights.every((height) => height === 42)).toBeTruthy();
  expect(formUi.selectBackgroundPosition).toContain("12px");
  expect(formUi.selectBackgroundPosition).toContain("50%");
  await page.locator("#activityTopic").fill("Multi-channel launch proof");
  await page.locator("#contentFormat").selectOption("Video");
  await page.locator(".form-scroll-region").evaluate((element) => { element.scrollTop = element.scrollHeight; });
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect.poll(() => page.locator(".form-scroll-region").evaluate((element) => element.scrollTop)).toBe(0);
  await expect(page.getByText("Publishing Settings", { exact: true })).toBeVisible();
  await page.waitForTimeout(250);
  await page.screenshot({ path: "test-results/wave-content-publishing.png", fullPage: true });
  await page.locator('[data-publish-channel="LinkedIn"]').check();
  await page.locator('[data-publish-channel="YouTube"]').check();
  await page.locator('[data-publish-channel="Website"]').check();
  await expect(page.getByText("Connected accounts")).toHaveCount(2);
  await page.locator('[data-publish-account="LinkedIn"]').check();
  await page.locator('[data-publish-account="YouTube"]').check();
  await page.locator("[data-website-destination]").selectOption("General Blog");
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileModal = await page.evaluate(() => {
    const modal = document.querySelector(".form-modal").getBoundingClientRect();
    const footer = document.querySelector(".form-modal .form-actions").getBoundingClientRect();
    return { modalTop: modal.top, modalBottom: modal.bottom, footerBottom: footer.bottom, viewport: innerHeight };
  });
  expect(mobileModal.modalTop).toBeGreaterThanOrEqual(0);
  expect(mobileModal.footerBottom).toBeLessThanOrEqual(mobileModal.viewport);
  expect(Math.abs(mobileModal.footerBottom - mobileModal.modalBottom)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: "test-results/wave-content-publishing-mobile.png", fullPage: true });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.locator("#activityTopic")).toHaveValue("Multi-channel launch proof");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.locator("#overlay").getByRole("button", { name: "Plan content", exact: true }).click();

  await expect(page.getByRole("heading", { name: "Content Studio", exact: true })).toBeVisible();
  await expect(page.locator(".studio-row").filter({ hasText: "Why consistent digital growth beats random bursts" })).toBeVisible();
  await expect(page.locator(".studio-row").filter({ hasText: "Why consistent digital growth beats random bursts" }).getByText("Demo AI", { exact: true })).toBeVisible();
  await page.locator(".studio-row").filter({ hasText: "Why consistent digital growth beats random bursts" }).click();
  await expect(page.getByText("Demo AI output", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Consistency is a growth strategy", exact: true })).toBeVisible();
  await expect(page.getByText("Most businesses do not need more growth ideas.", { exact: false })).toBeVisible();
  await page.screenshot({ path: "test-results/wave-demo-ai-content.png", fullPage: true });
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.locator(".studio-row").filter({ hasText: "Multi-channel launch proof" })).toBeVisible();
  const studioType = await page.evaluate(() => {
    const size = (selector) => parseFloat(getComputedStyle(document.querySelector(selector)).fontSize);
    return { filter: size(".studio-tabs button"), header: size(".studio-list > header"), title: size(".studio-content-name strong"), secondary: size(".studio-row small"), status: size(".studio-status") };
  });
  expect(studioType.filter).toBeGreaterThanOrEqual(13);
  expect(studioType.header).toBeGreaterThanOrEqual(12);
  expect(studioType.title).toBeGreaterThanOrEqual(14);
  expect(studioType.secondary).toBeGreaterThanOrEqual(12);
  expect(studioType.status).toBeGreaterThanOrEqual(11);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "test-results/wave-content-studio.png", fullPage: true });
  const studioBottomGap = await page.evaluate(() => {
    const content = document.querySelector(".content-studio");
    const list = document.querySelector(".studio-list");
    return Math.round(content.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom);
  });
  expect(studioBottomGap).toBe(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  const dismissStudioBriefing = page.getByRole("button", { name: "Dismiss", exact: true });
  if (await dismissStudioBriefing.isVisible()) await dismissStudioBriefing.click();
  await page.screenshot({ path: "test-results/wave-content-studio-mobile.png", fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.locator(".studio-row").filter({ hasText: "Multi-channel launch proof" }).click();
  await expect(page.getByText("AI content is not available yet", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve content" })).toHaveCount(0);
  const drawerType = await page.evaluate(() => {
    const read = (selector) => { const style = getComputedStyle(document.querySelector(selector)); return { size: parseFloat(style.fontSize), weight: Number(style.fontWeight) }; };
    return { date: read(".content-date"), state: read(".integration-state small"), label: read(".content-brief > div span"), output: read(".studio-output-empty p"), target: read(".publishing-target small") };
  });
  expect(Object.values(drawerType).every((style) => style.size >= 12)).toBeTruthy();
  expect([drawerType.state, drawerType.output, drawerType.target].every((style) => style.weight >= 500)).toBeTruthy();
  await page.getByRole("button", { name: "Done", exact: true }).click();

  await page.getByRole("button", { name: /Planner/ }).click();
  await expect(page.getByText("Connected execution board")).toBeVisible();
  await expect(page.getByText("Publishing channel", { exact: true })).toHaveCount(6);
  await expect(page.locator('[data-inline-title][value="Multi-channel launch proof"]')).toHaveCount(3);
  const data = await page.evaluate(() => JSON.parse(localStorage.getItem("growth30.planner.v1")));
  const created = data.activities.filter((activity) => activity.title === "Multi-channel launch proof");
  expect(created).toHaveLength(1);
  expect(created[0].kind).toBe("content");
  expect(created[0].contentStatus).toBe("Draft");
  expect(created[0].contentFormat).toBe("Video");
  expect(created[0].publicationTargets.map((target) => target.channel).sort()).toEqual(["LinkedIn", "Website", "YouTube"]);
  expect(created[0].publicationTargets.filter((target) => target.channel !== "Website").every((target) => target.accounts.includes("Webster Solutions"))).toBeTruthy();
  expect(created[0].publicationTargets.filter((target) => target.channel !== "Website").every((target) => target.accountStatuses[0].status === "Draft")).toBeTruthy();
  expect(created[0].publicationTargets.find((target) => target.channel === "Website").destination).toBe("General Blog");
  expect(created[0].publicationTargets.every((target) => target.status === "Draft")).toBeTruthy();
  const linkedInStatus = page.locator('.week-card:has([data-inline-title][value="Multi-channel launch proof"]):has([data-channel="LinkedIn"]) select');
  page.once("dialog", (dialog) => dialog.accept());
  await linkedInStatus.selectOption("Published");
  const blocked = await page.evaluate(() => JSON.parse(localStorage.getItem("growth30.planner.v1")).activities.find((activity) => activity.title === "Multi-channel launch proof"));
  expect(blocked.publicationTargets.find((target) => target.channel === "LinkedIn").status).toBe("Draft");

  await page.locator('.week-card:has([data-inline-title][value="Multi-channel launch proof"]):has([data-channel="LinkedIn"]) [data-weekly-open]').click();
  await page.getByRole("button", { name: "Start production" }).click();
  await page.getByRole("button", { name: "Submit for review" }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.locator("#notificationButton").click();
  await expect(page.locator('#notificationsPopover [data-notification]').filter({ hasText: "Multi-channel launch proof" })).toHaveCount(0);
  await page.locator("#notificationButton").click();
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem("growth30.planner.v1"));
    const item = data.activities.find((activity) => activity.title === "Multi-channel launch proof");
    item.generationStatus = "ready";
    item.contentOutput = { title: "Multi-channel launch proof", body: "A real generated draft for review.", creativeBrief: "Use a clear product-led visual.", platformCopy: [{ channel: "LinkedIn", account: "Webster Solutions", text: "Launch with proof, not promises." }], generatedAt: "2026-12-02", revision: 1 };
    localStorage.setItem("growth30.planner.v1", JSON.stringify(data));
  });
  await page.reload();
  const dismissReloadBriefing = page.getByRole("button", { name: "Dismiss", exact: true });
  if (await dismissReloadBriefing.isVisible()) await dismissReloadBriefing.click();
  await page.locator("#notificationButton").click();
  await expect(page.locator('#notificationsPopover [data-notification]').filter({ hasText: "Multi-channel launch proof" })).toBeVisible();
  await page.locator('#notificationsPopover [data-notification]').filter({ hasText: "Multi-channel launch proof" }).click();
  await expect(page.locator(".content-review-modal h2")).toHaveText("Multi-channel launch proof");
  await expect(page.getByText("A real generated draft for review.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Approve content" }).click();
  await expect(page.locator(".drawer-badges .studio-status")).toHaveText("Approved");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await linkedInStatus.selectOption("Published");
  const published = await page.evaluate(() => JSON.parse(localStorage.getItem("growth30.planner.v1")).activities.find((activity) => activity.title === "Multi-channel launch proof"));
  expect(published.publicationTargets.find((target) => target.channel === "LinkedIn").status).toBe("Published");
  expect(published.publicationTargets.find((target) => target.channel === "LinkedIn").accountStatuses[0].status).toBe("Published");
  await page.screenshot({ path: "test-results/wave-planner.png", fullPage: true });

  await expect(page.locator(".view-switch button")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "All Activities" })).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("heading", { name: "Planner", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Weekly Planner" })).toHaveClass(/active/);
  await expect(page.getByRole("button", { name: "All Activities" })).toHaveCount(0);
  const dismissBriefing = page.getByRole("button", { name: "Dismiss", exact: true });
  if (await dismissBriefing.isVisible()) await dismissBriefing.click();

  await page.getByRole("button", { name: /Settings/ }).click();
  await page.getByRole("button", { name: "Data Management" }).click();
  await expect(page.getByRole("heading", { name: "Data Management" })).toBeVisible();
  await page.locator("#openDataTools").click();
  await expect(page.locator("#overlay").getByRole("heading", { name: "Backup & restore", exact: true })).toBeVisible();
  await page.locator("#overlay").getByRole("button", { name: "×" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.locator("#loadDemoData").click();
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
  const demo = await page.evaluate(() => JSON.parse(localStorage.getItem("growth30.planner.v1")));
  expect(demo.activities.length).toBeGreaterThanOrEqual(23);
  expect(demo.activities.some((activity) => activity.title === "Multi-channel launch proof")).toBe(false);
  expect(demo.profile.name).toBe("Vishal Dudhal");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "test-results/wave-mobile-viewport.png" });
  await page.screenshot({ path: "test-results/wave-mobile.png", fullPage: true });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("version 3 plans migrate without losing activities", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("webster.wave.session.v1", "active");
    localStorage.setItem("growth30.planner.v1", JSON.stringify({ schemaVersion: 3, activities: [{ id: "legacy", title: "Legacy activity", date: "2026-11-17", vertical: "Marketing", owner: "Vishal", platform: "LinkedIn", items: [] }], recurrences: [], team: ["Vishal"], verticals: ["Marketing"] }));
  });
  await page.goto("/");
  const migrated = await page.evaluate(() => JSON.parse(localStorage.getItem("growth30.planner.v1")));
  expect(migrated.schemaVersion).toBe(10);
  expect(migrated.activities.find((activity) => activity.id === "legacy").publicationTargets).toEqual([{ channel: "LinkedIn", status: "Scheduled", accounts: [], accountStatuses: [], destination: "" }]);
});

test("existing planned content receives reviewable demo AI output", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("webster.wave.session.v1", "active");
    localStorage.setItem("growth30.planner.v1", JSON.stringify({
      schemaVersion: 9,
      activities: [{ id: "team-culture", demoContent: true, kind: "content", title: "Team and Culture", topic: "Team and Culture", date: "2026-12-07", vertical: "Marketing", owner: "Vishal", contentFormat: "Reel", contentStatus: "Ready for Review", generationStatus: "ready", items: [], publicationTargets: [{ channel: "Instagram", status: "Ready for Review", accounts: [], accountStatuses: [] }, { channel: "LinkedIn", status: "Ready for Review", accounts: [], accountStatuses: [] }], contentOutput: { title: "Team and Culture", body: "Hook\nWhat if team and culture was not just an idea, but something your audience could see and feel?", creativeBrief: "Use a candid team moment.", platformCopy: [{ channel: "Instagram", text: "Meet the team." }, { channel: "LinkedIn", text: "Culture shapes the work." }], generatedAt: "2026-12-05T09:00:00.000Z", revision: 1 } }],
      recurrences: [], team: ["Vishal"], verticals: ["Marketing"],
    }));
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Content Studio" }).click();
  await page.locator(".studio-row").filter({ hasText: "Team and Culture" }).click();
  await expect(page.getByText("Demo AI output", { exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: "Indian creative team collaborating in a modern studio" })).toBeVisible();
  await expect(page.getByText("Reel cover", { exact: true })).toBeVisible();
  await expect(page.getByText("AI content is not available yet", { exact: true })).toHaveCount(0);
  await expect(page.getByText("What if team and culture was not just an idea", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Review content" })).toBeVisible();
  await page.screenshot({ path: "test-results/wave-team-culture-demo-output.png", fullPage: true });
  const migrated = await page.evaluate(() => JSON.parse(localStorage.getItem("growth30.planner.v1")));
  const content = migrated.activities.find((activity) => activity.id === "team-culture");
  expect(migrated.schemaVersion).toBe(10);
  expect(content.contentStatus).toBe("Ready for Review");
  expect(content.generationStatus).toBe("ready");
  expect(content.contentOutput.platformCopy).toHaveLength(2);
  expect(content.contentOutput.assets).toHaveLength(1);
});

test("planner view, period and filters persist across reloads", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("webster.wave.session.v1", "active"));
  await page.goto("/");
  const dismissBriefing = page.getByRole("button", { name: "Dismiss", exact: true });
  if (await dismissBriefing.isVisible()) await dismissBriefing.click();

  await page.getByRole("button", { name: /Planner/ }).click();
  await page.getByRole("button", { name: "Monthly Calendar" }).click();
  await page.getByRole("button", { name: "Marketing", exact: true }).click();
  await page.locator("#ownerFilter").selectOption("Aisha");
  await page.locator("#statusFilter").selectOption("In progress");
  await page.locator("#nextPeriod").click();
  const visibleMonth = await page.locator(".calendar-panel h2").textContent();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Planner", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Monthly Calendar" })).toHaveClass(/active/);
  await expect(page.getByRole("button", { name: "Marketing", exact: true })).toHaveClass(/active/);
  await expect(page.locator("#ownerFilter")).toHaveValue("Aisha");
  await expect(page.locator("#statusFilter")).toHaveValue("In progress");
  await expect(page.locator(".calendar-panel h2")).toHaveText(visibleMonth);
});

test("contextual activity flow and categorized settings remain integration-ready", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("webster.wave.session.v1", "active"));
  await page.goto("/");
  const dismissBriefing = page.getByRole("button", { name: "Dismiss", exact: true });
  if (await dismissBriefing.isVisible()) await dismissBriefing.click();

  await page.getByRole("button", { name: /New activity/ }).click();
  await page.getByRole("button", { name: /Plan an Activity/ }).click();
  await expect(page.getByRole("heading", { name: "Plan an Activity" })).toBeVisible();
  await expect(page.locator("#publishingSection")).toBeHidden();
  await expect(page.locator(".additional-details")).not.toHaveAttribute("open", "");
  await expect(page.locator("#activityTime")).toBeVisible();
  await expect(page.getByLabel("Notes")).toHaveCount(0);
  await expect(page.getByLabel("Outcome")).toHaveCount(0);
  await page.screenshot({ path: "test-results/wave-activity-form.png", fullPage: true });
  await page.locator("#activityType").selectOption("Follow-up");
  await expect(page.locator('[data-context="contact"]')).toBeVisible();
  await expect(page.locator('[data-context="meeting"]')).toBeHidden();
  await expect(page.locator('[data-context="location"]')).toBeHidden();
  await expect(page.locator("#checklistEditor .check-edit")).toHaveCount(5);
  await page.locator("#activityTitle").fill("Follow up after discovery call");
  await page.locator("#overlay").getByRole("button", { name: "Plan activity", exact: true }).click();
  const created = await page.evaluate(() => JSON.parse(localStorage.getItem("growth30.planner.v1")).activities.find((item) => item.title === "Follow up after discovery call"));
  expect(created.kind).toBe("activity");
  expect(created.publicationTargets).toEqual([]);

  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.locator(".settings-nav button")).toHaveCount(7);
  await page.getByRole("button", { name: "Verticals & Templates" }).click();
  await page.getByRole("button", { name: "Content Templates" }).click();
  await expect(page.getByRole("button", { name: "Remove Brand Awareness" })).toBeVisible();
  await page.locator("#newObjective").fill("Customer Advocacy");
  await page.getByRole("button", { name: "Add objective" }).click();
  await expect(page.getByRole("button", { name: "Remove Customer Advocacy" })).toBeVisible();
  await page.getByRole("button", { name: "Integrations" }).click();
  await expect(page.locator(".integration-card")).toHaveCount(6);
  await expect(page.getByText("No connection is active.")).toBeVisible();
  await expect(page.getByText("Connected", { exact: true })).toHaveCount(0);
  const readability = await page.evaluate(() => {
    const size = (selector) => parseFloat(getComputedStyle(document.querySelector(selector)).fontSize);
    const lineHeight = (selector) => parseFloat(getComputedStyle(document.querySelector(selector)).lineHeight);
    return {
      settingsNav: size(".settings-nav button"),
      settingsHeading: size(".settings-page-head h2"),
      settingsCopy: size(".settings-page-head p"),
      integrationTitle: size(".integration-card h3"),
      integrationCopy: size(".integration-card p"),
      integrationCopyLineHeight: lineHeight(".integration-card p"),
      sidebarProfile: size(".sidebar-profile strong"),
    };
  });
  expect(readability.settingsNav).toBeGreaterThanOrEqual(13);
  expect(readability.settingsHeading).toBeGreaterThanOrEqual(21);
  expect(readability.settingsCopy).toBeGreaterThanOrEqual(13);
  expect(readability.integrationTitle).toBeGreaterThanOrEqual(14);
  expect(readability.integrationCopy).toBeGreaterThanOrEqual(12);
  expect(readability.integrationCopyLineHeight).toBeGreaterThanOrEqual(readability.integrationCopy * 1.4);
  expect(readability.sidebarProfile).toBeGreaterThanOrEqual(13);
  await page.screenshot({ path: "test-results/wave-settings-integrations.png", fullPage: true });
});

test("recurring content repeats the schedule with blank topics and supports change requests", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("webster.wave.session.v1", "active"));
  await page.goto("/");
  const dismissBriefing = page.getByRole("button", { name: "Dismiss", exact: true });
  if (await dismissBriefing.isVisible()) await dismissBriefing.click();

  await page.getByRole("button", { name: /New activity/ }).click();
  await page.getByRole("button", { name: /Plan Content/ }).click();
  await page.locator("#activityTopic").fill("Founder insight series");
  await page.locator("#activityCategory").selectOption("Brand Authority");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.locator('[data-publish-channel="LinkedIn"]').check();
  await page.locator('[data-publish-account="LinkedIn"]').check();
  await page.locator("#recurrenceFrequency").selectOption("weekly");
  await page.getByRole("button", { name: "Plan content", exact: true }).click();

  const recurrence = await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem("growth30.planner.v1"));
    const first = data.activities.find((item) => item.title === "Founder insight series");
    return { first, future: data.activities.filter((item) => item.recurrenceId === first.recurrenceId && item.id !== first.id) };
  });
  expect(recurrence.first.contentStatus).toBe("Draft");
  expect(recurrence.future.length).toBeGreaterThan(0);
  expect(recurrence.future.every((item) => item.title === "Untitled content" && item.topic === "")).toBeTruthy();
  expect(recurrence.future.every((item) => item.contentStatus === "Draft" && item.items.every((step) => !step.done))).toBeTruthy();

  await page.getByRole("button", { name: "Planner", exact: true }).click();
  await page.locator('.week-card:has([data-inline-title][value="Founder insight series"]) [data-weekly-open]').click();
  await page.getByRole("button", { name: "Start production" }).click();
  await page.getByRole("button", { name: "Submit for review" }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem("growth30.planner.v1"));
    const item = data.activities.find((activity) => activity.title === "Founder insight series");
    item.generationStatus = "ready";
    item.contentOutput = { body: "A founder insight draft.", platformCopy: [{ channel: "LinkedIn", account: "Webster Solutions", text: "Consistency compounds." }], generatedAt: "2026-12-02", revision: 1 };
    localStorage.setItem("growth30.planner.v1", JSON.stringify(data));
  });
  await page.reload();
  await page.locator('.week-card:has([data-inline-title][value="Founder insight series"]) [data-weekly-open]').click();
  await page.getByRole("button", { name: "Preview & review" }).click();
  await page.locator("#reviewFeedback").fill("Strengthen the opening and add a concrete example.");
  await page.getByRole("button", { name: "Request changes" }).click();
  const revised = await page.evaluate(() => JSON.parse(localStorage.getItem("growth30.planner.v1")).activities.find((item) => item.title === "Founder insight series"));
  expect(revised.contentStatus).toBe("In Production");
  expect(revised.reviewNotes).toContain("concrete example");
});

test("typography remains readable and contained at 100% zoom", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("webster.wave.session.v1", "active"));
  await page.goto("/");
  const dismissBriefing = page.getByRole("button", { name: "Dismiss", exact: true });
  if (await dismissBriefing.isVisible()) await dismissBriefing.click();

  const typeStyles = await page.evaluate(() => {
    const read = (selector) => {
      const style = getComputedStyle(document.querySelector(selector));
      const channels = style.color.match(/[\d.]+/g).slice(0, 3).map(Number);
      const luminance = channels.map((value) => value / 255).map((value) => value <= .03928 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4).reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0);
      return { size: parseFloat(style.fontSize), lineHeight: parseFloat(style.lineHeight), weight: Number(style.fontWeight), whiteContrast: 1.05 / (luminance + .05) };
    };
    return {
      page: read(".page-heading h1"),
      navigation: read(".side-nav button"),
      activityTitle: read(".attention-copy > strong"),
      activityMeta: read(".attention-copy > small"),
      label: read(".glance-summary span"),
    };
  });
  expect(typeStyles.page.size).toBeGreaterThanOrEqual(24);
  expect(typeStyles.navigation.size).toBeGreaterThanOrEqual(13);
  expect(typeStyles.activityTitle.size).toBeGreaterThanOrEqual(14);
  expect(typeStyles.activityTitle.weight).toBeGreaterThanOrEqual(500);
  expect(typeStyles.activityMeta.size).toBeGreaterThanOrEqual(12);
  expect(typeStyles.activityMeta.weight).toBeGreaterThanOrEqual(500);
  expect(typeStyles.activityMeta.whiteContrast).toBeGreaterThanOrEqual(4.5);
  expect(typeStyles.label.size).toBeGreaterThanOrEqual(12);
  expect(typeStyles.label.whiteContrast).toBeGreaterThanOrEqual(4.5);
  expect(typeStyles.activityMeta.lineHeight).toBeGreaterThanOrEqual(typeStyles.activityMeta.size * 1.35);

  for (const module of ["planner", "studio", "settings", "overview"]) {
    await page.locator(`[data-module="${module}"]`).click();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(mobileOverflow).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => window.devicePixelRatio)).toBe(1);
});
