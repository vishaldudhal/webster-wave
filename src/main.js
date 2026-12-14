import "./social.css";
import { CONTENT_CATEGORIES, MARKETING_CHANNELS, POST_FORMATS, UI_KEY } from "./config.js";
import { approveAll, approveChannel, canSchedule, canScheduleChannel, createBackup, createPost, deleteAsset, deletePost, duplicatePost, findPost, publishPost, regenerateAsset, regenerateDraft, restoreBackup, save, scheduleChannel, schedulePost, state, updateAsset, updateDraft, updatePostSchedule } from "./store.js";

const app = document.querySelector("#app");
const overlay = document.querySelector("#overlay");
const icons = { LinkedIn: "in", Instagram: "◎", Facebook: "f", X: "𝕏", Blog: "W" };
const examples = ["Why your WooCommerce checkout loses sales", "Three ways consistent content builds customer trust", "What growing businesses should automate first"];
let route = "Overview";
let selectedPostId = "";
let calendarCursor = new Date();
let generator = null;
let activeReviewTab = "";
let postDirty = false;
let cropState = null;
const activeSlides = {};
let integrationVault = null;
let integrationBusy = "";
let currentUser = null;
const filters = { search: "", preset: "All dates", from: "", to: "", channel: "All channels", status: "All statuses", type: "All types", sort: "Updated newest" };
let toastTimer;
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const localDate = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const formatDate = (value, options = {}) => value ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", ...options }).format(new Date(`${value}T12:00:00`)) : "Not set";
const futureDefault = () => { const date = new Date(); date.setDate(date.getDate() + 1); return localDate(date); };
const isPast = (post) => Boolean(post.date && post.time && new Date(`${post.date}T${post.time}`) < new Date());
const statusClass = (status) => status.toLowerCase().replace(/\s+/g, "-");
const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Local time";
const postStatus = (post) => isPast(post) && post.contentStatus !== "Published" ? "Overdue" : post.contentStatus;
const integrationDefinitions = {
  openai: { label: "OpenAI (GPT)", copy: "Confirmed content-generation provider used by Generate.", auth: "API key", permissions: "Model access for the selected project and model.", fields: [["apiKey", "API key", "secret"], ["projectId", "Project ID (optional)", "config"], ["model", "Model", "config", "gpt-4.1-mini"]] },
  instagram: { label: "Instagram", auth: "Meta user access token", permissions: "instagram_basic, instagram_content_publish, pages_show_list, pages_read_engagement", fields: [["accessToken", "Access token", "secret"], ["accountId", "Business account ID", "config"]] },
  facebook: { label: "Facebook", auth: "Meta Page access token", permissions: "pages_manage_posts, pages_read_engagement, pages_show_list", fields: [["accessToken", "Page access token", "secret"], ["pageId", "Page ID", "config"]] },
  x: { label: "X (Twitter)", auth: "OAuth 2.0 user context", permissions: "tweet.read, tweet.write, users.read, offline.access", fields: [["accessToken", "User access token", "secret"], ["clientId", "Client ID", "config"], ["clientSecret", "Client secret", "secret"]] },
  linkedin: { label: "LinkedIn", auth: "OAuth 2.0 member token", permissions: "w_organization_social, r_organization_social and approved Community Management API access", fields: [["accessToken", "Access token", "secret"], ["organizationId", "Organization ID", "config"]] },
  blog: { label: "Blog", auth: "Bearer API key", permissions: "Create and update posts at the publishing endpoint.", fields: [["endpointUrl", "Publishing endpoint URL", "config"], ["apiKey", "API key", "secret"]] },
};
const customAuthFields = {
  none: [], bearer: [["token", "Bearer token", "secret"]], api_key: [["apiKey", "API key", "secret"]],
  basic: [["username", "Username", "config"], ["password", "Password", "secret"]],
  oauth2_client_credentials: [["clientId", "Client ID", "config"], ["clientSecret", "Client secret", "secret"]],
};
async function apiRequest(url, options = {}) {
  const { redirectOnAuth = true, ...fetchOptions } = options;
  const response = await fetch(url, { credentials: "same-origin", ...fetchOptions, headers: { "Content-Type": "application/json", ...(fetchOptions.headers || {}) } });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) { if (response.status === 401 && redirectOnAuth && url !== "/api/session") { currentUser = null; integrationVault = null; renderLogin("Your session expired. Sign in again."); } const error = new Error(payload.error || "The server request failed."); error.payload = payload; error.status = response.status; throw error; }
  return payload;
}

