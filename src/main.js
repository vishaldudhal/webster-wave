import "./styles.css";
import "./typography.css";
import { CONTENT_FORMATS, DEFAULT_OWNER, MARKETING_CHANNELS, PUBLISHING_STATUSES, SESSION_KEY, UI_KEY, VERTICAL_TEMPLATES } from "./config.js";
import { daysInMonth, endOfWeek, firstOfMonth, lastOfMonth, monthTitle, niceDate, parseDate, shiftDate, shiftMonth, startOfWeek, today, weekDay } from "./dates.js";
import { addActivity, createBackup, deleteActivity, generatePostDrafts, getSchedule, loadDemoData, progress, restoreBackup, save, state, statusOf, syncRecurrences, uid, updateActivity } from "./store.js";

const UI_DEFAULTS = {
  activeModule: "posts",
  viewMode: "month",
  monthStart: firstOfMonth(),
  weekStart: startOfWeek(),
  selectedDate: today(),
  plannerFilter: "All",
  activitySearch: "",
  ownerFilter: "All",
  verticalFilter: "All",
  statusFilter: "All",
  studioFilter: "All",
  studioSearch: "",
  sidebarCollapsed: false,
  settingsSection: "profile",
};

function readUiPreferences() {
  try {
    const stored = JSON.parse(localStorage.getItem(UI_KEY) || "{}");
    const date = (value, fallback) => /^\d{4}-\d{2}-\d{2}$/.test(value || "") && !Number.isNaN(parseDate(value).getTime()) ? value : fallback;
    return {
      activeModule: ["posts", "calendar", "settings"].includes(stored.activeModule) ? stored.activeModule : stored.activeModule === "planner" ? "calendar" : stored.activeModule === "studio" ? "posts" : UI_DEFAULTS.activeModule,
      viewMode: "month",
      monthStart: firstOfMonth(date(stored.monthStart, UI_DEFAULTS.monthStart)),
      weekStart: startOfWeek(date(stored.weekStart, UI_DEFAULTS.weekStart)),
      selectedDate: date(stored.selectedDate, UI_DEFAULTS.selectedDate),
      plannerFilter: "Marketing",
      activitySearch: typeof stored.activitySearch === "string" ? stored.activitySearch : UI_DEFAULTS.activitySearch,
      ownerFilter: typeof stored.ownerFilter === "string" ? stored.ownerFilter : UI_DEFAULTS.ownerFilter,
      verticalFilter: typeof stored.verticalFilter === "string" ? stored.verticalFilter : UI_DEFAULTS.verticalFilter,
      statusFilter: "All",
      studioFilter: ["All", "Draft", "In Production", "Ready for Review", "Approved", "Scheduled", "Published"].includes(stored.studioFilter) ? stored.studioFilter : UI_DEFAULTS.studioFilter,
      studioSearch: typeof stored.studioSearch === "string" ? stored.studioSearch : UI_DEFAULTS.studioSearch,
      sidebarCollapsed: stored.sidebarCollapsed === true,
      settingsSection: ["profile", "templates", "notifications", "integrations", "data"].includes(stored.settingsSection) ? stored.settingsSection : UI_DEFAULTS.settingsSection,
    };
  } catch {
    return { ...UI_DEFAULTS };
  }
}

const uiPreferences = readUiPreferences();
let { activeModule, viewMode, monthStart, weekStart, selectedDate, plannerFilter, activitySearch, ownerFilter, verticalFilter, statusFilter, studioFilter, studioSearch, sidebarCollapsed, settingsSection } = uiPreferences;
let settingsTemplateTab = "content";
let overviewTrendKind = "activities";
let overviewTrendRange = 7;
if (ownerFilter !== "All" && !state.team.includes(ownerFilter)) ownerFilter = "All";
if (verticalFilter !== "All" && !state.verticals.includes(verticalFilter)) verticalFilter = "All";
let reminderShown = false;

function saveUiPreferences() {
  localStorage.setItem(UI_KEY, JSON.stringify({ activeModule, viewMode, monthStart, weekStart, selectedDate, plannerFilter, activitySearch, ownerFilter, verticalFilter, statusFilter, studioFilter, studioSearch, sidebarCollapsed, settingsSection }));
}

const app = document.querySelector("#app");
const overlay = document.querySelector("#overlay");
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character]));
const priorityClass = (priority) => String(priority || "Medium").toLowerCase();
const statusClass = (activity) => statusOf(activity).toLowerCase().replace(" ", "-");
const isCarried = (activity) => activity.history.some((entry) => entry.type === "carried" || entry.from);
const brandAsset = (type = "mark", className = "momentum-mark", light = false) => `<img class="${className}" src="/brand/wave-momentum-${type}${light ? "-light" : ""}.svg" alt="${type === "lockup" ? "wave by Webster" : ""}"/>`;
const ICON_PATHS = {
  overview: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  planner: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  activities: '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>',
  studio: '<path d="M4 19.5V5.8A1.8 1.8 0 0 1 5.8 4h12.4A1.8 1.8 0 0 1 20 5.8v12.4a1.8 1.8 0 0 1-1.8 1.8H7Z"/><path d="M8 8h8M8 12h6M8 16h4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6 1.7 1.7 0 0 0-.4 1.1V21h-4v-.09A1.7 1.7 0 0 0 8.6 19.4a1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.6-1 1.7 1.7 0 0 0-1.1-.4H3v-4h.09A1.7 1.7 0 0 0 4.6 8.6a1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-.6 1.7 1.7 0 0 0 .4-1.1V3h4v.09A1.7 1.7 0 0 0 15.4 4.6a1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0 0 19.4 9c.12.36.33.7.6 1 .3.28.68.42 1.1.4H21v4h-.09c-.42-.02-.8.12-1.1.4-.28.3-.48.64-.6 1Z"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  chevronLeft: '<path d="m15 18-6-6 6-6"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  collapse: '<path d="M9 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 9l-3 3 3 3M12 12h9"/>',
  expand: '<path d="M15 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M9 9l3 3-3 3M12 12H3"/>',
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
};
const icon = (name, className = "") => `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[name] || ""}</svg>`;

function filteredActivities() {
  return state.activities.filter((activity) => {
    if (ownerFilter !== "All" && activity.owner !== ownerFilter) return false;
    if (verticalFilter !== "All" && activity.vertical !== verticalFilter) return false;
    if (statusFilter !== "All" && statusOf(activity) !== statusFilter) return false;
    return true;
  });
}

function commandMetrics() {
  const activities = state.activities;
  const current = today();
  return {
    today: activities.filter((activity) => activity.date === current && progress(activity) < 100),
    pending: activities.filter((activity) => activity.date <= current && progress(activity) < 100),
    followUps: activities.filter(isFollowUpDue),
    completed: activities.filter((activity) => activity.date === current && progress(activity) === 100),
  };
}

function optionList(values, selected, includeAll = false) {
  return `${includeAll ? `<option ${selected === "All" ? "selected" : ""}>All</option>` : ""}${values.map((value) => `<option value="${escapeHtml(value)}" ${selected === value ? "selected" : ""}>${escapeHtml(value)}</option>`).join("")}`;
}

function ensureVisibleRecurrences() {
  const anchor = viewMode === "month" ? monthStart : endOfWeek(weekStart);
  syncRecurrences(lastOfMonth(shiftMonth(firstOfMonth(anchor), 2)));
}

function render() {
  saveUiPreferences();
  if (localStorage.getItem(SESSION_KEY) !== "active") { renderLogin(); return; }
  ensureVisibleRecurrences();
  const notifications = notificationItems();
  const moduleTitles = { posts: ["Posts", "Generate, review, approve and schedule social media posts."], calendar: ["Calendar", "See every social post across your publishing calendar."], settings: ["Settings", "Configure your social publishing workspace."] };
  const [title, description] = moduleTitles[activeModule];
  app.innerHTML = `<div class="saas-shell ${sidebarCollapsed ? "sidebar-collapsed" : ""}">
    <div class="sidebar-rail"><aside class="sidebar" id="sidebar"><div class="sidebar-brand">${brandAsset("lockup", "brand-lockup-image", true)}${brandAsset("mark", "momentum-mark", true)}</div>
      <nav class="side-nav" aria-label="Primary navigation">${[["posts","Posts","studio"],["calendar","Calendar","planner"],["settings","Settings","settings"]].map(([key,label,iconName]) => `<button class="${activeModule === key ? "active" : ""}" data-module="${key}" data-tooltip="${label}" aria-label="${label}">${icon(iconName, "nav-icon")}<span>${label}</span></button>`).join("")}</nav>
      <div class="sidebar-foot"><div class="sidebar-profile"><span>${state.profile.avatar ? `<img src="${escapeHtml(state.profile.avatar)}" alt=""/>` : escapeHtml(initials(state.profile.name))}</span><div><strong>${escapeHtml(state.profile.name)}</strong><small>${escapeHtml(state.profile.role)}</small></div></div><button class="sidebar-toggle" id="sidebarToggle" data-tooltip="${sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}" aria-label="${sidebarCollapsed ? "Expand" : "Collapse"} sidebar">${icon(sidebarCollapsed ? "expand" : "collapse")}</button></div>
    </aside></div>
    <div class="app-main"><header class="topbar"><button class="mobile-menu" id="mobileMenu" aria-label="Open navigation">${icon("menu")}</button><div class="page-heading"><h1>${title}</h1><p>${description}</p></div><div class="top-actions"><button class="icon-action" id="notificationButton" aria-label="Open notifications">${icon("bell")}${notifications.length ? `<b>${notifications.length}</b>` : ""}</button><button class="button primary" id="addTop">✦ Generate posts</button><div class="profile-wrap"><button class="profile-button" id="profileButton"><span>${state.profile.avatar ? `<img src="${escapeHtml(state.profile.avatar)}" alt=""/>` : escapeHtml(initials(state.profile.name))}</span><div><strong>${escapeHtml(state.profile.name)}</strong><small>${escapeHtml(state.profile.role)}</small></div><i>⌄</i></button><div class="popover profile-menu hidden" id="profileMenu"><button data-profile-settings>My profile</button><button id="signOut">Sign out</button></div></div></div></header>
      <main class="content content-${activeModule}" id="viewRoot"></main>
    </div><div class="mobile-scrim hidden" id="mobileScrim"></div>
    <div class="popover notifications-popover hidden" id="notificationsPopover"><header><strong>Notifications</strong><span>${notifications.length} open</span></header>${notifications.length ? notifications.slice(0, 8).map((item) => `<button data-notification="${item.id}"><i class="${item.type}"></i><span><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.help)}</small></span></button>`).join("") : '<p class="empty-copy">You are all caught up.</p>'}</div>
  </div>`;

  if (activeModule === "posts") renderContentStudio();
  else if (activeModule === "calendar") renderPlanner();
  else renderSettings();
  bindShellEvents();
}

function bindShellEvents() {
  document.querySelector("#addTop").addEventListener("click", () => showActivityForm());
  document.querySelectorAll("[data-module]").forEach((button) => button.addEventListener("click", () => { activeModule = button.dataset.module; closeMobileSidebar(); render(); }));
  document.querySelector("#sidebarToggle").addEventListener("click", () => { sidebarCollapsed = !sidebarCollapsed; render(); });
  document.querySelector("#mobileMenu").addEventListener("click", () => { document.querySelector("#sidebar").classList.add("mobile-open"); document.querySelector("#mobileScrim").classList.remove("hidden"); });
  document.querySelector("#mobileScrim").addEventListener("click", closeMobileSidebar);
  document.querySelector("#notificationButton").addEventListener("click", (event) => { event.stopPropagation(); document.querySelector("#notificationsPopover").classList.toggle("hidden"); document.querySelector("#profileMenu").classList.add("hidden"); });
  document.querySelector("#profileButton").addEventListener("click", (event) => { event.stopPropagation(); document.querySelector("#profileMenu").classList.toggle("hidden"); document.querySelector("#notificationsPopover").classList.add("hidden"); });
  document.querySelector("[data-profile-settings]").addEventListener("click", () => { activeModule = "settings"; settingsSection = "profile"; render(); });
  document.querySelector("#signOut").addEventListener("click", () => { localStorage.removeItem(SESSION_KEY); render(); });
  document.querySelectorAll("[data-notification]").forEach((button) => button.addEventListener("click", () => {
    document.querySelector("#notificationsPopover").classList.add("hidden");
    const activity = state.activities.find((item) => item.id === button.dataset.notification);
    if (activity?.kind === "content") showContentStudioDetail(activity.id);
  }));
}

function initials(name) { return String(name || "W").split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase(); }
function closeMobileSidebar() { document.querySelector("#sidebar")?.classList.remove("mobile-open"); document.querySelector("#mobileScrim")?.classList.add("hidden"); }
function notificationItems() {
  const items = [];
  for (const activity of state.activities) {
    if (state.settings.notificationReviews !== false && activity.kind === "content" && activity.contentStatus === "Ready for Review" && activity.contentOutput) items.push({ id: activity.id, title: activity.title, help: "Post drafts are ready for review", type: "review" });
    else if (state.settings.notificationPublishing !== false && activity.publicationTargets?.some((target) => target.status === "Approved" || target.status === "Scheduled")) items.push({ id: activity.id, title: activity.title, help: `${activity.publicationTargets.filter((target) => target.status === "Approved" || target.status === "Scheduled").length} publishing update${activity.publicationTargets.length === 1 ? "" : "s"}`, type: "publishing" });
  }
  return items.sort((a, b) => a.type.localeCompare(b.type));
}

function renderLogin() {
  app.innerHTML = `<section class="minimal-login"><form class="login-card" id="loginForm" aria-label="Sign in to wave"><div class="minimal-login-brand">${brandAsset("lockup", "approved-brand-lockup")}</div><label class="field">Name<input id="loginName" required autocomplete="name" value="${escapeHtml(state.profile.name)}" placeholder="Your name"/></label><label class="field">Work email<input id="loginEmail" type="email" autocomplete="email" value="${escapeHtml(state.profile.email)}" placeholder="you@company.com"/></label><button class="button primary login-submit">Continue</button></form></section>`;
  document.querySelector("#loginForm").addEventListener("submit", (event) => { event.preventDefault(); state.profile.name = document.querySelector("#loginName").value.trim() || DEFAULT_OWNER; state.profile.email = document.querySelector("#loginEmail").value.trim(); if (!state.team.includes(state.profile.name)) state.team.push(state.profile.name); save(); localStorage.setItem(SESSION_KEY, "active"); render(); });
}

function periodActivities(start, end) { return state.activities.filter((activity) => activity.date >= start && activity.date <= end); }
function completionRate(activities) { return activities.length ? Math.round(activities.reduce((sum, activity) => sum + progress(activity), 0) / activities.length) : 0; }

function overviewTrendSeries(kind, range) {
  return Array.from({ length: range }, (_, index) => {
    const date = shiftDate(today(), index - range + 1);
    const activities = state.activities.filter((activity) => activity.date === date);
    const value = kind === "activities"
      ? activities.filter((activity) => activity.kind !== "content").length
      : activities.filter((activity) => activity.kind === "content").reduce((sum, activity) => sum + Math.max(1, activity.publicationTargets?.length || 0), 0);
    return { date, value };
  });
}

function overviewTrendChart(series, kind) {
  const total = series.reduce((sum, point) => sum + point.value, 0);
  const label = kind === "activities" ? "growth activities" : "publishing targets";
  if (!total) return `<div class="trend-empty"><span>${icon(kind === "activities" ? "planner" : "arrowRight")}</span><strong>No ${label} in this period</strong><p>Your chart will appear when work is planned in this date range.</p></div>`;
  const compact = window.matchMedia("(max-width: 780px)").matches;
  const width = compact ? 360 : 760; const height = compact ? 220 : 238; const left = compact ? 32 : 42; const right = compact ? 10 : 18; const top = 18; const bottom = compact ? 34 : 38;
  const plotWidth = width - left - right; const plotHeight = height - top - bottom;
  const maximum = Math.max(...series.map((point) => point.value), 1);
  const points = series.map((point, index) => ({ ...point, x: left + (series.length === 1 ? plotWidth / 2 : index / (series.length - 1) * plotWidth), y: top + plotHeight - point.value / maximum * plotHeight }));
  const line = points.map((point, index) => `${index ? "L" : "M"}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(" ");
  const area = `${line} L${points.at(-1).x.toFixed(1)},${top + plotHeight} L${points[0].x.toFixed(1)},${top + plotHeight} Z`;
  const grid = [0, .5, 1].map((ratio) => { const y = top + plotHeight - ratio * plotHeight; return `<g><line x1="${left}" y1="${y}" x2="${width - right}" y2="${y}"/><text x="${left - 12}" y="${y + 4}">${Math.round(maximum * ratio)}</text></g>`; }).join("");
  const labelEvery = series.length === 7 ? 1 : 5;
  const dates = points.map((point, index) => index % labelEvery === 0 || index === points.length - 1 ? `<text x="${point.x}" y="${height - 10}">${parseDate(point.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</text>` : "").join("");
  const dots = points.map((point) => `<g class="trend-point"><circle cx="${point.x}" cy="${point.y}" r="4"/><circle class="trend-hit" cx="${point.x}" cy="${point.y}" r="12"><title>${niceDate(point.date, { year: "numeric" })}: ${point.value} ${label}</title></circle></g>`).join("");
  return `<div class="trend-chart-wrap"><svg class="trend-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${total} ${label} across the selected period"><g class="trend-grid">${grid}</g><path class="trend-area" d="${area}"/><path class="trend-line" d="${line}"/><g class="trend-dates">${dates}</g>${dots}</svg></div>`;
}

function renderOverview() {
  const current = today();
  const todayActivities = state.activities.filter((activity) => activity.date === current);
  const remainingToday = todayActivities.filter((activity) => progress(activity) < 100);
  const completedToday = todayActivities.filter((activity) => progress(activity) === 100);
  const upcomingEnd = shiftDate(current, 7);
  const upcoming = state.activities.filter((activity) => activity.date > current && activity.date <= upcomingEnd && progress(activity) < 100);
  const approvals = state.activities.filter((activity) => activity.kind === "content" && activity.contentStatus === "Ready for Review");
  const upcomingVerticals = new Set(upcoming.map((activity) => activity.vertical)).size;
  const attention = [];
  const seen = new Set();
  const addAttention = (activity, type, label, detail, rank) => { if (seen.has(activity.id)) return; seen.add(activity.id); attention.push({ activity, type, label, detail, rank }); };
  approvals.forEach((activity) => addAttention(activity, "review", "Approval needed", "Content is ready for review", 0));
  state.activities.filter((activity) => activity.date < current && progress(activity) < 100).forEach((activity) => addAttention(activity, "urgent", "Overdue", `Planned for ${niceDate(activity.date)}`, 1));
  state.activities.filter(isFollowUpDue).forEach((activity) => addAttention(activity, "followup", "Follow-up due", `Due ${niceDate(activity.followUpDate)}`, 2));
  upcoming.filter((activity) => activity.priority === "High").forEach((activity) => addAttention(activity, "upcoming", "Coming up", `${niceDate(activity.date)} · ${activity.owner}`, 3));
  attention.sort((a, b) => a.rank - b.rank || a.activity.date.localeCompare(b.activity.date) || PRIORITIES.indexOf(a.activity.priority) - PRIORITIES.indexOf(b.activity.priority));
  const visibleAttention = attention.slice(0, 5);
  const trendSeries = overviewTrendSeries(overviewTrendKind, overviewTrendRange);
  const trendTotal = trendSeries.reduce((sum, point) => sum + point.value, 0);
  const trendNoun = overviewTrendKind === "activities" ? "activities" : "publishing targets";
  document.querySelector("#viewRoot").innerHTML = `<section class="overview-curated">
    <article class="surface glance-panel"><header class="curated-heading"><div><span class="section-kicker">At a glance</span><h2>${weekDay(current)}, ${niceDate(current)}</h2><p>A concise view of what is active, upcoming and waiting on you.</p></div><button class="quiet-link" data-open-planner>Open planner ${icon("arrowRight")}</button></header><div class="glance-summary">
      <button data-open-planner><span>Current activity</span><strong>${remainingToday.length ? `${remainingToday.length} active today` : "Today is clear"}</strong><small>${todayActivities.length ? `${completedToday.length} of ${todayActivities.length} completed` : "Nothing scheduled for today"}</small></button>
      <button data-open-planner><span>Upcoming work</span><strong>${upcoming.length ? `${upcoming.length} in the next 7 days` : "No upcoming work"}</strong><small>${upcoming.length ? `Across ${upcomingVerticals} ${upcomingVerticals === 1 ? "vertical" : "verticals"}` : "Your near-term plan is open"}</small></button>
      <button ${approvals.length ? `data-activity="${approvals[0].id}"` : "data-open-planner"}><span>Pending approvals</span><strong>${approvals.length ? `${approvals.length} waiting for review` : "Nothing awaiting approval"}</strong><small>${approvals.length ? "Review-ready content needs a decision" : "Content workflow is up to date"}</small></button>
    </div></article>
    <div class="overview-curated-grid"><article class="surface trend-panel"><header class="curated-heading trend-heading"><div><span class="section-kicker">Activity & publishing trends</span><h2>${overviewTrendKind === "activities" ? "Growth Activities" : "Content Publishing"}</h2><p>${trendTotal} ${trendNoun} across the last ${overviewTrendRange} days.</p></div><div class="trend-controls"><div class="segmented-control" aria-label="Trend type"><button class="${overviewTrendKind === "activities" ? "active" : ""}" data-trend-kind="activities">Growth Activities</button><button class="${overviewTrendKind === "publishing" ? "active" : ""}" data-trend-kind="publishing">Content Publishing</button></div><div class="range-control" aria-label="Trend range"><button class="${overviewTrendRange === 7 ? "active" : ""}" data-trend-range="7">7 days</button><button class="${overviewTrendRange === 30 ? "active" : ""}" data-trend-range="30">30 days</button></div></div></header>${overviewTrendChart(trendSeries, overviewTrendKind)}</article>
      <article class="surface attention-panel"><header class="curated-heading"><div><span class="section-kicker">Needs your attention</span><h2>${visibleAttention.length ? `${visibleAttention.length} priorities` : "You’re all caught up"}</h2><p>${visibleAttention.length ? "The most important items to move forward next." : "No approvals, overdue work or urgent follow-ups."}</p></div></header><div class="attention-list">${visibleAttention.length ? visibleAttention.map(({ activity, type, label, detail }) => `<button data-activity="${activity.id}"><i class="attention-signal ${type}"></i><span class="attention-copy"><em>${escapeHtml(label)}</em><strong>${escapeHtml(activity.title)}</strong><small>${escapeHtml(detail)}</small></span>${icon("arrowRight")}</button>`).join("") : `<div class="attention-empty"><span>${icon("activities")}</span><strong>Nothing needs immediate action</strong><p>New approvals and urgent work will appear here.</p></div>`}</div></article></div>
  </section>`;
  document.querySelectorAll("[data-open-planner]").forEach((button) => button.addEventListener("click", () => { activeModule = "planner"; viewMode = "week"; render(); }));
  document.querySelectorAll("[data-trend-kind]").forEach((button) => button.addEventListener("click", () => { overviewTrendKind = button.dataset.trendKind; renderOverview(); }));
  document.querySelectorAll("[data-trend-range]").forEach((button) => button.addEventListener("click", () => { overviewTrendRange = Number(button.dataset.trendRange); renderOverview(); }));
  document.querySelectorAll("[data-activity]").forEach((button) => button.addEventListener("click", () => showActivityDetail(button.dataset.activity)));
}
function emptyBlock(icon, title, copy) { return `<div class="module-empty"><i>${icon}</i><strong>${title}</strong><span>${copy}</span></div>`; }

function studioStageLabel(activity) {
  if (activity.contentStatus === "Draft") return "Planned";
  if (activity.contentStatus === "In Production") return activity.generationStatus === "revising" ? "AI revising" : "AI creation";
  return activity.contentStatus;
}

function studioStageClass(activity) { return activity.contentStatus.toLowerCase().replaceAll(" ", "-"); }

function renderContentStudio() {
  const allContent = state.activities.filter((activity) => activity.kind === "content").sort((a, b) => a.date.localeCompare(b.date) || b.updatedAt.localeCompare(a.updatedAt));
  const query = studioSearch.trim().toLowerCase();
  const content = allContent.filter((activity) => {
    if (studioFilter !== "All" && activity.contentStatus !== studioFilter) return false;
    return !query || [activity.title, activity.topic, activity.contentFormat, activity.category, ...activity.publicationTargets.map((target) => target.channel)].join(" ").toLowerCase().includes(query);
  });
  const stages = ["All", "Ready for Review", "Approved", "Scheduled", "Published"];
  const countFor = (stage) => stage === "All" ? allContent.length : allContent.filter((activity) => activity.contentStatus === stage).length;
  document.querySelector("#viewRoot").innerHTML = `<section class="studio-intro"><div><span class="eyebrow">Generate → Review → Schedule → Publish</span><h2>Social posts, in one workflow</h2><p>Generate channel-specific drafts, approve each version, and move the post into your publishing calendar.</p></div><button class="button primary" id="studioPlanContent">✦ Generate posts</button></section>
    <section class="studio-controls"><div class="studio-tabs" role="tablist">${stages.map((stage) => `<button class="${studioFilter === stage ? "active" : ""}" data-studio-filter="${stage}"><span>${stage}</span><b>${countFor(stage)}</b></button>`).join("")}</div><label class="studio-search">${icon("studio")}<input id="studioSearch" type="search" placeholder="Search posts" value="${escapeHtml(studioSearch)}"/></label></section>
    <section class="surface studio-list"><header><span>Post</span><span>Scheduled for</span><span>Channels</span><span>Status</span><span></span></header><div>${content.length ? content.map((activity) => `<button class="studio-row" data-studio-item="${activity.id}"><span class="studio-content-name"><i>${escapeHtml((activity.topic || "P").charAt(0))}</i><span><strong>${escapeHtml(activity.topic || activity.title)}</strong><small>${activity.publicationTargets.map((target) => escapeHtml(target.channel)).join(" · ")}</small></span></span><span data-label="Scheduled for"><strong>${niceDate(activity.date, { year: "numeric" })}</strong><small>${activity.time ? escapeHtml(activity.time) : "Time not set"}</small></span><span data-label="Channels"><span class="studio-channels">${activity.publicationTargets.map((target) => `<i title="${escapeHtml(target.channel)}">${escapeHtml(target.channel.charAt(0))}</i>`).join("")}</span><small>${activity.publicationTargets.length} selected</small></span><span data-label="Status"><i class="studio-status ${studioStageClass(activity)}">${escapeHtml(studioStageLabel(activity))}</i></span><span class="studio-row-arrow">›</span></button>`).join("") : emptyBlock("◇", studioSearch || studioFilter !== "All" ? "No matching posts" : "No posts yet", studioSearch || studioFilter !== "All" ? "Try another search or status." : "Generate your first channel-ready social post.")}</div></section>`;
  document.querySelector("#studioPlanContent").addEventListener("click", () => showActivityForm());
  document.querySelectorAll("[data-studio-filter]").forEach((button) => button.addEventListener("click", () => { studioFilter = button.dataset.studioFilter; renderContentStudio(); saveUiPreferences(); }));
  document.querySelector("#studioSearch").addEventListener("input", (event) => { studioSearch = event.target.value; renderContentStudio(); document.querySelector("#studioSearch")?.focus(); saveUiPreferences(); });
  document.querySelectorAll("[data-studio-item]").forEach((button) => button.addEventListener("click", () => showContentStudioDetail(button.dataset.studioItem)));
}

function renderPlanner() {
  document.querySelector("#viewRoot").innerHTML = `<div id="plannerRoot"></div>`;
  viewMode = "month";
  renderMonthView();
}

function renderActivities() {
  const activities = filteredActivities().filter((activity) => !activitySearch || `${activity.title} ${activity.topic} ${activity.vertical} ${activity.owner}`.toLowerCase().includes(activitySearch.toLowerCase())).sort((a,b) => b.date.localeCompare(a.date));
  document.querySelector("#plannerRoot").innerHTML = `<section class="module-toolbar activity-toolbar"><label class="search-box">⌕<input id="activitySearch" placeholder="Search activities, owners or verticals" value="${escapeHtml(activitySearch)}"/></label><div class="filters"><label>Vertical<select id="verticalFilter">${optionList(state.verticals, verticalFilter, true)}</select></label><label>Status<select id="statusFilter">${optionList(STATUSES, statusFilter, true)}</select></label><label>Owner<select id="ownerFilter">${optionList(state.team, ownerFilter, true)}</select></label></div></section><section class="surface activity-manager"><header class="activity-table-head"><span>Activity</span><span>Type</span><span>Owner</span><span>Scheduled</span><span>Status</span><span>Progress</span></header><div class="activity-table-body">${activities.length ? activities.map((activity) => `<button class="activity-table-row" data-activity="${activity.id}"><span class="activity-name"><i class="priority-dot ${priorityClass(activity.priority)}"></i><span><strong>${escapeHtml(activity.title)}</strong><small>${escapeHtml(activity.topic || activity.platform || "No additional context")}</small></span></span><span data-label="Type"><i class="kind-pill ${activity.kind}">${activity.kind === "content" ? "Content" : escapeHtml(activity.vertical)}</i></span><span data-label="Owner"><i class="avatar-mini">${escapeHtml(initials(activity.owner))}</i>${escapeHtml(activity.owner)}</span><span data-label="Scheduled">${niceDate(activity.date, { year:"numeric" })}</span><span data-label="Status"><i class="status-pill ${statusClass(activity)}">${activity.kind === "content" ? escapeHtml(activity.contentStatus) : statusOf(activity)}</i></span><span data-label="Progress"><span class="table-progress"><i style="width:${progress(activity)}%"></i></span><b>${progress(activity)}%</b></span></button>`).join("") : emptyBlock("⌕", "No matching activities", "Adjust the search or filters.")}</div><footer class="table-footer"><span>${activities.length} activities</span><span>${activities.filter((item) => progress(item) === 100).length} completed</span></footer></section>`;
  document.querySelector("#activitySearch").addEventListener("input", (event) => { activitySearch = event.target.value; saveUiPreferences(); renderActivities(); });
  [["verticalFilter","verticalFilter"],["statusFilter","statusFilter"],["ownerFilter","ownerFilter"]].forEach(([id,key]) => document.querySelector(`#${id}`).addEventListener("change", (event) => { if (key === "verticalFilter") verticalFilter = event.target.value; if (key === "statusFilter") statusFilter = event.target.value; if (key === "ownerFilter") ownerFilter = event.target.value; saveUiPreferences(); renderActivities(); }));
  document.querySelectorAll("[data-activity]").forEach((button) => button.addEventListener("click", () => showActivityDetail(button.dataset.activity)));
}

function renderSettings() {
  const sections = [["profile","My Profile","◉"],["templates","Post Defaults","▦"],["notifications","Notifications","♢"],["integrations","Integrations","⌁"],["data","Data Management","↕"]];
  document.querySelector("#viewRoot").innerHTML = `<div class="settings-layout"><nav class="settings-nav" aria-label="Settings sections">${sections.map(([key,label,glyph]) => `<button class="${settingsSection === key ? "active" : ""}" data-settings-section="${key}"><i>${glyph}</i><span>${label}</span></button>`).join("")}</nav><section class="settings-content" id="settingsContent">${settingsSectionContent()}</section></div>`;
  document.querySelectorAll("[data-settings-section]").forEach((button) => button.addEventListener("click", () => { settingsSection = button.dataset.settingsSection; saveUiPreferences(); renderSettings(); }));
  bindSettingsEvents();
}

function settingsSectionContent() {
  const workingDays = [[1,"Mon"],[2,"Tue"],[3,"Wed"],[4,"Thu"],[5,"Fri"],[6,"Sat"],[0,"Sun"]];
  const heading = (title, copy) => `<header class="settings-page-head"><div><h2>${title}</h2><p>${copy}</p></div></header>`;
  if (settingsSection === "profile") return `${heading("My Profile", "Your identity across assignments, reviews and workspace activity.")}<section class="surface settings-panel"><form class="settings-form profile-settings-form" id="profileForm"><div class="profile-photo-field span-2"><span>${state.profile.avatar ? `<img src="${escapeHtml(state.profile.avatar)}" alt="Profile"/>` : escapeHtml(initials(state.profile.name))}</span><div><strong>Profile picture</strong><small>JPG or PNG, stored in this browser.</small><label class="button compact">Choose photo<input id="profileAvatar" type="file" accept="image/png,image/jpeg,image/webp"/></label>${state.profile.avatar ? '<button class="text-button" id="removeAvatar" type="button">Remove</button>' : ""}</div></div><label class="field">Name<input id="profileName" required value="${escapeHtml(state.profile.name)}"/></label><label class="field">Work email<input id="profileEmail" type="email" value="${escapeHtml(state.profile.email)}"/></label><label class="field span-2">Designation<input id="profileRole" value="${escapeHtml(state.profile.role)}"/></label><div class="form-actions span-2"><button class="button primary">Save profile</button></div></form></section>`;
  if (settingsSection === "team") return `${heading("Team Members", "Manage the people who can own activities and content.")}<section class="surface settings-panel"><div class="member-table"><header><span>Member</span><span>Designation</span><span>Date added</span><span>Status</span><span></span></header>${state.team.map((member) => { const detail = state.memberDetails?.[member] || {}; return `<div><span class="member-name"><i class="avatar-mini">${escapeHtml(initials(member))}</i><strong>${escapeHtml(member)}</strong></span><span>${escapeHtml(member === state.profile.name ? state.profile.role : detail.designation || "Team member")}</span><span>${niceDate((detail.dateAdded || new Date().toISOString()).slice(0,10), {year:"numeric"})}</span><span><i class="member-status">${escapeHtml(detail.status || "Active")}</i></span><span>${member !== state.profile.name ? `<button class="icon-danger" data-remove-team="${escapeHtml(member)}" aria-label="Remove ${escapeHtml(member)}">×</button>` : '<span class="you-tag">You</span>'}</span></div>`; }).join("")}</div><form class="inline-add member-add" id="teamForm"><input id="newTeamMember" required placeholder="Full name"/><input id="newTeamDesignation" placeholder="Designation"/><button class="button">Add member</button></form></section>`;
  if (settingsSection === "templates") return `${heading("Post Defaults", "Customize optional objectives and reusable post formats.")}<section class="surface settings-panel"><div class="template-settings-section"><div class="section-title"><h3>Post objectives</h3><span>Available inside Advanced options.</span></div><div class="objective-list">${state.contentObjectives.map((objective) => `<span>${escapeHtml(objective)}<button data-remove-objective="${escapeHtml(objective)}" aria-label="Remove ${escapeHtml(objective)}">×</button></span>`).join("")}</div><form class="inline-add" id="objectiveForm"><input id="newObjective" required placeholder="Add a post objective"/><button class="button">Add objective</button></form></div><div class="template-settings-section"><div class="section-title"><h3>Post formats</h3><span>Optional format defaults for generated drafts.</span></div><div class="template-grid">${Object.entries(state.contentTemplates).map(([format,items]) => `<div><span><strong>${escapeHtml(format)}</strong><small>${items.length} default production steps</small></span><button class="button compact" data-edit-content-template="${escapeHtml(format)}">Edit</button></div>`).join("")}</div></div></section>`;
  if (settingsSection === "preferences") return `${heading("Preferences", "Set the rules WAVE uses when planning and rescheduling work.")}<section class="surface settings-panel settings-stack"><div><h3>Working days</h3><p>Automatic rescheduling only uses enabled days.</p><div class="day-toggles">${workingDays.map(([value,label]) => `<label><input type="checkbox" data-working-day value="${value}" ${state.settings.workingDays.includes(value) ? "checked" : ""}/><span>${label}</span></label>`).join("")}</div></div><div><h3>Holidays</h3><div class="holiday-list">${state.settings.holidays.length ? state.settings.holidays.map((date) => `<span>${niceDate(date,{year:"numeric"})}<button data-remove-holiday="${date}">×</button></span>`).join("") : '<p class="empty-copy">No holidays added.</p>'}</div><form class="inline-add" id="holidayForm"><input id="holidayDate" type="date" required/><button class="button">Add holiday</button></form></div><div class="preference-grid"><label class="field">Default planner view<select id="defaultPlannerView"><option value="week" ${state.settings.defaultPlannerView !== "month" ? "selected" : ""}>Weekly Planner</option><option value="month" ${state.settings.defaultPlannerView === "month" ? "selected" : ""}>Monthly Calendar</option></select></label><label class="field">Timezone<select id="timezone"><option>Asia/Kolkata</option><option>UTC</option><option>Europe/London</option><option>America/New_York</option></select></label></div><label class="settings-toggle"><span><strong>Automatic rescheduling</strong><small>Carry unfinished flexible activities to the next working day.</small></span><input id="autoReschedule" type="checkbox" ${state.settings.autoReschedule !== false ? "checked" : ""}/><i></i></label></section>`;
  if (settingsSection === "notifications") return `${heading("Notifications", "Choose which social publishing updates should appear in WAVE.")}<section class="surface settings-panel settings-stack">${[["notificationReviews","Draft reviews","Generated channel drafts waiting for approval."],["notificationPublishing","Publishing updates","Approved, scheduled, or published post updates."]].map(([key,title,copy]) => `<label class="settings-toggle"><span><strong>${title}</strong><small>${copy}</small></span><input data-notification-setting="${key}" type="checkbox" ${state.settings[key] !== false ? "checked" : ""}/><i></i></label>`).join("")}</section>`;
  if (settingsSection === "integrations") return `${heading("Integrations", "Connect generation and publishing providers when they are ready.")}<div class="integration-grid">${[["LinkedIn","Publishing and status updates","in"],["Instagram","Publishing and media delivery","◎"],["Facebook","Publishing and page delivery","f"],["X","Publishing and status updates","X"],["AI generation","Channel-specific post drafts","✦"],["Cloud storage","Shared references and creative assets","☁"]].map(([name,copy,glyph]) => `<article class="surface integration-card"><i>${glyph}</i><div><h3>${name}</h3><p>${copy}</p></div><span>Planned</span></article>`).join("")}</div><p class="integration-note">No external publishing connection is active. WAVE records workflow status without claiming a post was sent.</p>`;
  return `${heading("Data Management", "Protect, restore, or replace your local social publishing workspace.")}<section class="surface settings-panel data-settings"><div class="data-facts"><span><strong>${state.activities.length}</strong> posts</span><span><strong>${state.activities.reduce((sum, post) => sum + post.publicationTargets.length, 0)}</strong> channel drafts</span><span><strong>${state.attachments?.length || state.activities.reduce((sum, post) => sum + post.attachments.length, 0)}</strong> references</span></div><div class="data-row"><div><h3>Backup & restore</h3><p>Download a portable workspace copy or restore a previous WAVE backup.</p></div><button class="button primary" id="openDataTools">Open backup tools</button></div><div class="data-row"><div><h3>Demo workspace</h3><p>Replace posts with a focused social publishing example. Profile settings are preserved.</p></div><button class="button" id="loadDemoData">Load demo data</button></div></section>`;
}

function bindSettingsEvents() {
  document.querySelector("#profileForm")?.addEventListener("submit", (event) => { event.preventDefault(); const previous = state.profile.name; state.profile = { ...state.profile, name: document.querySelector("#profileName").value.trim() || DEFAULT_OWNER, email: document.querySelector("#profileEmail").value.trim(), role: document.querySelector("#profileRole").value.trim() || "Social Media Manager" }; if (!state.team.includes(state.profile.name)) state.team.push(state.profile.name); if (previous !== state.profile.name) state.team = state.team.filter((name) => name !== previous || state.activities.some((activity) => activity.owner === previous)); save(); render(); });
  document.querySelector("#profileAvatar")?.addEventListener("change", async (event) => { const file = event.target.files[0]; if (!file || file.size > 1_500_000) return file && window.alert("Profile pictures must be smaller than 1.5 MB."); state.profile.avatar = (await readFile(file)).data; save(); render(); });
  document.querySelector("#removeAvatar")?.addEventListener("click", () => { state.profile.avatar = ""; save(); render(); });
  document.querySelector("#teamForm")?.addEventListener("submit", (event) => { event.preventDefault(); const value = document.querySelector("#newTeamMember").value.trim(); if (value && !state.team.includes(value)) { state.team.push(value); state.memberDetails[value] = { designation: document.querySelector("#newTeamDesignation").value.trim(), dateAdded: new Date().toISOString(), status: "Active" }; } save(); renderSettings(); });
  document.querySelectorAll("[data-remove-team]").forEach((button) => button.addEventListener("click", () => { const member = button.dataset.removeTeam; if (state.activities.some((activity) => activity.owner === member)) return window.alert("Reassign this person’s activities before removing them."); state.team = state.team.filter((item) => item !== member); save(); render(); }));
  document.querySelector("#verticalForm")?.addEventListener("submit", (event) => { event.preventDefault(); const value = document.querySelector("#newVertical").value.trim(); if (value && !state.verticals.includes(value)) { state.verticals.push(value); state.templates[value] = []; } save(); renderSettings(); });
  document.querySelectorAll("[data-remove-vertical]").forEach((button) => button.addEventListener("click", () => { const vertical = button.dataset.removeVertical; if (state.activities.some((activity) => activity.vertical === vertical)) return window.alert("Move this vertical’s activities before removing it."); state.verticals = state.verticals.filter((item) => item !== vertical); delete state.templates[vertical]; save(); render(); }));
  document.querySelectorAll("[data-edit-template]").forEach((button) => button.addEventListener("click", () => showTemplateEditor(button.dataset.editTemplate)));
  document.querySelectorAll("[data-edit-activity-template]").forEach((button) => button.addEventListener("click", () => showTemplateEditor(button.dataset.editActivityTemplate, "activity")));
  document.querySelectorAll("[data-edit-content-template]").forEach((button) => button.addEventListener("click", () => showTemplateEditor(button.dataset.editContentTemplate, "content")));
  document.querySelector("#objectiveForm")?.addEventListener("submit", (event) => { event.preventDefault(); const value = document.querySelector("#newObjective").value.trim(); if (value && !state.contentObjectives.includes(value)) state.contentObjectives.push(value); save(); renderSettings(); });
  document.querySelectorAll("[data-remove-objective]").forEach((button) => button.addEventListener("click", () => { const objective = button.dataset.removeObjective; if (state.contentObjectives.length === 1) return window.alert("Keep at least one content objective."); if (state.activities.some((activity) => activity.kind === "content" && activity.category === objective)) return window.alert("This objective is used by existing content and cannot be removed yet."); state.contentObjectives = state.contentObjectives.filter((item) => item !== objective); save(); renderSettings(); }));
  document.querySelectorAll("[data-template-tab]").forEach((button) => button.addEventListener("click", () => { settingsTemplateTab = button.dataset.templateTab; renderSettings(); }));
  document.querySelectorAll("[data-working-day]").forEach((input) => input.addEventListener("change", () => { const values = [...document.querySelectorAll("[data-working-day]:checked")].map((item) => Number(item.value)); if (!values.length) { input.checked = true; return window.alert("Keep at least one working day."); } state.settings.workingDays = values; save(); }));
  document.querySelector("#holidayForm")?.addEventListener("submit", (event) => { event.preventDefault(); const value = document.querySelector("#holidayDate").value; if (value && !state.settings.holidays.includes(value)) state.settings.holidays.push(value); state.settings.holidays.sort(); save(); renderSettings(); });
  document.querySelectorAll("[data-remove-holiday]").forEach((button) => button.addEventListener("click", () => { state.settings.holidays = state.settings.holidays.filter((date) => date !== button.dataset.removeHoliday); save(); render(); }));
  document.querySelector("#reminderEnabled")?.addEventListener("change", (event) => { state.settings.reminderEnabled = event.target.checked; save(); });
  document.querySelector("#reminderTime")?.addEventListener("change", (event) => { state.settings.reminderTime = event.target.value || "10:00"; save(); });
  document.querySelector("#defaultPlannerView")?.addEventListener("change", (event) => { state.settings.defaultPlannerView = event.target.value; viewMode = event.target.value; save(); saveUiPreferences(); });
  document.querySelector("#timezone")?.addEventListener("change", (event) => { state.settings.timezone = event.target.value; save(); });
  document.querySelector("#autoReschedule")?.addEventListener("change", (event) => { state.settings.autoReschedule = event.target.checked; save(); });
  document.querySelectorAll("[data-notification-setting]").forEach((input) => input.addEventListener("change", () => { state.settings[input.dataset.notificationSetting] = input.checked; save(); }));
  document.querySelector("#loadDemoData")?.addEventListener("click", () => {
    if (!window.confirm("Replace the current posts with the WAVE social demo? Download a backup first if you need the current data.")) return;
    loadDemoData(); selectedDate = today(); monthStart = firstOfMonth(); activeModule = "posts"; render();
  });
  document.querySelector("#openDataTools")?.addEventListener("click", showDataTools);
}

function showTemplateEditor(template, kind = "vertical") {
  const collection = kind === "content" ? state.contentTemplates : kind === "activity" ? state.activityTemplates : state.templates;
  const items = collection[template] || [];
  openModal(`<article class="modal"><header class="modal-head"><div><div class="eyebrow">${kind === "content" ? "Content" : "Activity"} template</div><h2>${escapeHtml(template)}</h2><p class="modal-description">Enter one default checklist step per line.</p></div><button class="close-button" data-close>×</button></header><form id="templateForm"><label class="field template-field">Checklist steps<textarea id="templateSteps" rows="10">${escapeHtml(items.join("\n"))}</textarea></label><div class="form-actions"><button class="button" type="button" data-close>Cancel</button><button class="button primary">Save template</button></div></form></article>`);
  overlay.querySelector("#templateForm").addEventListener("submit", (event) => { event.preventDefault(); collection[template] = overlay.querySelector("#templateSteps").value.split("\n").map((item) => item.trim()).filter(Boolean); save(); closeModal(); render(); });
}

function plannerActivities() { return state.activities.filter((activity) => activity.kind === "content"); }

function renderMonthView() {
  const root = document.querySelector("#plannerRoot");
  root.innerHTML = `<div class="workspace">
    <section class="panel calendar-panel"><div class="panel-inner"><div class="panel-header"><div><div class="section-kicker">Social publishing calendar</div><h2>${monthTitle(monthStart)}</h2><div class="small">${niceDate(monthStart)} – ${niceDate(lastOfMonth(monthStart), { year: "numeric" })}</div></div><div class="period-actions"><button class="button icon-button" id="previousPeriod">‹</button><button class="button today-button" id="currentPeriod">This month</button><button class="button icon-button" id="nextPeriod">›</button></div></div><div class="calendar-grid" id="calendar"></div><div class="legend"><span><i class="legend-mark progress"></i> Ready for review</span><span><i class="legend-mark scheduled"></i> Scheduled</span><span><i class="legend-mark completed"></i> Published</span></div></div></section>
    <section class="panel day-panel"><div class="panel-inner"><div class="panel-header day-header"><div><div class="eyebrow" id="selectedWeekday"></div><div class="date-heading" id="selectedDate"></div><div class="small" id="activityCount"></div></div><button class="button compact" id="addDay">✦ Generate</button></div><div class="activity-list" id="activityList"></div></div></section>
  </div>`;
  renderCalendarGrid();
  renderSelectedDay();
  document.querySelector("#previousPeriod").addEventListener("click", () => { monthStart = shiftMonth(monthStart, -1); selectedDate = monthStart; render(); });
  document.querySelector("#nextPeriod").addEventListener("click", () => { monthStart = shiftMonth(monthStart, 1); selectedDate = monthStart; render(); });
  document.querySelector("#currentPeriod").addEventListener("click", () => { monthStart = firstOfMonth(); selectedDate = today(); render(); });
  document.querySelector("#addDay").addEventListener("click", () => showActivityForm(null, selectedDate));
}

function renderCalendarGrid() {
  const activities = plannerActivities();
  const first = parseDate(monthStart);
  const offset = (first.getDay() + 6) % 7;
  let html = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => `<div class="weekday">${day}</div>`).join("");
  html += Array.from({ length: offset }, () => '<div class="calendar-spacer"></div>').join("");
  for (let index = 0; index < daysInMonth(monthStart); index += 1) {
    const date = shiftDate(monthStart, index);
    const dayItems = activities.filter((activity) => activity.date === date);
    const published = dayItems.filter((activity) => activity.contentStatus === "Published").length;
    const scheduled = dayItems.filter((activity) => activity.contentStatus === "Scheduled").length;
    html += `<button class="day ${selectedDate === date ? "selected" : ""} ${today() === date ? "today" : ""}" data-date="${date}"><span class="day-top"><span class="day-number">${parseDate(date).getDate()}</span></span>${dayItems.length ? `<span class="day-count"><b>${dayItems.length}</b> ${dayItems.length === 1 ? "post" : "posts"}</span><span class="mini-progress"><i style="width:${dayItems.length ? Math.round((published / dayItems.length) * 100) : 0}%"></i></span><span class="day-summary">${scheduled} scheduled · ${published} published</span>` : '<span class="day-empty">Open</span>'}</button>`;
  }
  const calendar = document.querySelector("#calendar");
  calendar.innerHTML = html;
  calendar.querySelectorAll("[data-date]").forEach((button) => button.addEventListener("click", () => { selectedDate = button.dataset.date; render(); }));
}

function activityCard(activity) {
  return `<button class="activity-card" data-activity="${activity.id}"><span class="activity-accent medium"></span><span class="activity-content"><span class="activity-top"><strong class="activity-title">${escapeHtml(activity.topic || activity.title)}</strong><span class="studio-status ${studioStageClass(activity)}">${escapeHtml(activity.contentStatus)}</span></span><span class="activity-meta"><span>${activity.publicationTargets.map((target) => escapeHtml(target.channel)).join(" · ")}</span>${activity.time ? `<span>· ${escapeHtml(activity.time)}</span>` : ""}</span><span class="progress-row"><span>${activity.publicationTargets.length} channel${activity.publicationTargets.length === 1 ? "" : "s"}</span><span class="card-arrow">›</span></span></span></button>`;
}

function renderSelectedDay() {
  const activities = plannerActivities().filter((activity) => activity.date === selectedDate).sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99"));
  document.querySelector("#selectedWeekday").textContent = selectedDate === today() ? "Today" : weekDay(selectedDate);
  document.querySelector("#selectedDate").textContent = niceDate(selectedDate, { year: "numeric" });
  document.querySelector("#activityCount").textContent = `${activities.length} ${activities.length === 1 ? "post" : "posts"}`;
  const list = document.querySelector("#activityList");
  list.innerHTML = activities.length ? activities.map(activityCard).join("") : `<div class="empty-state"><div class="empty-icon">✦</div><strong>No posts scheduled</strong><span>Generate a post for this day.</span><button class="text-button" id="emptyAdd">Generate posts</button></div>`;
  list.querySelectorAll("[data-activity]").forEach((button) => button.addEventListener("click", () => showContentStudioDetail(button.dataset.activity)));
  document.querySelector("#emptyAdd")?.addEventListener("click", () => showActivityForm(null, selectedDate));
}

function renderWeekView() {
  const end = endOfWeek(weekStart);
  const activities = plannerActivities();
  const dates = Array.from({ length: 7 }, (_, index) => shiftDate(weekStart, index));
  const businessRows = state.verticals.filter((vertical) => vertical !== "Marketing").map((vertical) => ({ label: vertical, type: "vertical", key: vertical }));
  const marketingRows = MARKETING_CHANNELS.map((channel) => ({ label: channel, type: "channel", key: channel }));
  const rows = [...(plannerFilter === "Business Development" ? [] : marketingRows), ...(plannerFilter === "Marketing" ? [] : businessRows)];
  const cellItems = (row, date) => activities.filter((activity) => {
    if (activity.date !== date) return false;
    if (row.type === "vertical") return activity.vertical === row.key;
    return activity.vertical === "Marketing" && (activity.publicationTargets.some((target) => target.channel === row.key) || (!activity.publicationTargets.length && activity.platform === row.key));
  });
  const grid = rows.map((row) => `<div class="planner-row-label"><i>${row.type === "channel" ? "M" : "BD"}</i><span><strong>${escapeHtml(row.label)}</strong><small>${row.type === "channel" ? "Publishing channel" : "Business development"}</small></span></div>${dates.map((date) => { const items = cellItems(row,date); return `<div class="planner-cell ${date === today() ? "today" : ""}"><div class="cell-items">${items.map((activity) => weeklyCard(activity,row)).join("")}</div><button class="cell-add" data-grid-add data-date="${date}" data-row="${escapeHtml(row.key)}" data-type="${row.type}">＋</button></div>`; }).join("")}`).join("");
  document.querySelector("#plannerRoot").innerHTML = `<section class="surface weekly-board"><header class="panel-header"><div><span class="section-kicker">Connected execution board</span><h2>Week of ${niceDate(weekStart)}</h2><div class="small">${niceDate(weekStart)} – ${niceDate(end,{year:"numeric"})} · ${activities.filter((activity) => activity.date >= weekStart && activity.date <= end).length} parent activities</div></div><div class="period-actions"><button class="button icon-button" id="previousWeek">‹</button><button class="button today-button" id="currentWeek">This week</button><button class="button icon-button" id="nextWeek">›</button></div></header><div class="planner-grid-wrap"><div class="planner-matrix"><div class="planner-corner">Channel / Vertical</div>${dates.map((date) => `<div class="planner-day ${date === today() ? "today" : ""}"><strong>${weekDay(date,true)}</strong><span>${niceDate(date)}</span></div>`).join("")}${grid}</div></div><footer class="weekly-summary"><span>Multiple channel cards can reference one parent activity</span><span>Titles and publishing status edit inline</span></footer></section>`;
  document.querySelector("#previousWeek").addEventListener("click", () => { weekStart = shiftDate(weekStart, -7); selectedDate = weekStart; render(); });
  document.querySelector("#nextWeek").addEventListener("click", () => { weekStart = shiftDate(weekStart, 7); selectedDate = weekStart; render(); });
  document.querySelector("#currentWeek").addEventListener("click", () => { weekStart = startOfWeek(); selectedDate = today(); render(); });
  document.querySelectorAll("[data-grid-add]").forEach((button) => button.addEventListener("click", () => showActivityForm(null, button.dataset.date, { row: button.dataset.row, type: button.dataset.type })));
  document.querySelectorAll("[data-weekly-open]").forEach((button) => button.addEventListener("click", () => showActivityDetail(button.dataset.weeklyOpen)));
  document.querySelectorAll("[data-inline-title]").forEach((input) => input.addEventListener("change", () => { const activity = state.activities.find((item) => item.id === input.dataset.inlineTitle); if (!activity || !input.value.trim()) return; activity.title = input.value.trim(); activity.updatedAt = new Date().toISOString(); save(); }));
  document.querySelectorAll("[data-publish-status]").forEach((select) => select.addEventListener("change", () => {
    const activity = state.activities.find((item) => item.id === select.dataset.publishStatus);
    const target = activity?.publicationTargets.find((item) => item.channel === select.dataset.channel);
    if (!target) return;
    const previous = target.status;
    const requiresApproval = ["Scheduled", "Published"].includes(select.value);
    const approved = ["Approved", "Scheduled", "Published"].includes(activity.contentStatus);
    if (requiresApproval && !approved) { select.value = previous; return window.alert("Approve this content before scheduling or recording publication."); }
    if (select.value === "Published" && !["Approved", "Scheduled", "Published"].includes(previous)) { select.value = previous; return window.alert("Approve or schedule this channel before marking it published."); }
    target.status = select.value;
    target.accountStatuses?.forEach((account) => { account.status = select.value; });
    activity.updatedAt = new Date().toISOString();
    save();
  }));
}

function weeklyCard(activity, row) {
  const target = row.type === "channel" ? activity.publicationTargets.find((item) => item.channel === row.key) : null;
  return `<article class="week-card ${priorityClass(activity.priority)}"><div><input data-inline-title="${activity.id}" value="${escapeHtml(activity.title)}" aria-label="Activity title"/><button data-weekly-open="${activity.id}">↗</button></div><small>${escapeHtml(activity.owner)} · ${progress(activity)}%${row.key === "Blogs" && activity.blogType ? ` · ${escapeHtml(activity.blogType)}` : ""}</small>${target ? `<select data-publish-status="${activity.id}" data-channel="${escapeHtml(row.key)}">${PUBLISHING_STATUSES.map((status) => `<option ${target.status === status ? "selected" : ""}>${status}</option>`).join("")}</select>` : `<span class="week-status ${statusClass(activity)}">${statusOf(activity)}</span>`}</article>`;
}

function openModal(content, drawer = false) {
  overlay.innerHTML = content;
  overlay.className = `overlay ${drawer ? "drawer-overlay" : ""}`;
  overlay.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", closeModal));
  overlay.addEventListener("click", closeOnBackdrop);
  document.addEventListener("keydown", closeOnEscape);
}
function closeOnBackdrop(event) { if (event.target === overlay) closeModal(); }
function closeOnEscape(event) { if (event.key === "Escape") closeModal(); }
function closeModal() { overlay.className = "overlay hidden"; overlay.innerHTML = ""; overlay.removeEventListener("click", closeOnBackdrop); document.removeEventListener("keydown", closeOnEscape); }

function resourceLinks(value) {
  const lines = String(value || "").split("\n").map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return '<p class="empty-copy">No resources added.</p>';
  return `<div class="resource-list">${lines.map((line) => /^https?:\/\//i.test(line) ? `<a href="${escapeHtml(line)}" target="_blank" rel="noopener">↗ ${escapeHtml(line.replace(/^https?:\/\//, ""))}</a>` : `<span>• ${escapeHtml(line)}</span>`).join("")}</div>`;
}

function attachmentList(attachments) {
  if (!attachments.length) return '<p class="empty-copy">No attachments added.</p>';
  return `<div class="attachment-list">${attachments.map((file) => `<a href="${escapeHtml(file.data)}" download="${escapeHtml(file.name)}"><span>↧</span><div><strong>${escapeHtml(file.name)}</strong><small>${file.size ? `${Math.ceil(file.size / 1024)} KB` : "Local attachment"}</small></div></a>`).join("")}</div>`;
}

function setContentStage(activity, nextStage, reviewNotes = "") {
  if (!activity || activity.kind !== "content") return;
  const previous = activity.contentStatus;
  if (["Scheduled", "Published"].includes(nextStage) && !["Approved", "Scheduled", "Published"].includes(previous)) return window.alert("Content must be explicitly approved before it can be scheduled or marked published.");
  activity.contentStatus = nextStage;
  if (nextStage === "Approved") activity.generationStatus = "ready";
  if (reviewNotes) { activity.reviewNotes = reviewNotes; activity.generationStatus = "revising"; }
  const channelStage = nextStage === "Ready for Review" ? "Ready for Review" : nextStage;
  activity.publicationTargets.forEach((target) => {
    if (target.status !== "Published") target.status = channelStage;
    target.accountStatuses?.forEach((account) => { if (account.status !== "Published") account.status = channelStage; });
  });
  activity.history.push({ type: "content-status", from: previous, to: nextStage, note: reviewNotes, at: new Date().toISOString() });
  activity.updatedAt = new Date().toISOString();
  save();
}

function contentOutputMarkup(activity) {
  const output = activity.contentOutput;
  if (!output) return `<section class="studio-output-empty"><span>${icon("studio")}</span><div><strong>AI content is not available yet</strong><p>WAVE has saved the brief and publishing plan. Creation will begin automatically after an AI provider is connected.</p></div></section>`;
  const assets = Array.isArray(output.assets) ? output.assets : [];
  const assetGallery = assets.length ? `<section class="generated-assets" aria-label="Generated visuals"><header><div><span>Generated visuals</span><strong>${assets.length} ${assets.length === 1 ? "asset" : "assets"}</strong></div><small>Open to view full size</small></header><div class="generated-asset-grid">${assets.map((asset) => `<a href="${escapeHtml(asset.url)}" target="_blank" rel="noopener" class="generated-asset"><img src="${escapeHtml(asset.url)}" alt="${escapeHtml(asset.alt)}" loading="lazy"/><span><span><strong>${escapeHtml(asset.role)}</strong><small>${[asset.channel, asset.aspectRatio].filter(Boolean).map(escapeHtml).join(" · ")}</small></span><i>↗</i></span></a>`).join("")}</div></section>` : "";
  return `${assetGallery}<section class="generated-content" aria-label="Generated content">${output.title ? `<div class="generated-block"><span>Title</span><h3>${escapeHtml(output.title)}</h3></div>` : ""}${output.body ? `<div class="generated-block"><span>Content</span><p>${escapeHtml(output.body).replace(/\n/g, "<br>")}</p></div>` : ""}${output.creativeBrief ? `<div class="generated-block"><span>Creative direction</span><p>${escapeHtml(output.creativeBrief).replace(/\n/g, "<br>")}</p></div>` : ""}${output.platformCopy.map((variant) => `<div class="generated-block platform-variant"><span>${escapeHtml(variant.channel)}${variant.account ? ` · ${escapeHtml(variant.account)}` : ""}</span><p>${escapeHtml(variant.text).replace(/\n/g, "<br>")}</p></div>`).join("")}</section>`;
}

function publishingTargetMarkup(activity) {
  return activity.publicationTargets.map((target) => {
    const destinations = target.channel === "Website" ? [{ name: target.destination || "Website", status: target.status }] : target.accounts.length ? target.accounts.map((account) => ({ name: account, status: target.accountStatuses?.find((item) => item.account === account)?.status || target.status })) : [{ name: "Account not selected", status: target.status }];
    return destinations.map((destination) => `<div class="publishing-target"><i>${escapeHtml(target.channel.charAt(0))}</i><span><strong>${escapeHtml(target.channel)}</strong><small>${escapeHtml(destination.name)}</small></span><b class="studio-status ${destination.status.toLowerCase().replaceAll(" ", "-")}">${escapeHtml(destination.status)}</b></div>`).join("");
  }).join("");
}

function showContentStudioDetail(id) {
  const activity = state.activities.find((item) => item.id === id && item.kind === "content");
  if (!activity) return;
  const variants = activity.publicationTargets.map((target) => ({ target, variant: activity.contentOutput?.platformCopy?.find((item) => item.channel === target.channel) || { channel: target.channel, text: "" } }));
  const allApproved = activity.publicationTargets.length > 0 && activity.publicationTargets.every((target) => ["Approved", "Scheduled", "Published"].includes(target.status));
  const draftCards = variants.map(({ target, variant }) => `<article class="channel-draft-card" data-draft-card="${escapeHtml(target.channel)}"><header><span><i>${escapeHtml(target.channel.charAt(0))}</i><strong>${escapeHtml(target.channel)}</strong></span><b class="studio-status ${target.status.toLowerCase().replaceAll(" ", "-")}">${escapeHtml(target.status)}</b></header><p data-draft-copy>${escapeHtml(variant.text).replace(/\n/g, "<br>")}</p><textarea class="hidden" data-draft-editor rows="8">${escapeHtml(variant.text)}</textarea><footer><button class="button compact" data-edit-draft="${escapeHtml(target.channel)}">Edit</button>${target.status === "Ready for Review" ? `<button class="button compact primary" data-approve-draft="${escapeHtml(target.channel)}">Approve</button>` : '<span class="draft-approved">✓ Approved</span>'}</footer></article>`).join("");
  openModal(`<aside class="activity-drawer content-studio-drawer" role="dialog" aria-modal="true"><header class="drawer-head"><div><div class="eyebrow">Social post</div><h2>${escapeHtml(activity.topic || activity.title)}</h2></div><button class="close-button" data-close>×</button></header><div class="drawer-badges"><span class="studio-status ${studioStageClass(activity)}">${escapeHtml(activity.contentStatus)}</span><span class="content-date">${niceDate(activity.date, { year: "numeric" })}${activity.time ? ` · ${escapeHtml(activity.time)}` : ""}</span></div>
    <section class="content-brief"><header><h3>Post details</h3><button class="text-button" id="editContentPlan">Edit & regenerate</button></header><div><span>Channels</span><strong>${activity.publicationTargets.map((target) => escapeHtml(target.channel)).join(" · ")}</strong></div><div><span>Schedule</span><strong>${niceDate(activity.date, { year: "numeric" })}${activity.time ? ` · ${escapeHtml(activity.time)}` : ""}</strong></div>${activity.additionalDetails ? `<p>${escapeHtml(activity.additionalDetails).replace(/\n/g, "<br>")}</p>` : ""}</section>
    <section class="studio-drawer-section"><header><h3>Channel drafts</h3><small>${activity.contentOutput?.generatedAt ? `Revision ${activity.contentOutput.revision}` : "Generate drafts to begin"}</small></header><div class="channel-draft-list">${draftCards || '<p class="empty-copy">No channel drafts available.</p>'}</div></section>
    ${(activity.resources || activity.attachments.length) ? `<section class="studio-drawer-section"><header><h3>References</h3></header>${resourceLinks(activity.resources)}${attachmentList(activity.attachments)}</section>` : ""}
    <div class="drawer-actions"><button class="button ghost-danger" id="deletePost">Delete</button><button class="button" id="editContentPlanBottom">Edit & regenerate</button>${allApproved && activity.contentStatus !== "Scheduled" && activity.contentStatus !== "Published" ? '<button class="button primary" id="schedulePost">Schedule</button>' : ""}${activity.contentStatus === "Scheduled" ? '<button class="button primary" id="publishPost">Mark published</button>' : ""}<button class="button" data-close>Done</button></div></aside>`, true);
  const edit = () => showActivityForm(id, activity.date);
  overlay.querySelector("#editContentPlan").addEventListener("click", edit);
  overlay.querySelector("#editContentPlanBottom").addEventListener("click", edit);
  overlay.querySelectorAll("[data-edit-draft]").forEach((button) => button.addEventListener("click", () => {
    const card = button.closest("[data-draft-card]"); const editor = card.querySelector("[data-draft-editor]"); const copy = card.querySelector("[data-draft-copy]");
    if (!editor.classList.contains("hidden")) {
      const variant = activity.contentOutput.platformCopy.find((item) => item.channel === button.dataset.editDraft); variant.text = editor.value.trim();
      const target = activity.publicationTargets.find((item) => item.channel === button.dataset.editDraft); target.status = "Ready for Review"; activity.contentStatus = "Ready for Review"; activity.updatedAt = new Date().toISOString(); save(); showContentStudioDetail(id); return;
    }
    editor.classList.remove("hidden"); copy.classList.add("hidden"); button.textContent = "Save changes"; editor.focus();
  }));
  overlay.querySelectorAll("[data-approve-draft]").forEach((button) => button.addEventListener("click", () => {
    const target = activity.publicationTargets.find((item) => item.channel === button.dataset.approveDraft); target.status = "Approved";
    if (activity.publicationTargets.every((item) => ["Approved", "Scheduled", "Published"].includes(item.status))) activity.contentStatus = "Approved";
    activity.updatedAt = new Date().toISOString(); save(); render(); showContentStudioDetail(id);
  }));
  overlay.querySelector("#schedulePost")?.addEventListener("click", () => { setContentStage(activity, "Scheduled"); render(); showContentStudioDetail(id); });
  overlay.querySelector("#publishPost")?.addEventListener("click", () => { setContentStage(activity, "Published"); render(); showContentStudioDetail(id); });
  overlay.querySelector("#deletePost").addEventListener("click", () => { if (!window.confirm("Delete this post?")) return; deleteActivity(id); closeModal(); render(); });
}

function showContentReview(id) {
  const activity = state.activities.find((item) => item.id === id && item.kind === "content");
  if (!activity) return;
  if (!activity.contentOutput) return showContentStudioDetail(id);
  openModal(`<article class="modal content-review-modal" role="dialog" aria-modal="true"><header class="modal-head"><div><div class="eyebrow">Content review</div><h2>${escapeHtml(activity.topic || activity.title)}</h2><p class="modal-description">Review the actual AI output before it can move to publishing.</p></div><button class="close-button" data-close>×</button></header><div class="review-meta"><span>${escapeHtml(activity.contentFormat || "Content")}</span><span>${activity.publicationTargets.map((target) => escapeHtml(target.channel)).join(" · ")}</span><span>${niceDate(activity.date, { year: "numeric" })}</span></div>${contentOutputMarkup(activity)}<label class="field review-feedback">Change request<textarea id="reviewFeedback" rows="3" placeholder="Describe exactly what the AI should revise">${escapeHtml(activity.reviewNotes || "")}</textarea></label><div class="form-actions"><button class="button" id="requestChanges">Request changes</button><button class="button primary" id="approveContent">Approve content</button></div></article>`);
  overlay.querySelector("#approveContent").addEventListener("click", () => { setContentStage(activity, "Approved"); closeModal(); render(); showContentStudioDetail(id); });
  overlay.querySelector("#requestChanges").addEventListener("click", () => { const feedback = overlay.querySelector("#reviewFeedback").value.trim(); if (!feedback) return window.alert("Add feedback before requesting changes."); setContentStage(activity, "In Production", feedback); closeModal(); render(); showContentStudioDetail(id); });
}

function showActivityExtras(id) {
  const activity = state.activities.find((item) => item.id === id);
  if (!activity) return;
  let draftAttachments = activity.attachments.map((file) => ({ ...file }));
  openModal(`<article class="modal" role="dialog" aria-modal="true"><header class="modal-head"><div><div class="eyebrow">After creation</div><h2>Working details</h2><p class="modal-description">Keep initial planning lightweight, then add context as the work progresses.</p></div><button class="close-button" data-close>×</button></header><form id="activityExtrasForm"><label class="field template-field">Notes<textarea id="extraNotes" rows="4">${escapeHtml(activity.notes)}</textarea></label><label class="field template-field">Outcome<textarea id="extraOutcome" rows="3">${escapeHtml(activity.outcome)}</textarea></label><label class="field template-field">Resource links<textarea id="extraResources" rows="3" placeholder="One link or reference per line">${escapeHtml(activity.resources)}</textarea></label><div class="preference-grid"><label class="field">Follow-up date<input id="extraFollowUp" type="date" value="${activity.followUpDate || ""}"/></label><label class="inline-check fixed-field"><input id="extraFixed" type="checkbox" ${activity.fixed ? "checked" : ""}/><span><strong>Fixed date</strong><small>Never move automatically</small></span></label></div><section class="form-section template-field"><div class="section-title"><h3>Attachments</h3><span>Stored locally · 1.5 MB each / 3 MB total</span></div><label class="file-input">＋ Add files<input id="extraAttachmentInput" type="file" multiple/></label><div id="extraAttachmentEditor"></div><p class="form-error hidden" id="extraAttachmentError"></p></section><div class="form-actions"><button class="button" type="button" data-close>Cancel</button><button class="button primary">Save details</button></div></form></article>`);
  const drawAttachments = () => { const editor = overlay.querySelector("#extraAttachmentEditor"); editor.innerHTML = draftAttachments.length ? `<div class="attachment-editor">${draftAttachments.map((file, index) => `<div><span>▣</span><strong>${escapeHtml(file.name)}</strong><small>${Math.ceil(file.size / 1024)} KB</small><button type="button" data-remove-extra-file="${index}">×</button></div>`).join("")}</div>` : '<p class="empty-copy">No attachments added.</p>'; editor.querySelectorAll("[data-remove-extra-file]").forEach((button) => button.addEventListener("click", () => { draftAttachments.splice(Number(button.dataset.removeExtraFile), 1); drawAttachments(); })); };
  drawAttachments();
  overlay.querySelector("#extraAttachmentInput").addEventListener("change", async (event) => { const error = overlay.querySelector("#extraAttachmentError"); error.classList.add("hidden"); for (const file of event.target.files) { if (file.size > 1_500_000 || draftAttachments.reduce((sum, item) => sum + item.size, 0) + file.size > 3_000_000) { error.textContent = `${file.name} exceeds the attachment limit.`; error.classList.remove("hidden"); continue; } draftAttachments.push(await readFile(file)); } event.target.value = ""; drawAttachments(); });
  overlay.querySelector("#activityExtrasForm").addEventListener("submit", (event) => { event.preventDefault(); activity.notes = overlay.querySelector("#extraNotes").value.trim(); activity.outcome = overlay.querySelector("#extraOutcome").value.trim(); activity.resources = overlay.querySelector("#extraResources").value.trim(); activity.followUpDate = overlay.querySelector("#extraFollowUp").value; activity.fixed = overlay.querySelector("#extraFixed").checked; activity.attachments = draftAttachments; activity.updatedAt = new Date().toISOString(); save(); closeModal(); render(); showActivityDetail(id); });
}

function showActivityDetail(id) {
  const activity = state.activities.find((item) => item.id === id);
  if (!activity) return;
  const value = progress(activity);
  const completed = activity.items.filter((item) => item.done).length;
  const schedule = getSchedule(activity);
  const carried = activity.history.filter((entry) => entry.type === "carried" || entry.from);
  const checklist = activity.items.length ? activity.items.map((item, index) => `<label class="check-row ${item.done ? "done" : ""}"><input type="checkbox" data-check="${index}" ${item.done ? "checked" : ""}/><span>${escapeHtml(item.label)}</span></label>`).join("") : `<label class="check-row"><input type="checkbox" id="manualComplete" ${activity.manualDone ? "checked" : ""}/><span>Mark activity complete</span></label>`;
  const nextContentAction = { Draft: ["Start production", "In Production"], "In Production": ["Submit for review", "Ready for Review"], Approved: ["Mark scheduled", "Scheduled"], Scheduled: ["Mark published", "Published"] }[activity.contentStatus];
  const workflow = activity.kind === "content" ? `<section class="content-workflow"><div class="workflow-track">${PUBLISHING_STATUSES.map((stage) => `<span class="${stage === activity.contentStatus ? "active" : ""} ${PUBLISHING_STATUSES.indexOf(stage) < PUBLISHING_STATUSES.indexOf(activity.contentStatus) ? "complete" : ""}">${escapeHtml(stage)}</span>`).join("")}</div><p>Approval is required before scheduling or publication. Status changes only record workflow progress; WAVE does not publish externally.</p><div class="workflow-actions">${activity.contentStatus === "Ready for Review" ? '<button class="button primary" id="reviewContent">Preview & review</button>' : nextContentAction ? `<button class="button primary" id="advanceContent" data-stage="${nextContentAction[1]}">${nextContentAction[0]}</button>` : ""}</div>${activity.reviewNotes ? `<div class="review-note"><strong>Latest review feedback</strong><p>${escapeHtml(activity.reviewNotes)}</p></div>` : ""}</section>` : "";
  openModal(`<aside class="activity-drawer" role="dialog" aria-modal="true"><header class="drawer-head"><div><div class="eyebrow">${activity.kind === "content" ? "Content" : escapeHtml(activity.vertical)}</div><h2>${escapeHtml(activity.title)}</h2></div><button class="close-button" data-close>×</button></header><div class="drawer-badges"><span class="priority-badge ${priorityClass(activity.priority)}">${escapeHtml(activity.priority)} priority</span><span class="status-pill ${statusClass(activity)}">${activity.kind === "content" ? escapeHtml(activity.contentStatus) : statusOf(activity)}</span>${schedule ? `<span class="recurrence-tag">↻ ${escapeHtml(schedule.frequency)}</span>` : ""}${isCarried(activity) ? '<span class="carried-tag">↗ Carried forward</span>' : ""}</div>${workflow}
    <div class="detail-grid"><div><span>${activity.kind === "content" ? "Publishing" : "Scheduled"}</span><strong>${niceDate(activity.date, { year: "numeric" })}${activity.time ? ` · ${escapeHtml(activity.time)}` : ""}</strong></div><div><span>Assigned</span><strong>${escapeHtml(activity.owner)}</strong></div><div><span>${activity.kind === "content" ? "Format" : "Context"}</span><strong>${escapeHtml(activity.kind === "content" ? activity.contentFormat || activity.activityType || "Not set" : activity.contactDetails || activity.location || activity.platform || "Not set")}</strong></div><div><span>${activity.kind === "content" ? "Lifecycle" : "Activity type"}</span><strong>${escapeHtml(activity.kind === "content" ? activity.contentStatus : activity.activityType || "Not set")}</strong></div><div><span>${activity.kind === "content" ? "Objective" : "Vertical"}</span><strong>${escapeHtml(activity.kind === "content" ? activity.category || "Not set" : activity.vertical)}</strong></div><div><span>Follow-up</span><strong>${activity.followUpDate ? niceDate(activity.followUpDate, { year: "numeric" }) : "Not set"}</strong></div></div>
    ${activity.kind !== "content" && (activity.meetingLink || activity.location) ? `<section class="context-card">${activity.meetingLink ? `<div><span>Meeting link</span><strong>${escapeHtml(activity.meetingLink)}</strong></div>` : ""}${activity.location ? `<div><span>Location</span><strong>${escapeHtml(activity.location)}</strong></div>` : ""}</section>` : ""}
    ${activity.topic || activity.additionalDetails ? `<section class="context-card">${activity.topic ? `<div><span>Topic</span><strong>${escapeHtml(activity.topic)}</strong></div>` : ""}${activity.additionalDetails ? `<p>${escapeHtml(activity.additionalDetails).replace(/\n/g, "<br>")}</p>` : ""}</section>` : ""}
    ${activity.publicationTargets.length ? `<section class="drawer-section"><div class="section-title"><h3>Publishing channels</h3><span>${activity.publicationTargets.length}</span></div><div class="publication-list">${activity.publicationTargets.map((target) => `<span><strong>${escapeHtml(target.channel)}</strong><i>${escapeHtml(target.status)}</i></span>`).join("")}</div></section>` : ""}
    <section class="progress-hero"><div><span>Overall progress</span><strong>${value}%</strong></div><div class="progress-track"><i class="progress-fill" style="width:${value}%"></i></div><small>${completed} of ${activity.items.length || 1} steps complete</small></section>
    <section class="drawer-section"><div class="section-title"><h3>Execution checklist</h3><span>${completed}/${activity.items.length}</span></div><div class="checklist">${checklist}</div></section>
    <section class="drawer-section"><div class="section-title"><h3>Notes</h3></div>${activity.notes ? `<p class="notes-copy">${escapeHtml(activity.notes).replace(/\n/g, "<br>")}</p>` : '<p class="empty-copy">No notes added.</p>'}</section>
    <section class="drawer-section"><div class="section-title"><h3>Attachments</h3><span>${activity.attachments.length}</span></div>${attachmentList(activity.attachments)}</section>
    <section class="drawer-section"><div class="section-title"><h3>Resources</h3></div>${resourceLinks(activity.resources)}</section>
    <section class="drawer-section"><div class="section-title"><h3>Outcome</h3></div>${activity.outcome ? `<p class="notes-copy">${escapeHtml(activity.outcome).replace(/\n/g, "<br>")}</p>` : '<p class="empty-copy">No outcome recorded yet.</p>'}</section>
    ${activity.followUpDate ? `<label class="followup-check ${activity.followUpDone ? "done" : ""}"><input type="checkbox" id="followUpDone" ${activity.followUpDone ? "checked" : ""}/><span><strong>Follow-up ${activity.followUpDone ? "completed" : "tracked"}</strong><small>${niceDate(activity.followUpDate, { year: "numeric" })}</small></span></label>` : ""}
    ${carried.length ? `<section class="drawer-section activity-history"><div class="section-title"><h3>Rescheduling history</h3></div>${carried.slice(-4).reverse().map((entry) => `<p>Moved from ${niceDate(entry.from)} to ${niceDate(entry.to)}</p>`).join("")}</section>` : ""}
    <div class="drawer-actions"><button class="button ghost-danger" id="deleteActivity">Delete</button>${schedule ? '<button class="button ghost-danger" id="deleteSeries">Delete series</button>' : ""}<button class="button" id="manageDetails">Manage details</button><button class="button" id="editActivity">Edit plan</button><button class="button primary" data-close>Done</button></div>
  </aside>`, true);
  overlay.querySelectorAll("[data-check]").forEach((checkbox) => checkbox.addEventListener("change", () => { activity.items[Number(checkbox.dataset.check)].done = checkbox.checked; activity.updatedAt = new Date().toISOString(); save(); render(); showActivityDetail(id); }));
  overlay.querySelector("#manualComplete")?.addEventListener("change", (event) => { activity.manualDone = event.target.checked; save(); render(); showActivityDetail(id); });
  overlay.querySelector("#followUpDone")?.addEventListener("change", (event) => { activity.followUpDone = event.target.checked; save(); render(); showActivityDetail(id); });
  overlay.querySelector("#reviewContent")?.addEventListener("click", () => showContentReview(id));
  overlay.querySelector("#advanceContent")?.addEventListener("click", (event) => { setContentStage(activity, event.currentTarget.dataset.stage); closeModal(); render(); showActivityDetail(id); });
  overlay.querySelector("#manageDetails").addEventListener("click", () => showActivityExtras(id));
  overlay.querySelector("#editActivity").addEventListener("click", () => showActivityForm(id));
  overlay.querySelector("#deleteActivity").addEventListener("click", () => { if (!window.confirm("Delete this occurrence?")) return; deleteActivity(id); closeModal(); render(); });
  overlay.querySelector("#deleteSeries")?.addEventListener("click", () => { if (!window.confirm("Delete this recurring schedule and all its occurrences?")) return; deleteActivity(id, "series"); closeModal(); render(); });
}

function fieldSelect(label, id, values, selected, newLabel) {
  return `<label class="field">${label}<select id="${id}">${values.map((value) => `<option value="${escapeHtml(value)}" ${selected === value ? "selected" : ""}>${escapeHtml(value)}</option>`).join("")}<option value="__new__">＋ ${newLabel}</option></select><input id="${id}New" class="hidden" placeholder="Enter ${label.toLowerCase()}"/></label>`;
}

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ id: uid(), name: file.name, type: file.type, size: file.size, data: reader.result });
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function downloadBackup() {
  const backup = createBackup();
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `webster-wave-backup-${today()}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function showDataTools() {
  openModal(`<article class="modal data-modal" role="dialog" aria-modal="true"><header class="modal-head"><div><div class="eyebrow">Data safety</div><h2>Backup & restore</h2><p class="modal-description">Keep a portable copy of your posts, channel drafts, schedule, and local references.</p></div><button class="close-button" data-close>×</button></header>
    <div class="data-summary"><div><strong>${state.activities.length}</strong><span>Posts</span></div><div><strong>${state.activities.reduce((sum, post) => sum + post.publicationTargets.length, 0)}</strong><span>Channel drafts</span></div><div><strong>${state.activities.reduce((sum, post) => sum + post.attachments.length, 0)}</strong><span>References</span></div></div>
    <section class="data-action"><div><strong>Download a complete backup</strong><p>Save a dated JSON file that can restore this browser or move the plan to another device.</p></div><button class="button primary" id="downloadBackup">Download backup</button></section>
    <section class="data-action restore-action"><div><strong>Restore from a backup</strong><p>Choose a WAVE JSON backup. The file is checked before your current plan is replaced.</p></div><label class="button file-button">Choose backup<input id="restoreInput" type="file" accept="application/json,.json"/></label></section>
    <div class="restore-preview hidden" id="restorePreview"></div><p class="form-error hidden" id="restoreError"></p>
  </article>`);
  overlay.querySelector("#downloadBackup").addEventListener("click", downloadBackup);
  overlay.querySelector("#restoreInput").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const error = overlay.querySelector("#restoreError");
    const preview = overlay.querySelector("#restorePreview");
    error.classList.add("hidden"); preview.classList.add("hidden");
    try {
      if (file.size > 25_000_000) throw new Error("This backup is larger than the 25 MB restore limit.");
      const backup = JSON.parse(await file.text());
      const source = backup?.format === "webster-wave-backup" ? backup.data : backup;
      if (!source || !Array.isArray(source.activities)) throw new Error("This file does not contain a valid WAVE plan.");
      preview.innerHTML = `<div><strong>${source.activities.length}</strong><span>posts found in ${escapeHtml(file.name)}</span></div><button class="button primary" id="confirmRestore">Replace current posts</button>`;
      preview.classList.remove("hidden");
      overlay.querySelector("#confirmRestore").addEventListener("click", () => {
        if (!window.confirm(`Replace the current WAVE posts with ${source.activities.length} posts from this backup? Download a backup first if you may need the current data.`)) return;
        try {
          restoreBackup(backup);
          ownerFilter = "All"; verticalFilter = "All"; statusFilter = "All"; plannerFilter = "All"; activitySearch = "";
          selectedDate = today(); monthStart = firstOfMonth(); weekStart = startOfWeek();
          closeModal(); render();
        } catch (restoreError) {
          error.textContent = restoreError.message || "The backup could not be restored.";
          error.classList.remove("hidden");
        }
      });
    } catch (fileError) {
      error.textContent = fileError instanceof SyntaxError ? "This is not a readable JSON backup." : (fileError.message || "The backup could not be read.");
      error.classList.remove("hidden");
    } finally { event.target.value = ""; }
  });
}

function legacyShowActivityForm(id = null, defaultDate = selectedDate, context = {}) {
  const activity = id ? state.activities.find((item) => item.id === id) : null;
  const schedule = getSchedule(activity);
  const editing = Boolean(activity);
  const formMode = activity?.kind || context.mode || (context.type === "channel" ? "content" : "activity");
  const isContent = formMode === "content";
  const initialVertical = isContent ? "Marketing" : activity?.vertical || (context.type === "vertical" ? context.row : state.verticals.find((item) => item !== "Marketing") || state.verticals[0]);
  const initialActivityType = activity?.activityType || Object.keys(state.activityTemplates)[0];
  const activityTypes = Array.from(new Set([...Object.keys(state.activityTemplates), ...(activity?.activityType ? [activity.activityType] : [])]));
  let draftTargets = activity ? activity.publicationTargets.map((target) => ({ ...target })) : (context.type === "channel" ? [{ channel: context.row, status: "Draft" }] : []);
  const websiteTarget = draftTargets.find((target) => target.channel === "Website");
  if (websiteTarget && !websiteTarget.destination && activity?.blogType) websiteTarget.destination = activity.blogType;
  const initialObjective = activity?.category || state.contentObjectives[0];
  const contentObjectiveOptions = Array.from(new Set([...state.contentObjectives, ...(activity?.category ? [activity.category] : [])]));
  let selectedFormat = activity?.contentFormat || CONTENT_FORMATS[0];
  let draftAttachments = activity?.attachments.map((file) => ({ ...file })) || [];
  const contentFormatOptions = Array.from(new Set([...CONTENT_FORMATS, ...(activity?.contentFormat ? [activity.contentFormat] : [])]));
  const initialTemplate = isContent ? state.contentTemplates[selectedFormat] : state.activityTemplates[initialActivityType];
  let draftItems = activity ? activity.items.map((item) => ({ ...item })) : (initialTemplate || []).map((label) => ({ id: uid(), label, done: false }));
  const recurrenceFrequency = schedule?.frequency || "none";
  const recurringWeekdays = schedule?.weekdays || [];
  const recurrenceFields = `<div class="recurrence-grid"><label class="field">Recurrence<select id="recurrenceFrequency"><option value="none" ${recurrenceFrequency === "none" ? "selected" : ""}>None</option><option value="weekly" ${recurrenceFrequency === "weekly" ? "selected" : ""}>Weekly</option><option value="monthly" ${recurrenceFrequency === "monthly" ? "selected" : ""}>Monthly</option><option value="weekdays" ${recurrenceFrequency === "weekdays" ? "selected" : ""}>Custom</option></select></label><label class="field">End date <span class="field-help">Optional</span><input id="recurrenceUntil" type="date" value="${schedule?.until || ""}"/></label>${schedule ? `<label class="field">Apply changes<select id="editScope"><option value="occurrence">This occurrence only</option><option value="series">This and future schedule</option></select></label>` : ""}</div><div class="weekday-picker ${recurrenceFrequency === "weekdays" ? "" : "hidden"}" id="weekdayPicker">${[[1,"Mon"],[2,"Tue"],[3,"Wed"],[4,"Thu"],[5,"Fri"],[6,"Sat"],[0,"Sun"]].map(([value,label]) => `<label><input type="checkbox" value="${value}" ${recurringWeekdays.includes(value) ? "checked" : ""}/><span>${label}</span></label>`).join("")}</div>`;

  const contentForm = `<div class="content-step-indicator" aria-label="Content planning progress"><span class="active" data-step-dot="1"><i>1</i>Content details</span><b></b><span data-step-dot="2"><i>2</i>Publishing settings</span></div>
    <section class="content-form-step active" data-content-step="1">
      <div class="content-step-heading"><span>Step 1 of 2</span><h3>Content Details</h3><p>Define what you are publishing and when it should go live.</p></div>
      <div class="content-step-grid">
        <label class="field span-2">Content topic<input id="activityTopic" required maxlength="120" placeholder="What is this content about?" value="${escapeHtml(activity?.topic || (activity?.title === "Untitled content" ? "" : activity?.title || ""))}"/></label>
        <label class="field">Content type<select id="contentFormat">${contentFormatOptions.map((format) => `<option ${selectedFormat === format ? "selected" : ""}>${format}</option>`).join("")}</select></label>
        <label class="field">Content objective<select id="activityCategory">${contentObjectiveOptions.map((objective) => `<option ${initialObjective === objective ? "selected" : ""}>${escapeHtml(objective)}</option>`).join("")}</select></label>
        <label class="field compact-date-field">Publishing date<input id="activityDate" type="date" required value="${activity?.date || defaultDate}"/></label>
        <label class="field">Publishing time <span class="field-help">Optional</span><input id="activityTime" type="time" value="${escapeHtml(activity?.time || "")}"/></label>
        <label class="field span-2">Instructions for AI <span class="field-help">Optional</span><textarea id="contentInstructions" rows="3" placeholder="Tone, audience, key points, CTA or anything AI should follow">${escapeHtml(activity?.additionalDetails || "")}</textarea></label>
        <label class="field span-2">Reference links <span class="field-help">Optional</span><textarea id="contentResources" rows="2" placeholder="Add one link per line">${escapeHtml(activity?.resources || "")}</textarea></label>
        <section class="content-reference-files span-2"><div><strong>Reference files</strong><small>Images, documents or examples · 1.5 MB each / 3 MB total</small></div><label class="file-input">＋ Add files<input id="contentAttachmentInput" type="file" multiple accept="image/*,.pdf,.doc,.docx,.txt"/></label><div id="contentAttachmentEditor"></div><p class="form-error hidden" id="contentAttachmentError"></p></section>
      </div>
    </section>
    <section class="content-form-step" data-content-step="2">
      <div class="content-step-heading"><span>Step 2 of 2</span><h3>Publishing Settings</h3><p>Choose destinations, accounts, and an optional publishing rhythm.</p></div>
      <section class="publishing-step-section" id="publishingSection"><div class="section-title"><h3>Publishing channels</h3><span>Select one or more destinations</span></div><div class="publishing-editor channel-picker" id="publishingEditor"></div><p class="form-error hidden" id="publishingError"></p></section>
      <section class="recurrence-step-section"><div class="section-title"><h3>Recurrence</h3><span>Optional</span></div>${recurrenceFields}</section>
    </section>`;

  const activityForm = `<label class="field span-2">Activity title<input id="activityTitle" required maxlength="120" placeholder="What needs to happen?" value="${escapeHtml(activity?.title || "")}"/></label>${fieldSelect("Business development vertical", "activityVertical", state.verticals, initialVertical, "Add new vertical…")}<label class="field">Activity type<select id="activityType">${activityTypes.map((type) => `<option ${initialActivityType === type ? "selected" : ""}>${escapeHtml(type)}</option>`).join("")}</select></label>${fieldSelect("Assigned person", "activityOwner", state.team, activity?.owner || DEFAULT_OWNER, "Add new person…")}
    <label class="field">Date<input id="activityDate" type="date" required value="${activity?.date || defaultDate}"/></label><label class="field">Time (optional)<input id="activityTime" type="time" value="${escapeHtml(activity?.time || "")}"/></label>
    <label class="field">Priority<select id="activityPriority">${PRIORITIES.map((priority) => `<option ${activity?.priority === priority || (!activity && priority === "Medium") ? "selected" : ""}>${priority}</option>`).join("")}</select></label>
    <label class="field span-2">Description<textarea id="additionalDetails" rows="3" placeholder="Purpose, context or expected outcome">${escapeHtml(activity?.additionalDetails || "")}</textarea></label><div class="relevant-fields span-2" id="relevantFields"><label class="field" data-context="contact">Contact details<input id="contactDetails" placeholder="Name, company, phone or email" value="${escapeHtml(activity?.contactDetails || activity?.platform || "")}"/></label><label class="field" data-context="meeting">Meeting link<input id="meetingLink" type="url" placeholder="https://…" value="${escapeHtml(activity?.meetingLink || "")}"/></label><label class="field" data-context="location">Location<input id="activityLocation" placeholder="Address or venue" value="${escapeHtml(activity?.location || "")}"/></label></div>
    <details class="additional-details more-options span-2" ${editing && (schedule || activity.items.length) ? "open" : ""}><summary><span><strong>More Options</strong><small>Recurrence and checklist</small></span><i>⌄</i></summary><div class="additional-details-grid"><section class="form-section span-2"><div class="section-title"><h3>Recurrence</h3><span>Fresh checklist for every occurrence</span></div>${recurrenceFields}</section><section class="form-section span-2 production-checklist"><div class="section-title checklist-heading"><div><h3>Activity checklist</h3><small>Automatically loaded from the selected activity type; edit any step.</small></div><span id="stepCount"></span></div><div id="checklistEditor"></div><button class="new-check" id="addChecklistItem" type="button">＋ Add checklist step</button></section></div></details>`;

  openModal(`<article class="modal form-modal wide-form contextual-form" role="dialog" aria-modal="true"><header class="modal-head"><div><div class="eyebrow">${editing ? "Edit plan" : "New plan"}</div><h2>${editing ? `Update ${isContent ? "content" : "activity"}` : isContent ? "Plan Content" : "Plan an Activity"}</h2></div><button class="close-button" data-close>×</button></header>
    <form class="form activity-form simplified-form ${isContent ? "content-two-step-form" : ""}" id="activityForm"><div class="form-scroll-region">${isContent ? contentForm : activityForm}</div>
      <div class="form-actions span-2 ${isContent ? "content-step-actions" : ""}">${isContent ? `<button class="button" id="cancelContent" type="button" data-close>Cancel</button><button class="button primary" id="continueContent" type="button">Continue <span aria-hidden="true">→</span></button><button class="button hidden" id="backContent" type="button"><span aria-hidden="true">←</span> Back</button><button class="button primary hidden" id="saveContent" type="submit">${editing ? "Save changes" : "Plan content"}</button>` : `<button class="button" type="button" data-close>Cancel</button><button class="button primary" type="submit">${editing ? "Save changes" : "Plan activity"}</button>`}</div>
    </form></article>`);

  const recurrenceSelect = overlay.querySelector("#recurrenceFrequency");
  const checklistEditor = overlay.querySelector("#checklistEditor");
  const publishingEditor = overlay.querySelector("#publishingEditor");

  function setupCustomSelect(select) {
    if (!select) return () => "";
    const input = overlay.querySelector(`#${select.id}New`);
    select.addEventListener("change", () => { const adding = select.value === "__new__"; input.classList.toggle("hidden", !adding); input.required = adding; if (adding) input.focus(); });
    return () => select.value === "__new__" ? input.value.trim() : select.value;
  }
  const getVertical = isContent ? () => "Marketing" : setupCustomSelect(overlay.querySelector("#activityVertical"));
  const getOwner = isContent ? () => activity?.owner || state.profile.name || DEFAULT_OWNER : setupCustomSelect(overlay.querySelector("#activityOwner"));

  function drawChecklist() {
    if (!checklistEditor) return;
    overlay.querySelector("#stepCount").textContent = `${draftItems.length} steps`;
    checklistEditor.innerHTML = draftItems.map((item, index) => `<div class="check-edit"><span>${index + 1}</span><input data-check-input="${index}" value="${escapeHtml(item.label)}"/><button data-remove-check="${index}" type="button">×</button></div>`).join("");
    checklistEditor.querySelectorAll("[data-check-input]").forEach((input) => input.addEventListener("input", () => { draftItems[Number(input.dataset.checkInput)].label = input.value; }));
    checklistEditor.querySelectorAll("[data-remove-check]").forEach((button) => button.addEventListener("click", () => { draftItems.splice(Number(button.dataset.removeCheck), 1); drawChecklist(); }));
  }
  function loadTemplate(formatOrType, force = false) {
    const template = isContent ? state.contentTemplates[formatOrType] : state.activityTemplates[formatOrType];
    if (!template || (!force && editing)) return;
    draftItems = template.map((label) => ({ id: uid(), label, done: false }));
    drawChecklist();
  }
  function drawPublishing() {
    if (!publishingEditor) return;
    publishingEditor.innerHTML = MARKETING_CHANNELS.map((channel) => {
      const target = draftTargets.find((item) => item.channel === channel);
      const accountOptions = PUBLISHING_ACCOUNTS[channel] || [];
      const settings = !target ? "" : channel === "Website"
        ? `<label class="website-destination">Website destination<select data-website-destination><option value="">Select a destination</option>${BLOG_TYPES.map((destination) => `<option value="${escapeHtml(destination)}" ${target.destination === destination || (!target.destination && activity?.blogType === destination) ? "selected" : ""}>${escapeHtml(destination)}</option>`).join("")}</select></label>`
        : `<div class="channel-accounts"><span>Connected accounts</span>${accountOptions.map((account) => `<label><input type="checkbox" data-publish-account="${escapeHtml(channel)}" value="${escapeHtml(account)}" ${(target.accounts || []).includes(account) ? "checked" : ""}/><i>${escapeHtml(account.charAt(0))}</i><strong>${escapeHtml(account)}</strong></label>`).join("")}</div>`;
      return `<div class="publish-channel-card ${target ? "selected" : ""}"><label class="publish-channel"><input type="checkbox" data-publish-channel="${escapeHtml(channel)}" ${target ? "checked" : ""}/><span>${escapeHtml(channel)}</span></label>${settings}</div>`;
    }).join("");
    publishingEditor.querySelectorAll("[data-publish-channel]").forEach((input) => input.addEventListener("change", () => {
      const channel = input.dataset.publishChannel;
      if (input.checked) draftTargets.push({ channel, status: "Draft", accounts: [], destination: "" });
      else draftTargets = draftTargets.filter((item) => item.channel !== channel);
      overlay.querySelector("#publishingError").classList.add("hidden");
      drawPublishing();
    }));
    publishingEditor.querySelectorAll("[data-publish-account]").forEach((input) => input.addEventListener("change", () => {
      const target = draftTargets.find((item) => item.channel === input.dataset.publishAccount);
      if (!target) return;
      target.accounts = input.checked ? Array.from(new Set([...(target.accounts || []), input.value])) : (target.accounts || []).filter((account) => account !== input.value);
      overlay.querySelector("#publishingError").classList.add("hidden");
    }));
    publishingEditor.querySelector("[data-website-destination]")?.addEventListener("change", (event) => {
      const target = draftTargets.find((item) => item.channel === "Website");
      if (target) target.destination = event.target.value;
      overlay.querySelector("#publishingError").classList.add("hidden");
    });
  }
  function drawContentAttachments() {
    const editor = overlay.querySelector("#contentAttachmentEditor");
    if (!editor) return;
    editor.innerHTML = draftAttachments.length ? `<div class="attachment-editor">${draftAttachments.map((file, index) => `<div><span>▣</span><strong>${escapeHtml(file.name)}</strong><small>${Math.ceil(file.size / 1024)} KB</small><button type="button" data-remove-content-file="${index}" aria-label="Remove ${escapeHtml(file.name)}">×</button></div>`).join("")}</div>` : '<p class="empty-copy">No reference files added.</p>';
    editor.querySelectorAll("[data-remove-content-file]").forEach((button) => button.addEventListener("click", () => { draftAttachments.splice(Number(button.dataset.removeContentFile), 1); drawContentAttachments(); }));
  }
  function updateRelevantFields() {
    if (isContent) return;
    const type = overlay.querySelector("#activityType").value;
    const showContact = ["Call", "Meeting", "Outreach", "Follow-up"].includes(type);
    const showMeeting = type === "Meeting";
    const showLocation = ["Meeting", "Visit", "Event"].includes(type);
    overlay.querySelector('[data-context="contact"]').classList.toggle("hidden", !showContact);
    overlay.querySelector('[data-context="meeting"]').classList.toggle("hidden", !showMeeting);
    overlay.querySelector('[data-context="location"]').classList.toggle("hidden", !showLocation);
    overlay.querySelector("#relevantFields").classList.toggle("hidden", !showContact && !showMeeting && !showLocation);
  }

  drawChecklist(); drawPublishing(); drawContentAttachments(); updateRelevantFields();
  overlay.querySelector("#contentAttachmentInput")?.addEventListener("change", async (event) => {
    const error = overlay.querySelector("#contentAttachmentError"); error.classList.add("hidden");
    for (const file of event.target.files) {
      if (file.size > 1_500_000 || draftAttachments.reduce((sum, item) => sum + item.size, 0) + file.size > 3_000_000) { error.textContent = `${file.name} exceeds the attachment limit.`; error.classList.remove("hidden"); continue; }
      draftAttachments.push(await readFile(file));
    }
    event.target.value = ""; drawContentAttachments();
  });
  overlay.querySelector("#addChecklistItem")?.addEventListener("click", () => { draftItems.push({ id: uid(), label: "", done: false }); drawChecklist(); checklistEditor.querySelector(`[data-check-input="${draftItems.length - 1}"]`)?.focus(); });
  recurrenceSelect.addEventListener("change", () => overlay.querySelector("#weekdayPicker").classList.toggle("hidden", recurrenceSelect.value !== "weekdays"));
  if (isContent) {
    const showContentStep = (step) => {
      overlay.querySelectorAll("[data-content-step]").forEach((section) => section.classList.toggle("active", Number(section.dataset.contentStep) === step));
      overlay.querySelectorAll("[data-step-dot]").forEach((dot) => { const value = Number(dot.dataset.stepDot); dot.classList.toggle("active", value === step); dot.classList.toggle("complete", value < step); });
      overlay.querySelector("#continueContent").classList.toggle("hidden", step !== 1);
      overlay.querySelector("#cancelContent").classList.toggle("hidden", step !== 1);
      overlay.querySelector("#backContent").classList.toggle("hidden", step !== 2);
      overlay.querySelector("#saveContent").classList.toggle("hidden", step !== 2);
      overlay.querySelector(".form-scroll-region").scrollTop = 0;
    };
    overlay.querySelector("#continueContent").addEventListener("click", () => {
      const invalid = [...overlay.querySelectorAll('[data-content-step="1"] [required]')].find((field) => !field.reportValidity());
      if (!invalid) showContentStep(2);
    });
    overlay.querySelector("#backContent").addEventListener("click", () => showContentStep(1));
    overlay.querySelector("#contentFormat").addEventListener("change", (event) => { selectedFormat = event.target.value; loadTemplate(selectedFormat, true); });
  } else overlay.querySelector("#activityType").addEventListener("change", (event) => { updateRelevantFields(); loadTemplate(event.target.value, true); });

  overlay.querySelector("#activityForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const vertical = getVertical(); const owner = getOwner();
    if (!vertical || !owner) return;
    if (isContent) {
      const error = overlay.querySelector("#publishingError");
      const missingAccount = draftTargets.find((target) => target.channel !== "Website" && !(target.accounts || []).length);
      const missingDestination = draftTargets.find((target) => target.channel === "Website" && !target.destination);
      if (!draftTargets.length || missingAccount || missingDestination) {
        error.textContent = !draftTargets.length ? "Select at least one publishing channel." : missingDestination ? "Select a Website destination." : `Select an account for ${missingAccount.channel}.`;
        error.classList.remove("hidden");
        return;
      }
    }
    const topic = isContent ? overlay.querySelector("#activityTopic").value.trim() : activity?.topic || "";
    const type = isContent ? selectedFormat : overlay.querySelector("#activityType").value;
    const payload = {
      title: isContent ? topic : overlay.querySelector("#activityTitle").value.trim(), vertical, owner, kind: formMode,
      date: overlay.querySelector("#activityDate").value, time: overlay.querySelector("#activityTime")?.value || "", priority: overlay.querySelector("#activityPriority")?.value || activity?.priority || "Medium",
      activityType: type, contentFormat: isContent ? selectedFormat : "", contentStatus: isContent ? activity?.contentStatus || "Draft" : "Draft",
      category: isContent ? overlay.querySelector("#activityCategory").value : activity?.category || "", topic,
      additionalDetails: isContent ? overlay.querySelector("#contentInstructions").value.trim() : overlay.querySelector("#additionalDetails").value.trim(),
      contactDetails: overlay.querySelector("#contactDetails")?.value.trim() || "", meetingLink: overlay.querySelector("#meetingLink")?.value.trim() || "", location: overlay.querySelector("#activityLocation")?.value.trim() || "",
      platform: isContent ? activity?.platform || "" : overlay.querySelector("#contactDetails")?.value.trim() || overlay.querySelector("#activityLocation")?.value.trim() || "",
      blogType: isContent ? draftTargets.find((target) => target.channel === "Website")?.destination || "" : activity?.blogType || "",
      resources: isContent ? overlay.querySelector("#contentResources").value.trim() : activity?.resources || "",
      attachments: isContent ? draftAttachments : activity?.attachments || [],
      generationStatus: isContent ? activity?.generationStatus || "not_connected" : activity?.generationStatus,
      contentOutput: isContent ? activity?.contentOutput || null : activity?.contentOutput,
      publicationTargets: isContent ? draftTargets.map((target) => ({ channel: target.channel, status: target.status || "Draft", accounts: target.accounts || [], accountStatuses: target.accountStatuses || [], destination: target.destination || "" })) : [],
      items: draftItems.filter((item) => item.label.trim()).map((item) => ({ ...item, label: item.label.trim() })),
    };
    const recurrence = { frequency: recurrenceSelect.value, until: overlay.querySelector("#recurrenceUntil").value, weekdays: [...overlay.querySelectorAll("#weekdayPicker input:checked")].map((input) => Number(input.value)) };
    const saved = editing ? updateActivity(id, payload, { recurrence, scope: overlay.querySelector("#editScope")?.value || "occurrence" }) : addActivity(payload, recurrence);
    selectedDate = saved.date; monthStart = firstOfMonth(saved.date); weekStart = startOfWeek(saved.date); if (isContent && !editing) { activeModule = "studio"; studioFilter = "All"; } closeModal(); render();
  });
}

function showActivityForm(id = null, defaultDate = selectedDate) {
  const activity = id ? state.activities.find((item) => item.id === id && item.kind === "content") : null;
  let draftAttachments = activity?.attachments.map((file) => ({ ...file })) || [];
  const selectedChannels = new Set((activity?.publicationTargets || []).map((target) => target.channel).filter((channel) => MARKETING_CHANNELS.includes(channel)));
  if (!selectedChannels.size) selectedChannels.add("LinkedIn");
  const formats = Array.from(new Set([...CONTENT_FORMATS, activity?.contentFormat].filter(Boolean)));
  const objectives = Array.from(new Set([...state.contentObjectives, activity?.category].filter(Boolean)));
  openModal(`<article class="modal form-modal post-generator-modal" role="dialog" aria-modal="true"><header class="modal-head"><div><div class="eyebrow">${activity ? "Regenerate post" : "New social post"}</div><h2>${activity ? "Update and regenerate drafts" : "What do you want to post about?"}</h2><p class="modal-description">Choose the channels. WAVE will create one editable draft for each.</p></div><button class="close-button" data-close>×</button></header>
    <form id="postGeneratorForm" class="post-generator-form"><label class="field post-topic-field">Topic<textarea id="postTopic" required maxlength="500" rows="5" placeholder="Describe the idea, announcement, insight, or story you want to share">${escapeHtml(activity?.topic || activity?.title || "")}</textarea></label>
      <fieldset class="channel-chip-field"><legend>Channels</legend><div class="channel-chips">${MARKETING_CHANNELS.map((channel) => `<label><input type="checkbox" value="${channel}" ${selectedChannels.has(channel) ? "checked" : ""}/><span>${escapeHtml(channel)}</span></label>`).join("")}</div><p class="form-error hidden" id="channelError">Select at least one channel.</p></fieldset>
      <details class="advanced-options" ${activity ? "open" : ""}><summary><span><strong>Advanced options</strong><small>Format, objective, timing, instructions, and references</small></span><i>⌄</i></summary><div class="advanced-options-grid">
        <label class="field">Post format<select id="postFormat">${formats.map((format) => `<option ${activity?.contentFormat === format ? "selected" : ""}>${escapeHtml(format)}</option>`).join("")}</select></label>
        <label class="field">Objective<select id="postObjective">${objectives.map((objective) => `<option ${activity?.category === objective ? "selected" : ""}>${escapeHtml(objective)}</option>`).join("")}</select></label>
        <label class="field">Schedule date<input id="postDate" type="date" value="${activity?.date || defaultDate}"/></label>
        <label class="field">Schedule time <span class="field-help">Optional</span><input id="postTime" type="time" value="${escapeHtml(activity?.time || "")}"/></label>
        <label class="field span-2">Generation instructions <span class="field-help">Optional</span><textarea id="postInstructions" rows="3" placeholder="Tone, audience, key points, CTA, or words to avoid">${escapeHtml(activity?.additionalDetails || "")}</textarea></label>
        <label class="field span-2">Reference links <span class="field-help">Optional</span><textarea id="postResources" rows="2" placeholder="Add one link per line">${escapeHtml(activity?.resources || "")}</textarea></label>
        <section class="content-reference-files span-2"><div><strong>Reference files</strong><small>Stored in this browser · 1.5 MB each / 3 MB total</small></div><label class="file-input">＋ Add files<input id="postAttachmentInput" type="file" multiple accept="image/*,.pdf,.doc,.docx,.txt"/></label><div id="postAttachmentEditor"></div><p class="form-error hidden" id="postAttachmentError"></p></section>
      </div></details>
      <div class="form-actions"><button class="button" type="button" data-close>Cancel</button><button class="button primary" type="submit">✦ ${activity ? "Regenerate drafts" : "Generate drafts"}</button></div>
    </form></article>`);

  const drawAttachments = () => {
    const editor = overlay.querySelector("#postAttachmentEditor");
    editor.innerHTML = draftAttachments.length ? `<div class="attachment-editor">${draftAttachments.map((file, index) => `<div><span>▣</span><strong>${escapeHtml(file.name)}</strong><small>${Math.ceil(file.size / 1024)} KB</small><button type="button" data-remove-post-file="${index}">×</button></div>`).join("")}</div>` : '<p class="empty-copy">No reference files added.</p>';
    editor.querySelectorAll("[data-remove-post-file]").forEach((button) => button.addEventListener("click", () => { draftAttachments.splice(Number(button.dataset.removePostFile), 1); drawAttachments(); }));
  };
  drawAttachments();
  overlay.querySelector("#postAttachmentInput").addEventListener("change", async (event) => {
    const error = overlay.querySelector("#postAttachmentError"); error.classList.add("hidden");
    for (const file of event.target.files) {
      if (file.size > 1_500_000 || draftAttachments.reduce((sum, item) => sum + item.size, 0) + file.size > 3_000_000) { error.textContent = `${file.name} exceeds the attachment limit.`; error.classList.remove("hidden"); continue; }
      draftAttachments.push(await readFile(file));
    }
    event.target.value = ""; drawAttachments();
  });
  overlay.querySelector("#postGeneratorForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const channels = [...overlay.querySelectorAll('.channel-chips input:checked')].map((input) => input.value);
    const error = overlay.querySelector("#channelError");
    if (!channels.length) { error.classList.remove("hidden"); return; }
    const topic = overlay.querySelector("#postTopic").value.trim();
    const previousTargets = new Map((activity?.publicationTargets || []).map((target) => [target.channel, target]));
    const format = overlay.querySelector("#postFormat").value;
    const payload = {
      title: topic, topic, kind: "content", vertical: "Marketing", owner: activity?.owner || state.profile.name || DEFAULT_OWNER,
      date: overlay.querySelector("#postDate").value || defaultDate, time: overlay.querySelector("#postTime").value,
      priority: activity?.priority || "Medium", activityType: format, contentFormat: format, category: overlay.querySelector("#postObjective").value,
      contentStatus: "Ready for Review", generationStatus: "generating", additionalDetails: overlay.querySelector("#postInstructions").value.trim(),
      resources: overlay.querySelector("#postResources").value.trim(), attachments: draftAttachments,
      publicationTargets: channels.map((channel) => ({ ...(previousTargets.get(channel) || {}), channel, status: "Ready for Review", accounts: [], accountStatuses: [] })),
      items: (state.contentTemplates[format] || []).map((label) => ({ id: uid(), label, done: true })),
    };
    const saved = activity ? updateActivity(activity.id, payload) : addActivity(payload);
    generatePostDrafts(saved.id);
    selectedDate = saved.date; monthStart = firstOfMonth(saved.date); activeModule = "posts"; studioFilter = "All";
    closeModal(); render(); showContentStudioDetail(saved.id);
  });
}