function channelBadge(channel) { return `<span class="channel-icon ${channel.toLowerCase()}">${icons[channel]}</span><span>${channel}</span>`; }
function avatar(size = "") { return state.profile.photo ? `<img class="avatar ${size}" src="${esc(state.profile.photo)}" alt="${esc(state.profile.name)}">` : `<span class="avatar ${size}" aria-hidden="true">${esc((state.profile.name || "V")[0].toUpperCase())}</span>`; }
function pill(status) { return `<span class="status-pill ${statusClass(status)}">${esc(status)}</span>`; }
function toast(message, tone = "success") {
  clearTimeout(toastTimer);
  let node = document.querySelector(".toast");
  if (!node) { node = document.createElement("div"); node.className = "toast"; document.body.append(node); }
  node.className = `toast ${tone}`; node.textContent = message; node.hidden = false;
  toastTimer = setTimeout(() => { node.hidden = true; }, 3500);
}
function routeIcon(name) {
  const paths = {
    Overview: '<path d="M4 13h6V4H4v9Zm10 7h6v-9h-6v9ZM4 20h6v-3H4v3Zm10-13h6V4h-6v3Z"/>',
    Posts: '<path d="M5 4h14v16H5z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    Calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    Settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H3v-4h.1a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3V3h4v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z"/>',
  };
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name]}</svg>`;
}
function renderLogin(message = "") {
  app.innerHTML = `<section class="login-shell"><div class="login-card"><img src="/brand/wave-momentum-mark.svg" alt=""><p class="eyebrow">Webster Solutions</p><h1>Sign in to WAVE</h1><p>Use the administrator account to continue to the content workspace.</p><form id="loginForm"><label class="field"><span>Email address</span><input id="loginEmail" name="email" type="email" autocomplete="username" inputmode="email" required autofocus></label><label class="field"><span>Password</span><span class="password-input"><input id="loginPassword" name="password" type="password" autocomplete="current-password" required><button type="button" id="togglePassword" aria-label="Show password">Show</button></span></label><p class="login-error ${message ? "" : "hidden"}" id="loginError" role="alert">${esc(message)}</p><button class="button primary" type="submit">Sign in</button></form><small class="login-security">Administrator access only. WAVE never stores your password.</small></div></section>`;
  document.querySelector("#togglePassword").addEventListener("click", (event) => { const input = document.querySelector("#loginPassword"); const show = input.type === "password"; input.type = show ? "text" : "password"; event.currentTarget.textContent = show ? "Hide" : "Show"; event.currentTarget.setAttribute("aria-label", show ? "Hide password" : "Show password"); });
  document.querySelector("#loginForm").addEventListener("submit", async (event) => {
    event.preventDefault(); const form = event.currentTarget; const button = form.querySelector('[type="submit"]'); const error = form.querySelector("#loginError"); button.disabled = true; button.textContent = "Signing in…"; error.classList.add("hidden");
    try { const session = await apiRequest("/api/session", { method: "POST", redirectOnAuth: false, body: JSON.stringify({ email: form.elements.email.value.trim(), password: form.elements.password.value }) }); currentUser = session.user; state.profile.email = currentUser.email; save(); renderShell(); }
    catch (reason) { error.textContent = reason.message; error.classList.remove("hidden"); button.disabled = false; button.textContent = "Sign in"; form.elements.password.value = ""; form.elements.password.focus(); }
  });
}
function renderShell() {
  const collapsed = localStorage.getItem(UI_KEY) === "collapsed";
  app.innerHTML = `<div class="app-shell ${collapsed ? "sidebar-collapsed" : ""}">
    <aside class="sidebar" id="sidebar"><div class="brand"><img src="/brand/wave-momentum-mark-light.svg" alt=""><strong>wave</strong><button class="mobile-nav-close" id="mobileNavClose" aria-label="Close navigation">×</button></div>
      <nav class="side-nav" aria-label="Main navigation">${["Overview", "Posts", "Calendar", "Settings"].map((name) => `<button data-route="${name}" aria-label="${name}" title="${name}" class="${route === name || (route === "Post" && name === "Posts") ? "active" : ""}">${routeIcon(name)}<span>${name}</span></button>`).join("")}</nav>
      <div class="sidebar-footer"><button class="sidebar-toggle" id="sidebarToggle" aria-label="${collapsed ? "Expand" : "Collapse"} sidebar" title="${collapsed ? "Expand" : "Collapse"} sidebar">${collapsed ? "›" : "‹"}</button>
      <button class="profile-mini" data-route="Settings" aria-label="Open profile settings">${avatar()}<div><strong>${esc(state.profile.name)}</strong><small>${esc(state.profile.role)}</small></div></button><button class="sidebar-signout" id="signOut" aria-label="Sign out" title="Sign out"><span>↪</span><strong>Sign out</strong></button></div>
    </aside>
    <div class="workspace"><header class="topbar"><button class="icon-button menu-button" id="menuButton" aria-label="Open navigation">☰</button><div class="route-title"><small>Social publishing</small><strong>${route === "Post" ? "Edit post" : route}</strong></div><button class="button primary compact" data-open-generator aria-label="Generate posts">+ <span>Generate posts</span></button><button class="header-profile" data-route="Settings" aria-label="Open profile settings">${avatar("small")}<span class="profile-copy"><strong>${esc(state.profile.name)}</strong><small>${esc(state.profile.role)}</small></span></button></header><main class="page ${route === "Post" ? "editor-page" : ""}" id="page"></main></div>
  </div>`;
  document.querySelectorAll("[data-route]").forEach((button) => button.addEventListener("click", () => navigate(button.dataset.route)));
  document.querySelectorAll("[data-open-generator]").forEach((button) => button.addEventListener("click", openGenerator));
  document.querySelector("#menuButton").addEventListener("click", () => document.querySelector("#sidebar").classList.toggle("mobile-open"));
  document.querySelector("#mobileNavClose").addEventListener("click", closeMobileNav);
  document.querySelector("#sidebarToggle").addEventListener("click", () => { localStorage.setItem(UI_KEY, collapsed ? "expanded" : "collapsed"); renderShell(); });
  document.querySelector("#signOut").addEventListener("click", async () => { const button = document.querySelector("#signOut"); button.disabled = true; await apiRequest("/api/session", { method: "DELETE", redirectOnAuth: false, body: "{}" }).catch(() => {}); currentUser = null; integrationVault = null; renderLogin(); });
  renderRoute();
}
function navigate(nextRoute) { if (postDirty && !confirm("You have unsaved edits. Leave without saving?")) return; postDirty = false; route = nextRoute; closeMobileNav(); renderShell(); }
function closeMobileNav() { document.querySelector("#sidebar")?.classList.remove("mobile-open"); }
function renderRoute() {
  if (route === "Overview") renderOverview();
  if (route === "Posts") renderPosts();
  if (route === "Calendar") renderCalendar();
  if (route === "Settings") renderSettings();
  if (route === "Post") renderPostEditor();
}
function weekRange() {
  const now = new Date(); const start = new Date(now); start.setDate(now.getDate() - ((now.getDay() + 6) % 7)); start.setHours(0, 0, 0, 0);
  const end = new Date(start); end.setDate(start.getDate() + 7); return [start, end];
}
function attentionFor(post) {
  const items = [];
  if (post.channelDrafts.some((draft) => draft.assets.some((asset) => asset.status !== "ready" || !asset.url))) items.push("Missing assets");
  if (post.channelDrafts.some((draft) => draft.status === "Ready for Review")) items.push("Unapproved channels");
  if (isPast(post) && post.contentStatus !== "Published") items.push("Past publishing date");
  return items;
}
function renderOverview() {
  const posts = state.activities; const [weekStart, weekEnd] = weekRange(); const month = new Date().getMonth(); const year = new Date().getFullYear();
  const counts = [
    ["Waiting for review", posts.filter((post) => post.contentStatus === "Ready for Review").length, "Ready for Review"],
    ["Approved", posts.filter((post) => post.contentStatus === "Approved").length, "Approved"],
    ["Scheduled this week", posts.filter((post) => post.contentStatus === "Scheduled" && new Date(`${post.date}T${post.time || "00:00"}`) >= weekStart && new Date(`${post.date}T${post.time || "00:00"}`) < weekEnd).length, "Scheduled"],
    ["Published this month", posts.filter((post) => post.contentStatus === "Published" && new Date(`${post.date}T12:00:00`).getMonth() === month && new Date(`${post.date}T12:00:00`).getFullYear() === year).length, "Published"],
  ];
  const scheduled = posts.filter((post) => post.contentStatus === "Scheduled" && !isPast(post)).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)).slice(0, 5);
  const attention = posts.flatMap((post) => attentionFor(post).map((reason) => ({ post, reason }))).slice(0, 8);
  const byChannel = MARKETING_CHANNELS.map((channel) => [channel, posts.filter((post) => post.channels.includes(channel)).length]);
  const maxChannel = Math.max(1, ...byChannel.map(([, count]) => count));
  document.querySelector("#page").innerHTML = `<div class="page-heading"><div><p class="eyebrow">Publishing overview</p><h1>Good ${new Date().getHours() < 12 ? "morning" : "afternoon"}, ${esc(state.profile.name.split(" ")[0])}</h1><p>See what is ready, what is scheduled and what needs attention.</p></div></div>
    <section class="metric-grid">${counts.map(([label, count, status]) => `<button class="metric-card" data-metric-status="${status}"><span>${label}</span><strong>${count}</strong></button>`).join("")}</section>
    <div class="overview-grid"><section class="card"><div class="card-heading"><div><h2>Upcoming posts</h2></div><button class="text-button" data-route-link="Calendar">View calendar</button></div>
      ${scheduled.length ? `<div class="list">${scheduled.map((post) => postRow(post)).join("")}</div>` : emptyState("Nothing scheduled yet", "Approved posts will appear here once they are scheduled.")}</section>
      <section class="card"><div class="card-heading"><div><p class="eyebrow">Action queue</p><h2>Needs attention</h2></div></div>
      ${attention.length ? `<div class="attention-list">${attention.map(({ post, reason }) => `<button data-open-post="${post.id}"><span class="warning-dot">!</span><span><strong>${esc(post.title)}</strong><small>${reason}</small></span><b>›</b></button>`).join("")}</div>` : `<div class="success-state"><span>✓</span><div><strong>Everything is on track</strong><p>No missing assets, approvals or past dates.</p></div></div>`}</section>
    </div>
    <section class="card"><div class="card-heading"><div><p class="eyebrow">Channel mix</p><h2>Posts per channel</h2></div></div><div class="channel-bars">${byChannel.map(([channel, count]) => `<div><span class="bar-label">${channelBadge(channel)}<b>${count}</b></span><span class="bar-track"><i style="width:${(count / maxChannel) * 100}%"></i></span></div>`).join("")}</div></section>`;
  bindCommon();
}
function postRow(post) {
  const progress = post.channelDrafts.filter((draft) => ["Approved", "Scheduled", "Published"].includes(draft.status)).length;
  return `<article class="post-row"><button class="post-row-open" data-open-post="${post.id}"><span class="date-tile"><b>${post.date ? new Date(`${post.date}T12:00:00`).getDate() : "–"}</b><small>${post.date ? new Intl.DateTimeFormat("en", { month: "short" }).format(new Date(`${post.date}T12:00:00`)) : "Date"}</small></span><span class="post-row-main"><strong>${esc(post.title)}</strong><span class="post-row-details"><small>${esc(postType(post))}</small><span class="row-channels">${post.channels.map((channel) => `<i title="${channel}">${icons[channel]}</i>`).join("")}</span><small>${progress}/${post.channels.length} channels approved</small></span></span><span class="post-row-meta"><small>${esc(post.time || "No time")}</small>${pill(postStatus(post))}</span></button><details class="quick-menu"><summary aria-label="Post actions">•••</summary><div><button data-quick="edit" data-id="${post.id}">Edit</button><button data-quick="duplicate" data-id="${post.id}">Duplicate</button><button data-quick="reschedule" data-id="${post.id}">Reschedule</button><button class="danger" data-quick="delete" data-id="${post.id}">Delete</button></div></details></article>`;
}
function emptyState(title, copy, action = "") {
  return `<div class="empty-state"><span>✦</span><h3>${title}</h3><p>${copy}</p>${action ? `<button class="button secondary" data-open-generator>${action}</button>` : ""}</div>`;
}
function dateBounds() {
  const now = new Date();
  if (filters.preset === "Today") return [localDate(now), localDate(now)];
  if (filters.preset === "This week") { const start = new Date(now); start.setDate(now.getDate() - ((now.getDay() + 6) % 7)); const end = new Date(start); end.setDate(start.getDate() + 6); return [localDate(start), localDate(end)]; }
  if (filters.preset === "This month") return [`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`, localDate(new Date(now.getFullYear(), now.getMonth() + 1, 0))];
  if (filters.preset === "Custom") return [filters.from, filters.to];
  return ["", ""];
}
function postType(post) { return post.channels.includes("Blog") ? (post.channels.length > 1 ? "Mixed" : "Blog") : "Social"; }
function filteredPosts(includeSearch = true) {
  const [from, to] = dateBounds(); const query = filters.search.toLowerCase();
  const posts = state.activities.filter((post) => (!includeSearch || !query || post.title.toLowerCase().includes(query)) && (!from || post.date >= from) && (!to || post.date <= to) && (filters.channel === "All channels" || post.channels.includes(filters.channel)) && (filters.status === "All statuses" || post.contentStatus === filters.status) && (filters.type === "All types" || postType(post) === filters.type));
  const sorts = { "Updated newest": (a, b) => b.updatedAt.localeCompare(a.updatedAt), "Updated oldest": (a, b) => a.updatedAt.localeCompare(b.updatedAt), "Publish date ↑": (a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`), "Publish date ↓": (a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`), "Title A–Z": (a, b) => a.title.localeCompare(b.title) };
  return posts.sort(sorts[filters.sort]);
}
const selectOptions = (items, selected) => items.map((item) => `<option ${item === selected ? "selected" : ""}>${esc(item)}</option>`).join("");
function filterPanel(includeSearch = false, includeSort = true) {
  return `<section class="filter-panel" aria-label="Post filters">${includeSearch ? `<label class="filter-search"><span>Search</span><input id="postSearch" value="${esc(filters.search)}" placeholder="Search posts"></label>` : ""}<label><span>Date</span><select data-filter-key="preset">${selectOptions(["All dates", "Today", "This week", "This month", "Custom"], filters.preset)}</select></label><div class="custom-dates ${filters.preset === "Custom" ? "" : "hidden"}"><label><span>From</span><input id="customDateFrom" type="date" value="${filters.from}"></label><label><span>To</span><input id="customDateTo" type="date" value="${filters.to}" min="${filters.from}"></label><button class="button primary" type="button" id="applyCustomDates">Apply dates</button><small id="customDateError" class="error-text hidden" role="alert"></small></div><label><span>Channel</span><select data-filter-key="channel">${selectOptions(["All channels", ...MARKETING_CHANNELS], filters.channel)}</select></label><label><span>Status</span><select data-filter-key="status">${selectOptions(["All statuses", "Ready for Review", "Approved", "Scheduled", "Published"], filters.status)}</select></label><label><span>Type</span><select data-filter-key="type">${selectOptions(["All types", "Social", "Blog", "Mixed"], filters.type)}</select></label>${includeSort ? `<label><span>Sort</span><select data-filter-key="sort">${selectOptions(["Updated newest", "Updated oldest", "Publish date ↑", "Publish date ↓", "Title A–Z"], filters.sort)}</select></label>` : ""}<button class="button secondary clear-filters" type="button" id="clearFilters">Clear</button></section>`;
}
function clearFilters() { Object.assign(filters, { search: "", preset: "All dates", from: "", to: "", channel: "All channels", status: "All statuses", type: "All types", sort: "Updated newest" }); }
function bindFilters(refresh, updateOnly) {
  document.querySelector("#postSearch")?.addEventListener("input", (event) => { filters.search = event.target.value; updateOnly(); });
  document.querySelectorAll("[data-filter-key]").forEach((input) => input.addEventListener("change", () => { filters[input.dataset.filterKey] = input.value; refresh(); }));
  const syncDateMinimum = () => { document.querySelector("#customDateTo")?.setAttribute("min", document.querySelector("#customDateFrom")?.value || ""); };
  document.querySelector("#customDateFrom")?.addEventListener("change", syncDateMinimum);
  document.querySelector("#applyCustomDates")?.addEventListener("click", () => { const from = document.querySelector("#customDateFrom").value; const to = document.querySelector("#customDateTo").value; const error = document.querySelector("#customDateError"); if (!from || !to) { error.textContent = "Choose both a start and end date."; error.classList.remove("hidden"); return; } if (from > to) { error.textContent = "The end date must be on or after the start date."; error.classList.remove("hidden"); return; } filters.from = from; filters.to = to; refresh(); });
  document.querySelector("#clearFilters")?.addEventListener("click", () => { clearFilters(); refresh(); });
}
function renderPosts() {
  document.querySelector("#page").innerHTML = `<div class="page-heading"><div><p class="eyebrow">Content studio</p><h1>Posts</h1><p>Review, approve and schedule every channel from one place.</p></div></div>${filterPanel(true)}<div class="filter-summary"><span id="resultCount"></span></div><section class="card posts-card" id="postsList"></section>`;
  const update = () => { const posts = filteredPosts(); document.querySelector("#resultCount").textContent = `${posts.length} ${posts.length === 1 ? "post" : "posts"}`; document.querySelector("#postsList").innerHTML = posts.length ? posts.map(postRow).join("") : emptyState(state.activities.length ? "No matching posts" : "No posts yet", state.activities.length ? "Try clearing or changing your filters." : "Generate your first post to start the workflow."); bindPostOpen(); };
  update(); bindFilters(renderPosts, update); bindCommon();
}
function renderCalendar() {
  const year = calendarCursor.getFullYear(); const month = calendarCursor.getMonth();
  const first = new Date(year, month, 1); const start = new Date(year, month, 1 - ((first.getDay() + 6) % 7));
  const cells = Array.from({ length: 42 }, (_, index) => { const date = new Date(start); date.setDate(start.getDate() + index); return date; });
  const visiblePosts = filteredPosts(false);
  document.querySelector("#page").innerHTML = `<div class="page-heading"><div><h1>Calendar</h1><p>Plan, track and manage your publishing schedule.</p></div></div>${filterPanel(false, false)}
    <div class="filter-summary"><span>${visiblePosts.length} ${visiblePosts.length === 1 ? "post" : "posts"} shown</span></div>
    <section class="card calendar-card"><div class="calendar-toolbar"><button class="button secondary compact" id="calendarToday">Today</button><span class="calendar-month-controls"><button class="icon-button" data-month="-1" aria-label="Previous month">‹</button><h2>${new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(first)}</h2><button class="icon-button" data-month="1" aria-label="Next month">›</button></span></div>
    <div class="calendar-weekdays">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => `<span>${day}</span>`).join("")}</div>
    <div class="calendar-grid">${cells.map((date) => {
      const key = localDate(date); const dayPosts = visiblePosts.filter((post) => post.date === key);
      return `<button class="calendar-cell ${date.getMonth() !== month ? "outside" : ""} ${key === localDate() ? "today" : ""}" data-day="${key}"><span>${date.getDate()}</span>${dayPosts.length ? `<span class="calendar-posts">${dayPosts.slice(0, 3).map((post) => `<i class="${statusClass(postStatus(post))}" title="${esc(post.title)} · ${postStatus(post)}">${icons[post.channels[0]]}</i>`).join("")}${dayPosts.length > 3 ? `<small>+${dayPosts.length - 3}</small>` : ""}</span>` : ""}</button>`;
    }).join("")}</div></section>`;
  document.querySelectorAll("[data-month]").forEach((button) => button.addEventListener("click", () => { calendarCursor = new Date(year, month + Number(button.dataset.month), 1); renderCalendar(); }));
  document.querySelector("#calendarToday").addEventListener("click", () => { calendarCursor = new Date(); renderCalendar(); });
  document.querySelectorAll("[data-day]").forEach((button) => button.addEventListener("click", () => openDay(button.dataset.day, visiblePosts)));
  bindFilters(renderCalendar, renderCalendar);
  bindCommon();
}
function openDay(date, source = filteredPosts()) {
  const posts = source.filter((post) => post.date === date);
  showModal(`<div class="modal-header"><div><h2>${formatDate(date)}</h2><p>${posts.length} ${posts.length === 1 ? "post" : "posts"} planned</p></div><button class="icon-button" data-close aria-label="Close">×</button></div><div class="modal-body">${posts.length ? `<div class="day-post-list">${posts.map((post) => `<button data-open-post="${post.id}"><strong>${esc(post.title)}</strong><span>${post.channels.map((channel) => channelBadge(channel)).join("")}</span><small>${esc(post.time || "No time")} · ${postStatus(post)}</small></button>`).join("")}</div>` : `<p class="empty-day">No posts planned for this date.</p>`}</div><div class="modal-footer"><span></span><button class="button primary" data-generate-date="${date}">Generate post for this date</button></div>`, "modal small");
  document.querySelector("[data-generate-date]").addEventListener("click", (event) => { const selectedDate = event.currentTarget.dataset.generateDate; closeModal(true); openGenerator(selectedDate); });
  bindCommon();
}
function renderSettings() {
  const sections = ["Profile", "Integrations", "Notifications", "Brand Guidelines", "Data Management"];
  document.querySelector("#page").innerHTML = `<div class="page-heading"><div><h1>Settings</h1><p>Manage workspace preferences and publishing connections.</p></div></div>
    <div class="settings-layout"><nav class="settings-nav" aria-label="Settings sections">${sections.map((name, index) => `<button data-setting="${index}" class="${index === 0 ? "active" : ""}">${name}</button>`).join("")}</nav><section class="card settings-panel" id="settingsPanel"></section></div>`;
  const renderSection = (index) => {
    const panel = document.querySelector("#settingsPanel");
    if (index === 0) panel.innerHTML = `<div class="card-heading"><h2>Profile</h2></div><form id="profileForm" class="compact-profile"><div class="photo-editor"><div id="profilePhotoPreview">${avatar("large")}</div><div><label class="button secondary file-button">Change photo<input id="profilePhotoInput" type="file" accept="image/*"></label>${state.profile.photo ? '<button class="text-button danger" type="button" id="removePhoto">Remove</button>' : ""}</div></div><div class="form-stack"><label class="field"><span>Name</span><input name="name" value="${esc(state.profile.name)}" required></label><label class="field"><span>Signed-in email</span><input type="email" value="${esc(currentUser?.email || state.profile.email)}" disabled><small>Managed by the administrator account in Supabase.</small></label><label class="field"><span>Role</span><input name="role" value="${esc(state.profile.role)}" required></label><button class="button primary" type="submit">Save profile</button></div></form>`;
    if (index === 1) renderIntegrations(panel);
    if (index === 2) panel.innerHTML = `<div class="card-heading"><div><h2>Notifications</h2><p>Choose which workflow updates should reach you.</p></div></div><div class="toggle-list">${[["notificationReviews", "Review reminders", "Drafts waiting for approval."], ["notificationPublishing", "Publishing reminders", "Posts approaching their scheduled time."], ["notificationSuccess", "Publishing successful", "Confirmation when a channel publishes successfully."], ["notificationFailure", "Publishing failed", "Alert when a channel fails to publish."]].map(([key, title, copy]) => `<label><span><strong>${title}</strong><small>${copy}</small></span><span class="switch"><input type="checkbox" data-notification="${key}" ${state.settings[key] ? "checked" : ""}><i></i></span></label>`).join("")}</div>`;
    if (index === 3) { const brand = state.settings.brandGuidelines; panel.innerHTML = `<div class="card-heading"><div><h2>Brand Guidelines</h2><p>These guidelines are automatically applied when WAVE generates content and creatives.</p></div></div><form id="brandForm" class="brand-form">${[["company", "Company information and positioning"], ["services", "Services and expertise"], ["audience", "Target audience"], ["voice", "Brand voice and writing style"], ["visualIdentity", "Brand colours, fonts and logo"], ["references", "Content and creative references"], ["callsToAction", "Preferred calls to action"]].map(([key, label]) => `<label class="field"><span>${label}</span><textarea name="${key}" rows="3" required>${esc(brand[key])}</textarea></label>`).join("")}<button class="button primary" type="submit">Save guidelines</button></form>`; }
    if (index === 4) panel.innerHTML = `<div class="card-heading"><div><h2>Data Management</h2><p>Export or restore the complete local WAVE workspace.</p></div></div><div class="data-actions"><div><strong>Export a backup</strong><p>Download your posts and settings as a JSON file.</p><button class="button secondary" id="exportData">Download backup</button></div><div><strong>Restore a backup</strong><p>Import a backup previously exported from WAVE.</p><label class="button secondary file-button">Choose backup<input id="restoreData" type="file" accept="application/json"></label></div></div>`;
    bindSettings(index);
  };
  document.querySelectorAll("[data-setting]").forEach((button) => button.addEventListener("click", () => {
    document.querySelectorAll("[data-setting]").forEach((item) => item.classList.toggle("active", item === button)); renderSection(Number(button.dataset.setting));
  }));
  renderSection(0);
}
function integrationStatus(status) { return `<span class="status-pill integration-status ${statusClass(status)}">${esc(status)}</span>`; }
function integrationRow(id) {
  const record = integrationVault?.integrations?.[id] || { status: "Not configured", fields: {} };
  const definition = record.custom ? { label: record.label, copy: `${record.definition.type.toUpperCase()} · ${record.definition.authType.replaceAll("_", " ")}`, fields: customAuthFields[record.definition.authType] || [] } : integrationDefinitions[id];
  const fields = definition.fields.map(([name, label, kind = "secret", initial = ""]) => {
    const saved = record.fields?.[name]; const secret = kind === "secret"; const value = !secret ? (saved?.value || initial) : "";
    const placeholder = secret && saved?.saved ? `Saved value ending •••• ${saved.last4}` : `Enter ${label.toLowerCase()}`;
    return `<label class="integration-field"><span>${label}</span><input type="${secret ? "password" : "text"}" name="${name}" value="${esc(value)}" autocomplete="${secret ? "new-password" : "off"}" placeholder="${esc(placeholder)}" aria-label="${esc(`${definition.label} ${label}`)}"><small>${secret ? (saved?.saved ? `Saved securely · ending ${esc(saved.last4)}` : "Not saved") : "Configuration"}</small></label>`;
  }).join("");
  const disabled = integrationBusy === id ? "disabled" : ""; const configured = record.status !== "Not configured";
  const channelName = id === "x" ? "X" : definition.label; const badge = ["Instagram", "Facebook", "X", "LinkedIn", "Blog"].includes(channelName) ? channelBadge(channelName) : `<span class="provider-mark">${record.custom ? (record.definition.type === "mcp" ? "M" : "API") : "AI"}</span><span>${esc(definition.label)}</span>`;
  const setup = record.custom ? `<div class="integration-meta"><span>${esc(record.definition.category)}</span><span>${esc(record.definition.endpointUrl)}</span></div>` : `<div class="integration-meta"><span>Auth: ${esc(definition.auth)}</span><span>Permissions: ${esc(definition.permissions)}</span></div>`;
  return `<form class="integration-row" data-integration-form="${id}"><header><div class="integration-name">${badge}<small>${esc(definition.copy || "Publishing connection")}</small></div>${integrationStatus(record.status)}</header>${setup}${fields ? `<div class="integration-fields">${fields}</div>` : '<p class="integration-no-auth">No credentials required for this connection.</p>'}<footer><small>${record.updatedAt ? `Updated ${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(record.updatedAt))}` : "Secrets are encrypted on the server and never returned."}</small><div>${record.custom ? `<button class="button ghost" type="button" data-integration-edit="${id}">Edit setup</button>` : ""}<button class="button primary" type="submit" ${disabled}>${integrationBusy === id ? "Saving…" : "Save"}</button><button class="button secondary" type="button" data-integration-test="${id}" ${!configured || disabled}>Test</button><button class="button danger ghost" type="button" data-integration-remove="${id}" ${!configured || disabled}>Remove</button></div></footer></form>`;
}
function renderIntegrations(panel = document.querySelector("#settingsPanel")) {
  if (!panel) return;
  if (!integrationVault) {
    panel.innerHTML = `<div class="card-heading"><div><h2>Integrations</h2><p>Manage generation and publishing credentials.</p></div></div><div class="integration-loading" role="status">Loading secure integrations…</div>`;
    loadIntegrations(); return;
  }
  const custom = Object.values(integrationVault.integrations).filter((item) => item.custom);
  panel.innerHTML = `<div class="card-heading integration-page-heading"><div><h2>Integrations</h2><p>Manage generation, publishing and external service connections from one place.</p></div><button class="button primary" id="addIntegration">+ Add Integration</button></div><div class="integration-security-note"><strong>Server-only secrets</strong><span>Keys and tokens are encrypted. After saving, WAVE shows only the last four characters.</span></div>
    <section class="integration-group"><div class="integration-group-heading"><div><h3>Content Generation</h3><p>OpenAI is the confirmed provider used by WAVE's Generate button.</p></div></div>${integrationRow("openai")}</section>
    <section class="integration-group"><div class="integration-group-heading"><div><h3>Publishing Channels</h3><p>Credential and permission setup for WAVE's confirmed publishing destinations.</p></div></div>${["instagram", "facebook", "x", "linkedin", "blog"].map(integrationRow).join("")}</section>
    <section class="integration-group"><div class="integration-group-heading"><div><h3>Custom Integrations</h3><p>Add a public HTTPS API or remote MCP server when a new service is required.</p></div><button class="button secondary" id="addIntegrationSecondary">+ Add Integration</button></div>${custom.length ? custom.map((item) => integrationRow(item.id)).join("") : '<div class="integration-empty"><strong>No custom integrations yet</strong><p>Canva, Envato, Gemini and other services can be configured here later without treating them as confirmed today.</p></div>'}</section>`;
  bindIntegrationActions();
}
async function loadIntegrations() {
  try { integrationVault = await apiRequest("/api/integrations"); renderIntegrations(); }
  catch (error) { const panel = document.querySelector("#settingsPanel"); if (panel) panel.innerHTML = `<div class="card-heading"><div><h2>Integrations</h2><p>Manage generation and publishing credentials.</p></div></div><div class="integration-error"><strong>Secure storage is unavailable</strong><p>${esc(error.message)}</p><button class="button secondary" id="retryIntegrations">Retry</button></div>`; document.querySelector("#retryIntegrations")?.addEventListener("click", () => { integrationVault = null; renderIntegrations(); }); }
}
function bindIntegrationActions() {
  document.querySelectorAll("#addIntegration, #addIntegrationSecondary").forEach((button) => button.addEventListener("click", () => openIntegrationSetup()));
  document.querySelectorAll("[data-integration-edit]").forEach((button) => button.addEventListener("click", () => openIntegrationSetup(button.dataset.integrationEdit)));
  document.querySelectorAll("[data-integration-form]").forEach((form) => form.addEventListener("submit", async (event) => {
    event.preventDefault(); const id = form.dataset.integrationForm; const credentials = Object.fromEntries([...new FormData(form)].filter(([, value]) => String(value).trim())); integrationBusy = id; renderIntegrations();
    try { integrationVault = await apiRequest("/api/integrations", { method: "PUT", body: JSON.stringify({ id, credentials }) }); toast(`${integrationVault.integrations[id].label} saved.`); }
    catch (error) { toast(error.message, "error"); }
    integrationBusy = ""; renderIntegrations();
  }));
  document.querySelectorAll("[data-integration-test]").forEach((button) => button.addEventListener("click", async () => {
    const id = button.dataset.integrationTest; integrationBusy = id; renderIntegrations();
    try { integrationVault = await apiRequest("/api/integrations", { method: "POST", body: JSON.stringify({ id, action: "test" }) }); toast(`${integrationVault.integrations[id].label} verified.`); }
    catch (error) { if (error.payload?.integrations) integrationVault = error.payload; toast(error.message, "error"); }
    integrationBusy = ""; renderIntegrations();
  }));
  document.querySelectorAll("[data-integration-remove]").forEach((button) => button.addEventListener("click", async () => {
    const id = button.dataset.integrationRemove; const label = integrationVault.integrations[id]?.label || "integration"; if (!confirm(`Remove ${label}? This deletes its saved setup and credentials.`)) return; integrationBusy = id; renderIntegrations();
    try { integrationVault = await apiRequest(`/api/integrations?id=${encodeURIComponent(id)}`, { method: "DELETE", body: "{}" }); toast(`${label} removed.`); }
    catch (error) { toast(error.message, "error"); }
    integrationBusy = ""; renderIntegrations();
  }));
}

function openIntegrationSetup(id = "") {
  const record = id ? integrationVault.integrations[id] : null; const setup = record?.definition || { label: "", type: "api", category: "other", endpointUrl: "", method: "GET", authType: "bearer", headerName: "X-API-Key", tokenUrl: "", scopes: "", transport: "streamable_http" };
  const authFields = (customAuthFields[setup.authType] || []).map(([name, label, kind]) => { const saved = record?.fields?.[name]; return `<label class="field setup-auth-field" data-auth-field="${name}"><span>${label}</span><input name="credential_${name}" type="${kind === "secret" ? "password" : "text"}" value="${kind === "secret" ? "" : esc(saved?.value || "")}" placeholder="${saved?.saved ? `Saved value ending •••• ${esc(saved.last4)}` : `Enter ${label.toLowerCase()}`}"><small>${saved?.saved ? `Saved securely · ending ${esc(saved.last4)}` : "Stored only after you save"}</small></label>`; }).join("");
  showModal(`<form id="integrationSetupForm"><div class="modal-header"><div><p class="eyebrow">Custom connection</p><h2>${id ? "Edit integration" : "Add integration"}</h2><p>Configure a remote API or MCP server. Saving a connection does not automatically add product-specific generation or publishing logic.</p></div><button class="icon-button" type="button" data-close aria-label="Close">×</button></div><div class="modal-body integration-setup-grid">
    <label class="field setup-wide"><span>Integration name</span><input name="label" value="${esc(setup.label)}" placeholder="e.g. Canva" required></label>
    <label class="field"><span>Connection type</span><select name="type"><option value="api" ${setup.type === "api" ? "selected" : ""}>REST API</option><option value="mcp" ${setup.type === "mcp" ? "selected" : ""}>Remote MCP server</option></select></label>
    <label class="field"><span>Category</span><select name="category"><option value="ai" ${setup.category === "ai" ? "selected" : ""}>AI / generation</option><option value="channel" ${setup.category === "channel" ? "selected" : ""}>Publishing channel</option><option value="other" ${setup.category === "other" ? "selected" : ""}>Other service</option></select></label>
    <label class="field setup-wide"><span>Endpoint URL</span><input name="endpointUrl" type="url" value="${esc(setup.endpointUrl)}" placeholder="https://api.example.com/v1/health" required><small>Public HTTPS only. Private-network and local endpoints are rejected.</small></label>
    <label class="field" data-api-only><span>Test method</span><select name="method"><option ${setup.method === "GET" ? "selected" : ""}>GET</option><option ${setup.method === "POST" ? "selected" : ""}>POST</option></select></label>
    <label class="field" data-mcp-only><span>MCP transport</span><select name="transport"><option value="streamable_http" ${setup.transport === "streamable_http" ? "selected" : ""}>Streamable HTTP</option><option value="sse" ${setup.transport === "sse" ? "selected" : ""}>Legacy SSE</option></select></label>
    <label class="field"><span>Authentication</span><select name="authType"><option value="none" ${setup.authType === "none" ? "selected" : ""}>None</option><option value="bearer" ${setup.authType === "bearer" ? "selected" : ""}>Bearer / OAuth access token</option><option value="api_key" ${setup.authType === "api_key" ? "selected" : ""}>API key header</option><option value="basic" ${setup.authType === "basic" ? "selected" : ""}>Basic auth</option><option value="oauth2_client_credentials" ${setup.authType === "oauth2_client_credentials" ? "selected" : ""}>OAuth 2.0 client credentials</option></select></label>
    <label class="field" data-api-key-only><span>API key header name</span><input name="headerName" value="${esc(setup.headerName)}" placeholder="X-API-Key"></label>
    <label class="field setup-wide" data-oauth-only><span>OAuth token URL</span><input name="tokenUrl" type="url" value="${esc(setup.tokenUrl)}" placeholder="https://auth.example.com/oauth/token"></label>
    <label class="field setup-wide" data-oauth-only><span>Scopes</span><input name="scopes" value="${esc(setup.scopes)}" placeholder="read write publish"><small>Space-separated permissions requested from the provider.</small></label>
    <div class="setup-wide custom-credential-fields" id="customCredentialFields">${authFields}</div>
  </div><div class="modal-footer"><button class="button ghost" type="button" data-close>Cancel</button><button class="button primary" type="submit">${id ? "Save changes" : "Add integration"}</button></div></form>`, "modal integration-setup-modal");
  const form = document.querySelector("#integrationSetupForm");
  const updateConditionalFields = () => {
    const type = form.elements.type.value; const auth = form.elements.authType.value;
    form.querySelectorAll("[data-api-only]").forEach((item) => item.hidden = type !== "api"); form.querySelectorAll("[data-mcp-only]").forEach((item) => item.hidden = type !== "mcp");
    form.querySelectorAll("[data-api-key-only]").forEach((item) => item.hidden = auth !== "api_key"); form.querySelectorAll("[data-oauth-only]").forEach((item) => item.hidden = auth !== "oauth2_client_credentials");
    const currentFields = customAuthFields[auth] || []; const container = form.querySelector("#customCredentialFields");
    if (container.dataset.auth === auth) return; container.dataset.auth = auth;
    container.innerHTML = currentFields.map(([name, label, kind]) => { const saved = record?.definition?.authType === auth ? record.fields?.[name] : null; return `<label class="field setup-auth-field"><span>${label}</span><input name="credential_${name}" type="${kind === "secret" ? "password" : "text"}" value="${kind === "secret" ? "" : esc(saved?.value || "")}" placeholder="${saved?.saved ? `Saved value ending •••• ${esc(saved.last4)}` : `Enter ${label.toLowerCase()}`}"><small>${saved?.saved ? `Saved securely · ending ${esc(saved.last4)}` : "Stored only after you save"}</small></label>`; }).join("") || '<p class="integration-no-auth">This connection does not require authentication credentials.</p>';
  };
  form.elements.type.addEventListener("change", updateConditionalFields); form.elements.authType.addEventListener("change", updateConditionalFields); updateConditionalFields();
  form.addEventListener("submit", async (event) => {
    event.preventDefault(); const button = form.querySelector('[type="submit"]'); button.disabled = true; button.textContent = "Saving…";
    const data = new FormData(form); const definition = Object.fromEntries([...data].filter(([key]) => !key.startsWith("credential_"))); const credentials = Object.fromEntries([...data].filter(([key, value]) => key.startsWith("credential_") && String(value).trim()).map(([key, value]) => [key.replace("credential_", ""), value]));
    try { integrationVault = await apiRequest("/api/integrations", { method: id ? "PUT" : "POST", body: JSON.stringify(id ? { id, definition, credentials } : { action: "create", definition, credentials }) }); closeModal(true); renderIntegrations(); toast(`${definition.label} saved.`); }
    catch (error) { button.disabled = false; button.textContent = id ? "Save changes" : "Add integration"; toast(error.message, "error"); }
  });
}
function bindSettings(index) {
  document.querySelector("#profileForm")?.addEventListener("submit", (event) => { event.preventDefault(); const data = new FormData(event.currentTarget); state.profile.name = cleanValue(data.get("name")); state.profile.email = currentUser?.email || state.profile.email; state.profile.role = cleanValue(data.get("role")); save(); toast("Profile saved."); renderShell(); });
  document.querySelector("#profilePhotoInput")?.addEventListener("change", (event) => { const file = event.target.files[0]; if (!file) return; if (!file.type.startsWith("image/")) return toast("Choose an image file.", "error"); const reader = new FileReader(); reader.onload = () => openCropper(reader.result); reader.readAsDataURL(file); });
  document.querySelector("#removePhoto")?.addEventListener("click", () => { state.profile.photo = ""; save(); toast("Profile photo removed."); renderShell(); });
  document.querySelectorAll("[data-notification]").forEach((input) => input.addEventListener("change", () => { state.settings[input.dataset.notification] = input.checked; save(); toast("Notification preferences saved."); }));
  document.querySelector("#brandForm")?.addEventListener("submit", (event) => { event.preventDefault(); const data = new FormData(event.currentTarget); Object.keys(state.settings.brandGuidelines).forEach((key) => { state.settings.brandGuidelines[key] = cleanValue(data.get(key)); }); save(); toast("Brand guidelines saved and applied to future generation."); });
  document.querySelector("#exportData")?.addEventListener("click", () => {
    const blob = new Blob([createBackup()], { type: "application/json" }); const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = `wave-backup-${localDate()}.json`; link.click(); URL.revokeObjectURL(link.href); toast("Backup downloaded.");
  });
  document.querySelector("#restoreData")?.addEventListener("change", async (event) => { try { restoreBackup(await event.target.files[0].text()); toast("Backup restored."); renderShell(); } catch { toast("That backup could not be restored.", "error"); } });
}
function openCropper(src) {
  showModal(`<div class="modal-header"><div><p class="eyebrow">Profile photo</p><h2>Crop your photo</h2><p>Drag to reposition and use the slider to zoom.</p></div><button class="icon-button" data-close aria-label="Close">×</button></div><div class="modal-body crop-body"><canvas id="cropCanvas" width="280" height="280" aria-label="Photo crop preview"></canvas><label class="field"><span>Zoom</span><input id="cropZoom" type="range" min="1" max="2.5" step="0.05" value="1" disabled></label></div><div class="modal-footer"><button class="button secondary" data-close>Cancel</button><button class="button primary" id="saveCrop" disabled>Loading…</button></div>`, "modal crop-modal");
  const image = new Image(); image.onload = () => {
    const canvas = document.querySelector("#cropCanvas"); const ctx = canvas.getContext("2d");
    const saveButton = document.querySelector("#saveCrop"); const zoomInput = document.querySelector("#cropZoom"); saveButton.disabled = false; saveButton.textContent = "Use photo"; zoomInput.disabled = false;
    cropState = { image, zoom: 1, x: 0, y: 0, dragX: 0, dragY: 0, dragging: false };
    const dimensions = () => { const scale = Math.max(canvas.width / image.width, canvas.height / image.height) * cropState.zoom; return { width: image.width * scale, height: image.height * scale }; };
    const clamp = () => { const size = dimensions(); cropState.x = Math.min(0, Math.max(canvas.width - size.width, cropState.x)); cropState.y = Math.min(0, Math.max(canvas.height - size.height, cropState.y)); };
    const draw = () => { const size = dimensions(); clamp(); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(image, cropState.x, cropState.y, size.width, size.height); };
    const size = dimensions(); cropState.x = (canvas.width - size.width) / 2; cropState.y = (canvas.height - size.height) / 2; draw();
    zoomInput.addEventListener("input", (event) => { const before = dimensions(); const centerX = (canvas.width / 2 - cropState.x) / before.width; const centerY = (canvas.height / 2 - cropState.y) / before.height; cropState.zoom = Number(event.target.value); const after = dimensions(); cropState.x = canvas.width / 2 - centerX * after.width; cropState.y = canvas.height / 2 - centerY * after.height; draw(); });
    canvas.addEventListener("pointerdown", (event) => { const rect = canvas.getBoundingClientRect(); cropState.dragging = true; cropState.dragX = event.clientX - rect.left - cropState.x; cropState.dragY = event.clientY - rect.top - cropState.y; canvas.setPointerCapture(event.pointerId); });
    canvas.addEventListener("pointermove", (event) => { if (!cropState.dragging) return; const rect = canvas.getBoundingClientRect(); cropState.x = event.clientX - rect.left - cropState.dragX; cropState.y = event.clientY - rect.top - cropState.dragY; draw(); });
    canvas.addEventListener("pointerup", () => { cropState.dragging = false; });
    saveButton.addEventListener("click", () => { const output = document.createElement("canvas"); output.width = 256; output.height = 256; output.getContext("2d").drawImage(canvas, 0, 0, 256, 256); state.profile.photo = output.toDataURL("image/jpeg", .88); save(); closeModal(true); toast("Profile photo updated."); renderShell(); });
  }; image.onerror = () => { document.querySelector("#saveCrop").textContent = "Could not load image"; toast("That image could not be loaded.", "error"); }; image.src = src;
}
const cleanValue = (value) => String(value || "").trim();
const MAX_REFERENCE_FILE_BYTES = 1_500_000;
const MAX_REFERENCE_TOTAL_BYTES = 2_500_000;
const emptyReferenceGroup = () => ({ links: "", files: [] });
const uploadData = (file) => new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error(`Could not read ${file.name}.`)); reader.readAsDataURL(file); });
async function readReferenceFile(file) {
  if (file.size > MAX_REFERENCE_FILE_BYTES) throw new Error(`${file.name} is larger than 1.5 MB.`);
  const item = { id: crypto.randomUUID(), name: file.name, size: file.size, type: file.type || "application/octet-stream", dataUrl: await uploadData(file) };
  if (item.type.startsWith("image/")) { try { const bitmap = await createImageBitmap(file); item.width = bitmap.width; item.height = bitmap.height; bitmap.close(); } catch { item.width = 1080; item.height = 1080; } }
  return item;
}
const referenceFileList = (group) => group.files.length ? `<span class="file-list">${group.files.map((file) => `<i>${esc(file.name)} <button type="button" data-remove-reference="${file.id}" aria-label="Remove ${esc(file.name)}">×</button></i>`).join("")}</span>` : '<span class="file-list empty">No files added</span>';
const referencePanel = (key, title, helper) => `<section class="reference-panel"><div><h3>${title} <small>Optional</small></h3><p>${helper}</p></div><label class="field compact-field"><span>Links <small>One per line</small></span><textarea id="${key}Links" rows="2" placeholder="https://example.com">${esc(generator[key].links)}</textarea></label><label class="compact-upload"><input id="${key}Files" type="file" multiple accept="image/*,.pdf,.txt,.md,.csv,.json,.doc,.docx,.ppt,.pptx"><span><strong>Add images or files</strong><small>Images and documents · 1.5 MB each</small></span></label><div id="${key}FileList">${referenceFileList(generator[key])}</div></section>`;
function openGenerator(selectedDate = "") {
  generator = { step: 1, topic: "", channels: [], categories: {}, formats: {}, date: selectedDate || futureDefault(), time: "10:00", extraInstructions: "", creativeReferences: emptyReferenceGroup(), contentToUse: emptyReferenceGroup() };
  renderGenerator();
}
function renderGenerator() {
  const validIdea = generator.topic.trim().length >= 15 && generator.channels.length;
  const minDate = localDate();
  const timingValid = generator.date && generator.time && new Date(`${generator.date}T${generator.time}`) > new Date();
  const html = `<div class="modal-header"><div><p class="eyebrow">Generate content</p><h2>${generator.step === 1 ? "Content & channels" : "Timing & details"}</h2><p>Step ${generator.step} of 2</p></div><button class="icon-button" data-close aria-label="Close">×</button></div>
    <div class="step-track"><i class="complete"></i><i class="${generator.step === 2 ? "complete" : ""}"></i></div>
    <div class="modal-body generator-body">${generator.step === 1 ? `
      <label class="field"><span>Topic</span><textarea id="postTopic" rows="4" placeholder="e.g. Why your WooCommerce checkout loses sales">${esc(generator.topic)}</textarea><small id="topicHint" class="${generator.topic && generator.topic.trim().length < 15 ? "error-text" : ""}">${generator.topic.trim().length < 15 ? `${15 - generator.topic.trim().length} more characters will help us create a stronger draft.` : "That gives us enough detail to work with."}</small></label>
      <div class="examples"><span>Try an example</span>${examples.map((example) => `<button type="button" data-example="${esc(example)}">${esc(example)}</button>`).join("")}</div>
      <fieldset class="field channel-builder"><legend>Channels</legend><div class="field-row"><small>Choose at least one channel. Nothing is selected by default.</small><button class="text-button" id="selectAll" type="button">Select all</button></div><div class="channel-chips">${MARKETING_CHANNELS.map((channel) => `<button type="button" class="channel-chip ${generator.channels.includes(channel) ? "selected" : ""}" data-channel="${channel}" aria-pressed="${generator.channels.includes(channel)}">${channelBadge(channel)}</button>`).join("")}</div><small id="channelHint">${generator.channels.length ? `${generator.channels.length} selected` : "Select at least one channel to continue."}</small><div class="channel-configurations">${generator.channels.map((channel) => `<article><header>${channelBadge(channel)}</header><label><span>Content category</span><select data-category="${channel}">${CONTENT_CATEGORIES[channel].map((category) => `<option ${generator.categories[channel] === category ? "selected" : ""}>${category}</option>`).join("")}</select></label><label><span>Content format</span><select data-format="${channel}">${POST_FORMATS[channel].map((format) => `<option ${generator.formats[channel] === format ? "selected" : ""}>${format}</option>`).join("")}</select></label></article>`).join("")}</div></fieldset>
      ` : `
      <div class="field-pair"><label class="field"><span>Publish date</span><input id="publishDate" type="date" min="${minDate}" value="${generator.date}"></label><label class="field"><span>Publish time</span><input id="publishTime" type="time" value="${generator.time}"></label></div><p id="timingHint" class="${timingValid ? "hint" : "error-text"}">${timingValid ? `Publishing timezone: ${timezone}` : "Choose a date and time in the future."}</p>
      <label class="field"><span>Extra instructions <small>Optional</small></span><textarea id="extraInstructions" rows="3" placeholder="Tone, audience, call to action…">${esc(generator.extraInstructions)}</textarea></label>
      <div class="reference-grid">${referencePanel("creativeReferences", "Creative References", "Share references for the style, tone, design or content you want WAVE to take inspiration from.")}${referencePanel("contentToUse", "Content to Use", "Add the actual images, links or documents you want WAVE to use in your content.")}</div>`}</div>
    <div class="modal-footer">${generator.step === 2 ? '<button class="button secondary" id="generatorBack">Back</button>' : '<span></span>'}<button class="button primary" id="generatorNext" ${generator.step === 1 ? (!validIdea ? "disabled" : "") : (!timingValid ? "disabled" : "")}>${generator.step === 1 ? "Continue" : "Generate drafts"}</button></div>`;
  showModal(html, "modal generator-modal");
  bindGenerator();
}
function syncGeneratorStep1() {
  const textarea = document.querySelector("#postTopic"); generator.topic = textarea.value;
  const valid = generator.topic.trim().length >= 15 && generator.channels.length;
  const hint = document.querySelector("#topicHint"); const left = Math.max(0, 15 - generator.topic.trim().length);
  hint.textContent = left ? `${left} more characters will help us create a stronger draft.` : "That gives us enough detail to work with.";
  hint.classList.toggle("error-text", Boolean(generator.topic && left));
  document.querySelector("#channelHint").textContent = generator.channels.length ? `${generator.channels.length} selected` : "Select at least one channel to continue.";
  document.querySelector("#generatorNext").disabled = !valid;
}
function bindGenerator() {
  if (generator.step === 1) {
    document.querySelector("#postTopic").addEventListener("input", syncGeneratorStep1);
    document.querySelectorAll("[data-example]").forEach((button) => button.addEventListener("click", () => { document.querySelector("#postTopic").value = button.dataset.example; syncGeneratorStep1(); }));
    document.querySelectorAll("[data-channel]").forEach((button) => button.addEventListener("click", () => {
      generator.topic = document.querySelector("#postTopic").value;
      const channel = button.dataset.channel; generator.channels = generator.channels.includes(channel) ? generator.channels.filter((item) => item !== channel) : [...generator.channels, channel];
      if (!generator.categories[channel]) generator.categories[channel] = CONTENT_CATEGORIES[channel][0];
      if (!generator.formats[channel]) generator.formats[channel] = POST_FORMATS[channel][0];
      renderGenerator();
    }));
    document.querySelectorAll("[data-category]").forEach((select) => select.addEventListener("change", () => { generator.categories[select.dataset.category] = select.value; }));
    document.querySelectorAll("[data-format]").forEach((select) => select.addEventListener("change", () => { generator.formats[select.dataset.format] = select.value; }));
    document.querySelector("#selectAll").addEventListener("click", () => { generator.topic = document.querySelector("#postTopic").value; generator.channels = [...MARKETING_CHANNELS]; generator.channels.forEach((channel) => { generator.categories[channel] ||= CONTENT_CATEGORIES[channel][0]; generator.formats[channel] ||= POST_FORMATS[channel][0]; }); renderGenerator(); });
  } else {
    const sync = () => {
      generator.date = document.querySelector("#publishDate").value; generator.time = document.querySelector("#publishTime").value;
      generator.extraInstructions = document.querySelector("#extraInstructions").value; generator.creativeReferences.links = document.querySelector("#creativeReferencesLinks").value; generator.contentToUse.links = document.querySelector("#contentToUseLinks").value;
      const valid = generator.date && generator.time && new Date(`${generator.date}T${generator.time}`) > new Date();
      document.querySelector("#timingHint").textContent = valid ? "Publishing time is in the future." : "Choose a date and time in the future.";
      document.querySelector("#timingHint").className = valid ? "hint" : "error-text"; document.querySelector("#generatorNext").disabled = !valid;
    };
    ["publishDate", "publishTime", "extraInstructions", "creativeReferencesLinks", "contentToUseLinks"].forEach((id) => document.querySelector(`#${id}`).addEventListener("input", sync));
    for (const key of ["creativeReferences", "contentToUse"]) document.querySelector(`#${key}Files`).addEventListener("change", async (event) => {
      try {
        const incoming = await Promise.all([...event.target.files].map(readReferenceFile)); const currentTotal = [...generator.creativeReferences.files, ...generator.contentToUse.files].reduce((sum, file) => sum + file.size, 0);
        if (currentTotal + incoming.reduce((sum, file) => sum + file.size, 0) > MAX_REFERENCE_TOTAL_BYTES) throw new Error("Reference uploads are limited to 2.5 MB per generation.");
        const contentFiles = key === "contentToUse" ? [...generator.contentToUse.files, ...incoming] : generator.contentToUse.files; const exactImageBytes = contentFiles.filter((file) => file.type.startsWith("image/")).reduce((sum, file) => sum + file.size, 0);
        if (exactImageBytes * Math.max(generator.channels.length, 1) > 1_500_000) throw new Error(`Exact content images are too large for ${generator.channels.length} selected channels. Add optimized web images or fewer channels.`);
        generator[key].files.push(...incoming); document.querySelector(`#${key}FileList`).innerHTML = referenceFileList(generator[key]); bindReferenceRemoval(key);
      } catch (error) { toast(error.message, "error"); }
      event.target.value = "";
    });
    const bindReferenceRemoval = (key) => document.querySelector(`#${key}FileList`).querySelectorAll("[data-remove-reference]").forEach((button) => button.addEventListener("click", () => { generator[key].files = generator[key].files.filter((file) => file.id !== button.dataset.removeReference); document.querySelector(`#${key}FileList`).innerHTML = referenceFileList(generator[key]); bindReferenceRemoval(key); }));
    bindReferenceRemoval("creativeReferences"); bindReferenceRemoval("contentToUse");
    document.querySelector("#generatorBack").addEventListener("click", () => { sync(); generator.step = 1; renderGenerator(); });
  }
  document.querySelector("#generatorNext").addEventListener("click", async () => {
    if (generator.step === 1) { generator.topic = document.querySelector("#postTopic").value; generator.step = 2; renderGenerator(); return; }
    const button = document.querySelector("#generatorNext"); button.disabled = true; button.textContent = "Generating drafts…";
    try {
      const generated = await apiRequest("/api/generate", { method: "POST", body: JSON.stringify({ topic: generator.topic, channels: generator.channels, categories: generator.categories, formats: generator.formats, extraInstructions: generator.extraInstructions, creativeReferences: generator.creativeReferences, contentToUse: generator.contentToUse, brandGuidelines: state.settings.brandGuidelines }) });
      const exactImages = generator.contentToUse.files.filter((file) => file.type.startsWith("image/"));
      const channelDrafts = generator.channels.map((channel) => {
        const draft = generated.drafts.find((item) => item.channel === channel);
        if (!draft) throw new Error(`${channel} content was missing from the provider response.`);
        return { ...draft, channel, category: generator.categories[channel], format: generator.formats[channel], status: "Ready for Review", assets: exactImages.map((file, index) => ({ id: crypto.randomUUID(), role: `Content image ${index + 1}`, width: file.width || 1080, height: file.height || 1080, type: "image", url: file.dataUrl, status: "ready", name: file.name, source: "content-to-use" })) };
      });
      const post = createPost({ topic: generator.topic, channels: generator.channels, channelDrafts, categories: generator.categories, formats: generator.formats, date: generator.date, time: generator.time, extraInstructions: generator.extraInstructions, creativeReferences: { links: generator.creativeReferences.links.split("\n").map(cleanValue).filter(Boolean), files: generator.creativeReferences.files.map(({ dataUrl, ...file }) => file) }, contentToUse: { links: generator.contentToUse.links.split("\n").map(cleanValue).filter(Boolean), files: generator.contentToUse.files.map(({ dataUrl, ...file }) => file) } });
      closeModal(); openPost(post.id); toast("Drafts generated with OpenAI.");
    } catch (error) { button.disabled = false; button.textContent = "Generate drafts"; toast(error.message, "error"); }
  });
}
function showModal(content, className = "modal") {
  overlay.className = "overlay"; overlay.innerHTML = `<section class="${className}" role="dialog" aria-modal="true">${content}</section>`;
  overlay.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", () => closeModal()));
  overlay.onclick = (event) => { if (event.target === overlay) closeModal(); };
}
function closeModal(force = false) { if (!force && postDirty && !confirm("You have unsaved edits. Close without saving?")) return false; postDirty = false; overlay.className = "overlay hidden"; overlay.innerHTML = ""; return true; }
function openPost(id) {
  selectedPostId = id; const post = findPost(id); if (!post) return; postDirty = false;
  if (![...post.channels, "Assets"].includes(activeReviewTab)) activeReviewTab = post.channels[0] || "Assets";
  route = "Post"; renderShell();
}
function renderPostEditor() {
  const post = findPost(selectedPostId); if (!post) { route = "Posts"; renderShell(); return; }
  const totalAssets = post.channelDrafts.reduce((sum, draft) => sum + draft.assets.length, 0); const readyAssets = post.channelDrafts.reduce((sum, draft) => sum + draft.assets.filter((asset) => asset.status === "ready" && asset.url).length, 0); const readiness = canSchedule(post);
  document.querySelector("#page").innerHTML = `<button class="back-link" id="backToPosts">‹ Back to posts</button><section class="editor-heading"><div><h1>${esc(post.title)}</h1><div class="header-meta">${pill(postStatus(post))}<span>${formatDate(post.date)} at ${esc(post.time || "–")}</span><span>${timezone}</span></div></div><div class="schedule-fields"><label><span>Date</span><input id="editPublishDate" type="date" value="${esc(post.date)}"></label><label><span>Time</span><input id="editPublishTime" type="time" value="${esc(post.time)}"></label><button class="button secondary" id="approveAll" ${post.channelDrafts.every((draft) => draft.status !== "Ready for Review") ? "disabled" : ""}>Approve all</button></div></section>
    <nav class="review-tabs editor-tabs" aria-label="Post editing sections">${post.channelDrafts.map((draft) => `<button class="${activeReviewTab === draft.channel ? "active" : ""}" data-review-tab="${draft.channel}" aria-label="${draft.channel}, ${draft.status}">${channelBadge(draft.channel)}<i class="tab-status ${statusClass(draft.status)}" title="${draft.status}"></i></button>`).join("")}<button class="${activeReviewTab === "Assets" ? "active" : ""}" data-review-tab="Assets"><span class="tab-asset-icon">▦</span><span>Assets</span><small>${readyAssets}/${totalAssets}</small></button></nav>
    <div class="editor-panels">${post.channelDrafts.map((draft) => editorSection(post, draft, activeReviewTab === draft.channel)).join("")}<section class="all-assets card ${activeReviewTab === "Assets" ? "" : "hidden"}" data-review-panel="Assets"><div class="card-heading"><div><h2>Assets</h2><p>${readyAssets} of ${totalAssets} ready across ${post.channelDrafts.length} channels.</p></div></div>${post.channelDrafts.map((draft) => `<div class="asset-group"><h4>${channelBadge(draft.channel)}</h4>${draft.assets.length ? `<div class="asset-grid compact-assets">${draft.assets.map((asset) => assetCard(post, draft, asset)).join("")}</div>` : `<p class="inline-note">${draft.format} does not require a creative asset.</p>`}</div>`).join("")}</section></div>
    <footer class="editor-footer"><div><strong id="editState">${readiness.ok ? "Ready to schedule" : "Workflow status"}</strong><small>${readiness.reason}</small></div><div class="footer-actions"><button class="button danger ghost" id="deletePost">Delete post</button><button class="button secondary hidden" id="savePostChanges">Save changes</button>${post.contentStatus === "Scheduled" ? '<button class="button secondary" id="publishPost">Mark published</button>' : ""}<button class="button primary" id="schedulePost" ${!readiness.ok || ["Scheduled", "Published"].includes(post.contentStatus) ? "disabled" : ""}>Schedule all approved</button></div></footer>`;
  bindPostEditor(post);
}
function editorSection(post, draft, active) {
  const copyFields = draft.channel === "Blog" ? `<label class="field"><span>Article title</span><input data-copy="title" data-channel="Blog" value="${esc(draft.title)}"></label><label class="field"><span>Summary</span><textarea rows="3" data-copy="summary" data-channel="Blog">${esc(draft.summary)}</textarea></label><label class="field"><span>Full article body</span><textarea class="article-body" rows="14" data-copy="body" data-channel="Blog">${esc(draft.body)}</textarea></label><div class="field-pair"><label class="field"><span>SEO title</span><input data-copy="seoTitle" data-channel="Blog" value="${esc(draft.seoTitle)}"></label><label class="field"><span>Slug</span><input data-copy="slug" data-channel="Blog" value="${esc(draft.slug)}"></label></div><label class="field"><span>Meta description</span><textarea rows="3" maxlength="180" data-copy="seoDescription" data-channel="Blog">${esc(draft.seoDescription)}</textarea></label><label class="field"><span>Website link</span><input type="url" data-copy="link" data-channel="Blog" value="${esc(draft.link)}" placeholder="https://"></label>` : `<label class="field"><span>Caption</span><textarea rows="8" data-copy="caption" data-channel="${draft.channel}">${esc(draft.caption)}</textarea></label><label class="field"><span>Hashtags</span><input data-copy="hashtags" data-channel="${draft.channel}" value="${esc(draft.hashtags)}"></label><label class="field"><span>Link</span><input type="url" data-copy="link" data-channel="${draft.channel}" value="${esc(draft.link)}" placeholder="https://"></label>`;
  const schedule = canScheduleChannel(post, draft.channel);
  return `<section class="editor-workspace ${active ? "" : "hidden"}" data-review-panel="${draft.channel}" data-review-channel="${draft.channel}"><div class="editor-column editor-copy"><div class="channel-review-heading"><div><h2>${channelBadge(draft.channel)}</h2><small>${esc(draft.category)} · ${esc(draft.format)}</small></div>${pill(draft.status)}</div>${copyFields}<div class="editing-actions"><button class="button secondary" data-regenerate-copy="${draft.channel}">Regenerate ${draft.channel === "Blog" ? "article" : "caption"}</button><button class="button secondary approve-channel" data-channel="${draft.channel}" ${draft.status !== "Ready for Review" || draft.assets.some((asset) => asset.status !== "ready") ? "disabled" : ""}>${draft.status === "Ready for Review" ? "Approve channel" : "Approved"}</button><button class="button primary schedule-channel" data-channel="${draft.channel}" ${!schedule.ok || ["Scheduled", "Published"].includes(draft.status) ? "disabled" : ""}>${draft.status === "Scheduled" ? "Scheduled" : "Schedule channel"}</button></div><small class="workflow-hint">${schedule.reason}</small></div><aside class="editor-column preview-column"><div class="preview-heading"><div><strong>${draft.channel} preview</strong><small>${esc(draft.category)} · ${esc(draft.format)}</small></div>${draft.assets.length ? `<button class="text-button" data-regenerate-creative="${draft.channel}">Regenerate creative</button>` : ""}</div>${platformPreview(draft)}${draft.assets.length > 1 ? `<div class="creative-strip">${draft.assets.map((asset, index) => `<button class="${(activeSlides[draft.channel] || 0) === index ? "active" : ""}" data-slide-index="${index}" data-channel="${draft.channel}" title="${esc(asset.role)}"><img src="${esc(asset.url)}" alt=""></button>`).join("")}</div>` : ""}<p class="asset-tab-hint">Use the Assets tab to replace, upload, download or delete individual files.</p></aside></section>`;
}
function platformPreview(draft) {
  const index = Math.min(activeSlides[draft.channel] || 0, Math.max(0, draft.assets.length - 1)); const asset = draft.assets[index]; const copy = draft.channel === "Blog" ? draft.summary : draft.caption;
  return `<div class="platform-preview ${draft.channel.toLowerCase()}"><div class="preview-account"><span class="channel-icon ${draft.channel.toLowerCase()}">${icons[draft.channel]}</span><div><strong>Webster Solutions</strong><small>${draft.channel}</small></div></div>${asset ? `<div class="preview-media"><img src="${esc(asset.url)}" alt="${esc(asset.role)}">${draft.assets.length > 1 ? `<button data-slide="prev" data-channel="${draft.channel}" aria-label="Previous slide">‹</button><button data-slide="next" data-channel="${draft.channel}" aria-label="Next slide">›</button><small>${index + 1}/${draft.assets.length}</small>` : ""}</div>` : ""}<p>${esc(copy)}</p>${draft.hashtags ? `<span>${esc(draft.hashtags)}</span>` : ""}</div>`;
}
function assetCard(post, draft, asset, actions = true) {
  return `<article class="asset-card" data-asset-id="${asset.id}"><div class="asset-preview" style="aspect-ratio:${asset.width}/${asset.height}">${asset.url ? `<img src="${esc(asset.url)}" alt="${esc(asset.role)}">` : '<span>Asset missing</span>'}</div><div class="asset-info"><div><strong>${esc(asset.role)}</strong><small>${asset.width} × ${asset.height}px</small></div>${pill(asset.status === "ready" ? "Ready" : "Missing")}</div>${actions ? `<div class="asset-actions"><button data-asset-action="replace" data-channel="${draft.channel}" data-asset="${asset.id}">Replace</button><button data-asset-action="regenerate" data-channel="${draft.channel}" data-asset="${asset.id}">Regenerate</button><label>Upload<input type="file" accept="image/*,application/pdf" data-upload data-channel="${draft.channel}" data-asset="${asset.id}"></label><a href="${esc(asset.url || "#")}" download="${esc(asset.name)}" class="${asset.url ? "" : "disabled"}">Download</a><button class="danger" data-asset-action="delete" data-channel="${draft.channel}" data-asset="${asset.id}">Delete</button></div>` : ""}</article>`;
}
function bindPostEditor(post) {
  const saveEdits = () => { const changes = {}; document.querySelectorAll("[data-copy]").forEach((input) => { const draft = post.channelDrafts.find((item) => item.channel === input.dataset.channel); const value = input.value.trim(); if (value !== String(draft?.[input.dataset.copy] || "")) (changes[input.dataset.channel] ||= {})[input.dataset.copy] = value; }); Object.entries(changes).forEach(([channel, values]) => updateDraft(post.id, channel, values)); postDirty = false; return true; };
  const saveAndRefresh = (message = "Draft changes saved.") => { if (postDirty) saveEdits(); updatePostSchedule(post.id, document.querySelector("#editPublishDate").value, document.querySelector("#editPublishTime").value); toast(message); renderPostEditor(); };
  document.querySelector("#backToPosts").addEventListener("click", () => navigate("Posts"));
  document.querySelectorAll("[data-review-tab]").forEach((button) => button.addEventListener("click", () => { activeReviewTab = button.dataset.reviewTab; document.querySelectorAll("[data-review-tab]").forEach((tab) => tab.classList.toggle("active", tab === button)); document.querySelectorAll("[data-review-panel]").forEach((panel) => panel.classList.toggle("hidden", panel.dataset.reviewPanel !== activeReviewTab)); }));
  document.querySelectorAll("[data-copy], #editPublishDate, #editPublishTime").forEach((input) => input.addEventListener("input", () => { postDirty = true; document.querySelector("#savePostChanges").classList.remove("hidden"); document.querySelector("#editState").textContent = "Unsaved edits"; }));
  document.querySelector("#savePostChanges")?.addEventListener("click", () => saveAndRefresh());
  document.querySelectorAll("[data-regenerate-copy]").forEach((button) => button.addEventListener("click", () => { if (postDirty) saveEdits(); regenerateDraft(post.id, button.dataset.regenerateCopy); toast("Content regenerated using brand guidelines."); renderPostEditor(); }));
  document.querySelectorAll(".approve-channel").forEach((button) => button.addEventListener("click", () => { if (postDirty) saveEdits(); approveChannel(post.id, button.dataset.channel); toast(`${button.dataset.channel} approved.`); renderPostEditor(); }));
  document.querySelector("#approveAll")?.addEventListener("click", () => { if (postDirty) saveEdits(); approveAll(post.id); toast("All asset-ready channels approved."); renderPostEditor(); });
  document.querySelectorAll('[data-asset-action="regenerate"]').forEach((button) => button.addEventListener("click", () => { if (postDirty) saveEdits(); regenerateAsset(post.id, button.dataset.channel, button.dataset.asset); toast("Creative regenerated."); renderPostEditor(); }));
  document.querySelectorAll("[data-regenerate-creative]").forEach((button) => button.addEventListener("click", () => { if (postDirty) saveEdits(); const draft = post.channelDrafts.find((item) => item.channel === button.dataset.regenerateCreative); draft.assets.forEach((asset) => regenerateAsset(post.id, draft.channel, asset.id)); toast(`${draft.channel} creatives regenerated.`); renderPostEditor(); }));
  document.querySelectorAll('[data-asset-action="replace"]').forEach((button) => button.addEventListener("click", () => button.closest(".asset-card").querySelector("[data-upload]").click()));
  document.querySelectorAll('[data-asset-action="delete"]').forEach((button) => button.addEventListener("click", () => { if (!confirm("Delete this asset?")) return; deleteAsset(post.id, button.dataset.channel, button.dataset.asset); toast("Asset deleted."); renderPostEditor(); }));
  document.querySelectorAll("[data-upload]").forEach((input) => input.addEventListener("change", () => {
    const file = input.files[0]; if (!file) return; const reader = new FileReader();
    reader.onload = () => { if (postDirty) saveEdits(); updateAsset(post.id, input.dataset.channel, input.dataset.asset, { url: reader.result, name: file.name, status: "ready" }); toast("Asset uploaded."); renderPostEditor(); }; reader.readAsDataURL(file);
  }));
  document.querySelectorAll("[data-slide]").forEach((button) => button.addEventListener("click", () => { const draft = post.channelDrafts.find((item) => item.channel === button.dataset.channel); const current = activeSlides[draft.channel] || 0; activeSlides[draft.channel] = button.dataset.slide === "next" ? (current + 1) % draft.assets.length : (current - 1 + draft.assets.length) % draft.assets.length; renderPostEditor(); }));
  document.querySelectorAll("[data-slide-index]").forEach((button) => button.addEventListener("click", () => { activeSlides[button.dataset.channel] = Number(button.dataset.slideIndex); renderPostEditor(); }));
  document.querySelectorAll(".schedule-channel").forEach((button) => button.addEventListener("click", () => { if (postDirty) saveAndRefresh("Changes saved before scheduling."); const result = scheduleChannel(post.id, button.dataset.channel); if (!result.ok) return toast(result.reason, "error"); toast(`${button.dataset.channel} scheduled.`); renderPostEditor(); }));
  document.querySelector("#schedulePost")?.addEventListener("click", () => { if (postDirty) saveAndRefresh(); const result = schedulePost(post.id); if (!result.ok) return toast(result.reason, "error"); toast("All approved channels scheduled."); renderPostEditor(); });
  document.querySelector("#publishPost")?.addEventListener("click", () => { publishPost(post.id); toast("Post marked as published."); renderPostEditor(); });
  document.querySelector("#deletePost")?.addEventListener("click", () => { if (!confirm(`Delete “${post.title}”? This cannot be undone.`)) return; deletePost(post.id); postDirty = false; route = "Posts"; renderShell(); toast("Post deleted."); });
}
function bindPostOpen() {
  document.querySelectorAll("[data-open-post]:not([data-bound])").forEach((button) => { button.dataset.bound = "true"; button.addEventListener("click", () => { closeModal(true); openPost(button.dataset.openPost); }); });
  document.querySelectorAll("[data-quick]:not([data-bound])").forEach((button) => { button.dataset.bound = "true"; button.addEventListener("click", () => {
    const { quick, id } = button.dataset;
    if (quick === "edit" || quick === "reschedule") { openPost(id); if (quick === "reschedule") setTimeout(() => document.querySelector("#editPublishDate")?.focus(), 0); }
    if (quick === "duplicate") { const copy = duplicatePost(id); toast("Post duplicated as a new review draft."); openPost(copy.id); }
    if (quick === "delete" && confirm("Delete this post? This cannot be undone.")) { deletePost(id); renderRoute(); toast("Post deleted."); }
  }); });
}
function bindCommon() {
  document.querySelectorAll("[data-open-generator]").forEach((button) => button.addEventListener("click", () => { closeModal(); openGenerator(); }));
  document.querySelectorAll("[data-route-link]").forEach((button) => button.addEventListener("click", () => navigate(button.dataset.routeLink)));
  document.querySelectorAll("[data-metric-status]").forEach((button) => button.addEventListener("click", () => { clearFilters(); filters.status = button.dataset.metricStatus; route = "Posts"; renderShell(); }));
  bindPostOpen();
}
document.addEventListener("keydown", (event) => { if (event.key === "Escape" && !overlay.classList.contains("hidden")) closeModal(); });
window.addEventListener("beforeunload", (event) => { if (!postDirty) return; event.preventDefault(); event.returnValue = ""; });
async function initialize() {
  localStorage.removeItem("webster.wave.session.v1"); app.innerHTML = `<section class="login-shell"><div class="login-card login-loading" role="status"><img src="/brand/wave-momentum-mark.svg" alt=""><p>Checking administrator session…</p></div></section>`;
  try { const session = await apiRequest("/api/session", { redirectOnAuth: false }); currentUser = session.user; state.profile.email = currentUser.email; save(); renderShell(); }
  catch { renderLogin(); }
}
initialize();