function showReminder(force = false) {
  const current = today(); const now = new Date();
  const [reminderHour, reminderMinute] = state.settings.reminderTime.split(":").map(Number);
  const beforeReminder = now.getHours() * 60 + now.getMinutes() < reminderHour * 60 + reminderMinute;
  if (!force && (!state.settings.reminderEnabled || beforeReminder || localStorage.getItem(`${DISMISS_KEY}${current}`) === "1")) return;
  const metrics = commandMetrics();
  if (!metrics.today.length && !metrics.followUps.length && !force) return;
  reminderShown = true;
  const focus = [...metrics.today].sort((a, b) => PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority));
  openModal(`<article class="modal briefing"><header class="modal-head"><div class="briefing-icon">☀</div><button class="close-button" data-dismiss-reminder>×</button></header><div class="eyebrow">${escapeHtml(state.settings.reminderTime)} daily briefing</div><h2>Here’s the WAVE.</h2><p class="modal-description">${metrics.today.length} open today · ${metrics.followUps.length} follow-ups due · ${metrics.completed.length} completed</p><div class="briefing-focus"><span>Priority focus</span>${focus.length ? focus.slice(0, 5).map((activity) => `<button data-open-briefing="${activity.id}"><i class="priority-dot ${priorityClass(activity.priority)}"></i><span><strong>${escapeHtml(activity.title)}</strong><small>${escapeHtml(activity.owner)} · ${progress(activity)}%</small></span></button>`).join("") : '<p class="empty-copy">Nothing pending today.</p>'}</div>${metrics.followUps.length ? `<div class="briefing-callout"><strong>${metrics.followUps.length} follow-up${metrics.followUps.length === 1 ? "" : "s"} need attention</strong><span>Keep active conversations moving.</span></div>` : ""}<div class="reminder-actions"><button class="button" data-dismiss-reminder>Dismiss</button><button class="button primary" id="showToday">Open today</button></div></article>`);
  const dismiss = () => { localStorage.setItem(`${DISMISS_KEY}${current}`, "1"); closeModal(); };
  overlay.querySelectorAll("[data-dismiss-reminder]").forEach((button) => button.addEventListener("click", dismiss));
  overlay.querySelectorAll("[data-open-briefing]").forEach((button) => button.addEventListener("click", () => showActivityDetail(button.dataset.openBriefing)));
  overlay.querySelector("#showToday").addEventListener("click", () => { dismiss(); selectedDate = current; monthStart = firstOfMonth(); weekStart = startOfWeek(); activeModule = "planner"; viewMode = "month"; render(); });
}

syncRecurrences();
save();
render();
