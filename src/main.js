import "./social.css";
import { LAST_CHANNELS_KEY, MARKETING_CHANNELS, SESSION_KEY } from "./config.js";
import { approveAll, approveChannel, canSchedule, createBackup, createPost, deletePost, findPost, publishPost, restoreBackup, save, schedulePost, state, updateAsset, updateDraft, updatePost } from "./store.js";

const app = document.querySelector("#app");
const overlay = document.querySelector("#overlay");
const icons = { LinkedIn: "in", Instagram: "◎", Facebook: "f", X: "𝕏" };
const examples = ["Why your WooCommerce checkout loses sales", "Three ways consistent content builds customer trust", "What growing businesses should automate first"];
let route = "Overview";
let selectedPostId = "";
let calendarCursor = new Date();
let generator = null;
let toastTimer;
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const localDate = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const formatDate = (value, options = {}) => value ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", ...options }).format(new Date(`${value}T12:00:00`)) : "Not set";
const futureDefault = () => { const date = new Date(); date.setDate(date.getDate() + 1); return localDate(date); };
const isPast = (post) => Boolean(post.date && post.time && new Date(`${post.date}T${post.time}`) < new Date());
const statusClass = (status) => status.toLowerCase().replace(/\s+/g, "-");

function channelBadge(channel) { return `<span class="channel-icon ${channel.toLowerCase()}">${icons[channel]}</span><span>${channel}</span>`; }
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
function renderLogin() {
  app.innerHTML = `<section class="login-shell"><div class="login-card"><img src="/brand/wave-momentum-mark.svg" alt=""><p class="eyebrow">Webster Solutions</p><h1>Welcome to wave</h1><p>Plan, review and publish social content in one focused workspace.</p><form id="loginForm"><label class="field"><span>Your name</span><input id="loginName" value="${esc(state.profile.name)}" autocomplete="name" required></label><button class="button primary" type="submit">Continue</button></form></div></section>`;
  document.querySelector("#loginForm").addEventListener("submit", (event) => {
    event.preventDefault(); state.profile.name = document.querySelector("#loginName").value.trim() || "Vishal"; save(); localStorage.setItem(SESSION_KEY, "active"); renderShell();
  });
}
function renderShell() {
  app.innerHTML = `<div class="app-shell">
    <aside class="sidebar" id="sidebar"><div class="brand"><img src="/brand/wave-momentum-mark-light.svg" alt=""><strong>wave</strong></div>
      <nav class="side-nav" aria-label="Main navigation">${["Overview", "Posts", "Calendar", "Settings"].map((name) => `<button data-route="${name}" aria-label="${name}" title="${name}" class="${route === name ? "active" : ""}">${routeIcon(name)}<span>${name}</span></button>`).join("")}</nav>
      <div class="profile-mini"><span>${esc((state.profile.name || "V")[0])}</span><div><strong>${esc(state.profile.name)}</strong><small>Social Media Manager</small></div></div>
    </aside>
    <div class="workspace"><header class="topbar"><button class="icon-button menu-button" id="menuButton" aria-label="Open navigation">☰</button><div><small>Social publishing</small><strong>${route}</strong></div><button class="button primary compact" data-open-generator aria-label="Generate posts">+ <span>Generate posts</span></button></header><main class="page" id="page"></main></div>
  </div>`;
  document.querySelectorAll("[data-route]").forEach((button) => button.addEventListener("click", () => { route = button.dataset.route; closeMobileNav(); renderShell(); }));
  document.querySelectorAll("[data-open-generator]").forEach((button) => button.addEventListener("click", openGenerator));
  document.querySelector("#menuButton").addEventListener("click", () => document.querySelector("#sidebar").classList.toggle("mobile-open"));
  renderRoute();
}
function closeMobileNav() { document.querySelector("#sidebar")?.classList.remove("mobile-open"); }
function renderRoute() {
  if (route === "Overview") renderOverview();
  if (route === "Posts") renderPosts();
  if (route === "Calendar") renderCalendar();
  if (route === "Settings") renderSettings();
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
    ["Waiting for review", posts.filter((post) => post.contentStatus === "Ready for Review").length],
    ["Approved", posts.filter((post) => post.contentStatus === "Approved").length],
    ["Scheduled this week", posts.filter((post) => post.contentStatus === "Scheduled" && new Date(`${post.date}T${post.time || "00:00"}`) >= weekStart && new Date(`${post.date}T${post.time || "00:00"}`) < weekEnd).length],
    ["Published this month", posts.filter((post) => post.contentStatus === "Published" && new Date(`${post.date}T12:00:00`).getMonth() === month && new Date(`${post.date}T12:00:00`).getFullYear() === year).length],
  ];
  const scheduled = posts.filter((post) => post.contentStatus === "Scheduled" && !isPast(post)).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)).slice(0, 5);
  const attention = posts.flatMap((post) => attentionFor(post).map((reason) => ({ post, reason }))).slice(0, 8);
  const byChannel = MARKETING_CHANNELS.map((channel) => [channel, posts.filter((post) => post.channels.includes(channel)).length]);
  const maxChannel = Math.max(1, ...byChannel.map(([, count]) => count));
  document.querySelector("#page").innerHTML = `<div class="page-heading"><div><p class="eyebrow">Publishing overview</p><h1>Good ${new Date().getHours() < 12 ? "morning" : "afternoon"}, ${esc(state.profile.name.split(" ")[0])}</h1><p>See what is ready, what is scheduled and what needs attention.</p></div><button class="button primary" data-open-generator>+ Generate posts</button></div>
    <section class="metric-grid">${counts.map(([label, count]) => `<article class="metric-card"><span>${label}</span><strong>${count}</strong></article>`).join("")}</section>
    <div class="overview-grid"><section class="card"><div class="card-heading"><div><p class="eyebrow">Coming up</p><h2>Next 5 scheduled posts</h2></div><button class="text-button" data-route-link="Calendar">View calendar</button></div>
      ${scheduled.length ? `<div class="list">${scheduled.map((post) => postRow(post)).join("")}</div>` : emptyState("Nothing scheduled yet", "Approved posts will appear here once they are scheduled.", "Generate a post")}</section>
      <section class="card"><div class="card-heading"><div><p class="eyebrow">Action queue</p><h2>Needs attention</h2></div></div>
      ${attention.length ? `<div class="attention-list">${attention.map(({ post, reason }) => `<button data-open-post="${post.id}"><span class="warning-dot">!</span><span><strong>${esc(post.title)}</strong><small>${reason}</small></span><b>›</b></button>`).join("")}</div>` : `<div class="success-state"><span>✓</span><div><strong>Everything is on track</strong><p>No missing assets, approvals or past dates.</p></div></div>`}</section>
    </div>
    <section class="card"><div class="card-heading"><div><p class="eyebrow">Channel mix</p><h2>Posts per channel</h2></div></div><div class="channel-bars">${byChannel.map(([channel, count]) => `<div><span class="bar-label">${channelBadge(channel)}<b>${count}</b></span><span class="bar-track"><i style="width:${(count / maxChannel) * 100}%"></i></span></div>`).join("")}</div></section>`;
  bindCommon();
}
function postRow(post) {
  return `<button class="post-row" data-open-post="${post.id}"><span class="date-tile"><b>${post.date ? new Date(`${post.date}T12:00:00`).getDate() : "–"}</b><small>${post.date ? new Intl.DateTimeFormat("en", { month: "short" }).format(new Date(`${post.date}T12:00:00`)) : "Date"}</small></span><span class="post-row-main"><strong>${esc(post.title)}</strong><small>${esc(post.channels.join(" · "))}</small></span><span class="post-row-meta"><small>${esc(post.time || "No time")}</small>${pill(post.contentStatus)}</span></button>`;
}
function emptyState(title, copy, action = "") {
  return `<div class="empty-state"><span>✦</span><h3>${title}</h3><p>${copy}</p>${action ? `<button class="button secondary" data-open-generator>${action}</button>` : ""}</div>`;
}
function renderPosts() {
  const posts = [...state.activities].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  document.querySelector("#page").innerHTML = `<div class="page-heading"><div><p class="eyebrow">Content studio</p><h1>Posts</h1><p>Review, approve and schedule every channel from one place.</p></div><button class="button primary" data-open-generator>+ Generate posts</button></div>
    <div class="filter-bar"><label class="search-field"><span class="sr-only">Search posts</span><input id="postSearch" placeholder="Search posts"></label><div class="filter-chips"><button class="chip active" data-filter="All">All</button>${["Ready for Review", "Approved", "Scheduled", "Published"].map((status) => `<button class="chip" data-filter="${status}">${status}</button>`).join("")}</div></div>
    <section class="card posts-card" id="postsList">${posts.length ? posts.map(postRow).join("") : emptyState("No posts yet", "Generate your first social post to start the workflow.", "Generate posts")}</section>`;
  let filter = "All";
  const update = () => {
    const query = document.querySelector("#postSearch").value.toLowerCase();
    const filtered = posts.filter((post) => (filter === "All" || post.contentStatus === filter) && post.title.toLowerCase().includes(query));
    document.querySelector("#postsList").innerHTML = filtered.length ? filtered.map(postRow).join("") : emptyState("No matching posts", "Try another search or status filter.");
    bindPostOpen();
  };
  document.querySelector("#postSearch").addEventListener("input", update);
  document.querySelectorAll("[data-filter]").forEach((button) => button.addEventListener("click", () => {
    filter = button.dataset.filter; document.querySelectorAll("[data-filter]").forEach((item) => item.classList.toggle("active", item === button)); update();
  }));
  bindCommon();
}
function renderCalendar() {
  const year = calendarCursor.getFullYear(); const month = calendarCursor.getMonth();
  const first = new Date(year, month, 1); const start = new Date(year, month, 1 - ((first.getDay() + 6) % 7));
  const cells = Array.from({ length: 42 }, (_, index) => { const date = new Date(start); date.setDate(start.getDate() + index); return date; });
  document.querySelector("#page").innerHTML = `<div class="page-heading"><div><p class="eyebrow">Publishing calendar</p><h1>Calendar</h1><p>See publishing volume without crowded calendar cells.</p></div><button class="button primary" data-open-generator>+ Generate posts</button></div>
    <section class="card calendar-card"><div class="calendar-toolbar"><button class="icon-button" data-month="-1" aria-label="Previous month">‹</button><h2>${new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(first)}</h2><button class="icon-button" data-month="1" aria-label="Next month">›</button></div>
    <div class="calendar-weekdays">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => `<span>${day}</span>`).join("")}</div>
    <div class="calendar-grid">${cells.map((date) => {
      const key = localDate(date); const dayPosts = state.activities.filter((post) => post.date === key);
      return `<button class="calendar-cell ${date.getMonth() !== month ? "outside" : ""} ${key === localDate() ? "today" : ""}" data-day="${key}"><span>${date.getDate()}</span>${dayPosts.length ? `<b aria-label="${dayPosts.length} posts">${dayPosts.length}</b>` : ""}</button>`;
    }).join("")}</div></section>`;
  document.querySelectorAll("[data-month]").forEach((button) => button.addEventListener("click", () => { calendarCursor = new Date(year, month + Number(button.dataset.month), 1); renderCalendar(); }));
  document.querySelectorAll("[data-day]").forEach((button) => button.addEventListener("click", () => openDay(button.dataset.day)));
  bindCommon();
}
function openDay(date) {
  const posts = state.activities.filter((post) => post.date === date);
  showModal(`<div class="modal-header"><div><p class="eyebrow">Publishing day</p><h2>${formatDate(date)}</h2></div><button class="icon-button" data-close aria-label="Close">×</button></div><div class="modal-body">${posts.length ? `<div class="list">${posts.map(postRow).join("")}</div>` : emptyState("No posts on this day", "Choose another date or generate a new post.", "Generate a post")}</div>`, "modal small");
  bindCommon();
}
function renderSettings() {
  document.querySelector("#page").innerHTML = `<div class="page-heading"><div><p class="eyebrow">Workspace</p><h1>Settings</h1><p>Manage your profile, publishing connections, notifications and data.</p></div></div>
    <div class="settings-layout"><nav class="settings-nav" aria-label="Settings sections">${["My Profile", "Integrations", "Notifications", "Data Management"].map((name, index) => `<button data-setting="${index}" class="${index === 0 ? "active" : ""}">${name}</button>`).join("")}</nav><section class="card settings-panel" id="settingsPanel"></section></div>`;
  const renderSection = (index) => {
    const panel = document.querySelector("#settingsPanel");
    if (index === 0) panel.innerHTML = `<div class="card-heading"><div><p class="eyebrow">Account</p><h2>My Profile</h2></div></div><form id="profileForm" class="form-stack"><label class="field"><span>Name</span><input name="name" value="${esc(state.profile.name)}" required></label><label class="field"><span>Email</span><input name="email" type="email" value="${esc(state.profile.email)}" placeholder="you@company.com"></label><label class="field"><span>Role</span><input value="Social Media Manager" disabled></label><button class="button primary" type="submit">Save profile</button></form>`;
    if (index === 1) panel.innerHTML = `<div class="card-heading"><div><p class="eyebrow">Channels</p><h2>Integrations</h2></div></div><div class="integration-list">${MARKETING_CHANNELS.map((channel) => `<div><span>${channelBadge(channel)}</span><span class="status-pill warning">Not connected</span><button class="button secondary" disabled>Connect</button></div>`).join("")}</div><p class="inline-note">Publishing integrations are ready for provider credentials when available.</p>`;
    if (index === 2) panel.innerHTML = `<div class="card-heading"><div><p class="eyebrow">Updates</p><h2>Notifications</h2></div></div><div class="toggle-list"><label><span><strong>Review reminders</strong><small>Get notified when drafts are waiting for approval.</small></span><input type="checkbox" data-notification="notificationReviews" ${state.settings.notificationReviews ? "checked" : ""}></label><label><span><strong>Publishing reminders</strong><small>Get notified before scheduled posts publish.</small></span><input type="checkbox" data-notification="notificationPublishing" ${state.settings.notificationPublishing ? "checked" : ""}></label></div>`;
    if (index === 3) panel.innerHTML = `<div class="card-heading"><div><p class="eyebrow">Portability</p><h2>Data Management</h2></div></div><div class="data-actions"><div><strong>Export a backup</strong><p>Download your posts and settings as a JSON file.</p><button class="button secondary" id="exportData">Download backup</button></div><div><strong>Restore a backup</strong><p>Import a backup previously exported from wave.</p><label class="button secondary file-button">Choose backup<input id="restoreData" type="file" accept="application/json"></label></div></div>`;
    bindSettings(index);
  };
  document.querySelectorAll("[data-setting]").forEach((button) => button.addEventListener("click", () => {
    document.querySelectorAll("[data-setting]").forEach((item) => item.classList.toggle("active", item === button)); renderSection(Number(button.dataset.setting));
  }));
  renderSection(0);
}
function bindSettings(index) {
  document.querySelector("#profileForm")?.addEventListener("submit", (event) => { event.preventDefault(); const data = new FormData(event.currentTarget); state.profile.name = cleanValue(data.get("name")); state.profile.email = cleanValue(data.get("email")); save(); toast("Profile saved."); renderShell(); });
  document.querySelectorAll("[data-notification]").forEach((input) => input.addEventListener("change", () => { state.settings[input.dataset.notification] = input.checked; save(); toast("Notification preferences saved."); }));
  document.querySelector("#exportData")?.addEventListener("click", () => {
    const blob = new Blob([createBackup()], { type: "application/json" }); const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = `wave-backup-${localDate()}.json`; link.click(); URL.revokeObjectURL(link.href); toast("Backup downloaded.");
  });
  document.querySelector("#restoreData")?.addEventListener("change", async (event) => { try { restoreBackup(await event.target.files[0].text()); toast("Backup restored."); renderShell(); } catch { toast("That backup could not be restored.", "error"); } });
}
const cleanValue = (value) => String(value || "").trim();
function rememberedChannels() {
  try { const saved = JSON.parse(localStorage.getItem(LAST_CHANNELS_KEY) || "[]"); return saved.filter((channel) => MARKETING_CHANNELS.includes(channel)); } catch { return []; }
}
function openGenerator() {
  generator = { step: 1, topic: "", channels: rememberedChannels(), date: futureDefault(), time: "10:00", extraInstructions: "", links: "", files: [] };
  renderGenerator();
}
function renderGenerator() {
  const validIdea = generator.topic.trim().length >= 15 && generator.channels.length;
  const minDate = localDate();
  const timingValid = generator.date && generator.time && new Date(`${generator.date}T${generator.time}`) > new Date();
  const html = `<div class="modal-header"><div><p class="eyebrow">Generate content</p><h2>${generator.step === 1 ? "Idea" : "Timing & details"}</h2><p>Step ${generator.step} of 2</p></div><button class="icon-button" data-close aria-label="Close">×</button></div>
    <div class="step-track"><i class="complete"></i><i class="${generator.step === 2 ? "complete" : ""}"></i></div>
    <div class="modal-body generator-body">${generator.step === 1 ? `
      <label class="field"><span>Topic</span><textarea id="postTopic" rows="4" placeholder="e.g. Why your WooCommerce checkout loses sales">${esc(generator.topic)}</textarea><small id="topicHint" class="${generator.topic && generator.topic.trim().length < 15 ? "error-text" : ""}">${generator.topic.trim().length < 15 ? `${15 - generator.topic.trim().length} more characters will help us create a stronger draft.` : "That gives us enough detail to work with."}</small></label>
      <div class="examples"><span>Try an example</span>${examples.map((example) => `<button type="button" data-example="${esc(example)}">${esc(example)}</button>`).join("")}</div>
      <fieldset class="field"><legend>Channels</legend><div class="field-row"><small>Choose at least one channel.</small><button class="text-button" id="selectAll" type="button">Select all</button></div><div class="channel-chips">${MARKETING_CHANNELS.map((channel) => `<button type="button" class="channel-chip ${generator.channels.includes(channel) ? "selected" : ""}" data-channel="${channel}" aria-pressed="${generator.channels.includes(channel)}">${channelBadge(channel)}</button>`).join("")}</div><small id="channelHint">${generator.channels.length ? `${generator.channels.length} selected` : "Select at least one channel to continue."}</small></fieldset>
      ` : `
      <div class="field-pair"><label class="field"><span>Publish date</span><input id="publishDate" type="date" min="${minDate}" value="${generator.date}"></label><label class="field"><span>Publish time</span><input id="publishTime" type="time" value="${generator.time}"></label></div><p id="timingHint" class="${timingValid ? "hint" : "error-text"}">${timingValid ? "Publishing time is in the future." : "Choose a date and time in the future."}</p>
      <label class="field"><span>Extra instructions <small>Optional</small></span><textarea id="extraInstructions" rows="3" placeholder="Tone, audience, call to action…">${esc(generator.extraInstructions)}</textarea></label>
      <label class="field"><span>Reference links <small>Optional, one per line</small></span><textarea id="referenceLinks" rows="3" placeholder="https://example.com">${esc(generator.links)}</textarea></label>
      <label class="field"><span>Reference files <small>Optional</small></span><input id="referenceFiles" type="file" multiple><small>${generator.files.length ? `${generator.files.length} file(s) selected` : "Add briefs, images or source documents."}</small></label>`}</div>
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
      button.classList.toggle("selected"); button.setAttribute("aria-pressed", generator.channels.includes(channel)); syncGeneratorStep1();
    }));
    document.querySelector("#selectAll").addEventListener("click", () => { generator.topic = document.querySelector("#postTopic").value; generator.channels = [...MARKETING_CHANNELS]; renderGenerator(); });
  } else {
    const sync = () => {
      generator.date = document.querySelector("#publishDate").value; generator.time = document.querySelector("#publishTime").value;
      generator.extraInstructions = document.querySelector("#extraInstructions").value; generator.links = document.querySelector("#referenceLinks").value;
      const valid = generator.date && generator.time && new Date(`${generator.date}T${generator.time}`) > new Date();
      document.querySelector("#timingHint").textContent = valid ? "Publishing time is in the future." : "Choose a date and time in the future.";
      document.querySelector("#timingHint").className = valid ? "hint" : "error-text"; document.querySelector("#generatorNext").disabled = !valid;
    };
    ["publishDate", "publishTime", "extraInstructions", "referenceLinks"].forEach((id) => document.querySelector(`#${id}`).addEventListener("input", sync));
    document.querySelector("#referenceFiles").addEventListener("change", (event) => { generator.files = [...event.target.files].map((file) => ({ name: file.name, size: file.size, type: file.type })); });
    document.querySelector("#generatorBack").addEventListener("click", () => { sync(); generator.step = 1; renderGenerator(); });
  }
  document.querySelector("#generatorNext").addEventListener("click", async () => {
    if (generator.step === 1) { generator.topic = document.querySelector("#postTopic").value; localStorage.setItem(LAST_CHANNELS_KEY, JSON.stringify(generator.channels)); generator.step = 2; renderGenerator(); return; }
    const button = document.querySelector("#generatorNext"); button.disabled = true; button.textContent = "Generating drafts…";
    await new Promise((resolve) => setTimeout(resolve, 350));
    const post = createPost({ topic: generator.topic, channels: generator.channels, date: generator.date, time: generator.time, extraInstructions: generator.extraInstructions, referenceLinks: generator.links.split("\n").map(cleanValue).filter(Boolean), referenceFiles: generator.files });
    closeModal(); route = "Posts"; renderShell(); openPost(post.id); toast("Drafts generated and ready for review.");
  });
}
function showModal(content, className = "modal") {
  overlay.className = "overlay"; overlay.innerHTML = `<section class="${className}" role="dialog" aria-modal="true">${content}</section>`;
  overlay.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", closeModal));
  overlay.onclick = (event) => { if (event.target === overlay) closeModal(); };
}
function closeModal() { overlay.className = "overlay hidden"; overlay.innerHTML = ""; }
function openPost(id) {
  selectedPostId = id; const post = findPost(id); if (!post) return;
  const readiness = canSchedule(post);
  const totalAssets = post.channelDrafts.reduce((sum, draft) => sum + draft.assets.length, 0);
  const readyAssets = post.channelDrafts.reduce((sum, draft) => sum + draft.assets.filter((asset) => asset.status === "ready" && asset.url).length, 0);
  const content = `<div class="drawer-header"><div><p class="eyebrow">Post detail</p><h2>${esc(post.title)}</h2><div class="header-meta">${pill(post.contentStatus)}<span>${formatDate(post.date)} at ${esc(post.time || "–")}</span></div></div><button class="icon-button" data-close aria-label="Close">×</button></div>
    <div class="drawer-body"><section class="review-intro"><div><h3>Channel review</h3><p>Review copy and every correctly sized asset before approval.</p></div><button class="button secondary" id="approveAll" ${post.channelDrafts.every((draft) => draft.status !== "Ready for Review") ? "disabled" : ""}>Approve all</button></section>
    <div class="review-sections">${post.channelDrafts.map((draft) => reviewSection(post, draft)).join("")}</div>
    <section class="all-assets"><div class="card-heading"><div><p class="eyebrow">Asset library</p><h3>All assets</h3><p>${readyAssets} of ${totalAssets} assets ready across ${post.channelDrafts.length} channels</p></div></div>
      ${post.channelDrafts.map((draft) => `<div class="asset-group"><h4>${channelBadge(draft.channel)}</h4><div class="asset-grid compact-assets">${draft.assets.map((asset) => assetCard(post, draft, asset, false)).join("")}</div></div>`).join("")}</section>
    </div>
    <div class="drawer-footer"><div><strong>${readiness.ok ? "Ready to schedule" : "Scheduling blocked"}</strong><small>${readiness.reason}</small></div><div class="footer-actions"><button class="button danger ghost" id="deletePost">Delete</button>${post.contentStatus === "Scheduled" ? '<button class="button secondary" id="publishPost">Mark published</button>' : ""}<button class="button primary" id="schedulePost" ${!readiness.ok || post.contentStatus === "Scheduled" || post.contentStatus === "Published" ? "disabled" : ""}>Schedule</button></div></div>`;
  showModal(content, "drawer");
  bindReview(post);
}
function reviewSection(post, draft) {
  return `<section class="channel-review" data-review-channel="${draft.channel}"><div class="channel-review-heading"><h3>${channelBadge(draft.channel)}</h3>${pill(draft.status)}</div>
    <label class="field"><span>Final caption</span><textarea rows="5" data-copy="caption" data-channel="${draft.channel}">${esc(draft.caption)}</textarea></label>
    <div class="field-pair"><label class="field"><span>Hashtags</span><input data-copy="hashtags" data-channel="${draft.channel}" value="${esc(draft.hashtags)}"></label><label class="field"><span>Link</span><input type="url" data-copy="link" data-channel="${draft.channel}" value="${esc(draft.link)}" placeholder="https://"></label></div>
    <div class="section-heading"><div><h4>Assets</h4><p>${draft.assets.length} correctly sized ${draft.assets.length === 1 ? "asset" : "assets"}</p></div></div><div class="asset-grid">${draft.assets.map((asset) => assetCard(post, draft, asset)).join("")}</div>
    <div class="channel-actions"><span>${draft.status === "Ready for Review" ? "Check copy and assets, then approve." : "This channel is approved."}</span><button class="button secondary approve-channel" data-channel="${draft.channel}" ${draft.status !== "Ready for Review" || draft.assets.some((asset) => asset.status !== "ready") ? "disabled" : ""}>${draft.status === "Ready for Review" ? "Approve channel" : "Approved"}</button></div></section>`;
}
function assetCard(post, draft, asset, actions = true) {
  return `<article class="asset-card" data-asset-id="${asset.id}"><div class="asset-preview" style="aspect-ratio:${asset.width}/${asset.height}">${asset.url ? `<img src="${esc(asset.url)}" alt="">` : '<span>Asset missing</span>'}</div><div class="asset-info"><div><strong>${esc(asset.role)}</strong><small>${asset.width} × ${asset.height}px</small></div>${pill(asset.status === "ready" ? "Ready" : "Missing")}</div>${actions ? `<div class="asset-actions"><button data-asset-action="replace" data-channel="${draft.channel}" data-asset="${asset.id}">Replace</button><button data-asset-action="regenerate" data-channel="${draft.channel}" data-asset="${asset.id}">Regenerate</button><label>Upload<input type="file" accept="image/*,application/pdf" data-upload data-channel="${draft.channel}" data-asset="${asset.id}"></label><a href="${esc(asset.url || "#")}" download="${esc(asset.name)}" class="${asset.url ? "" : "disabled"}">Download</a></div>` : ""}</article>`;
}
function bindReview(post) {
  document.querySelectorAll("[data-copy]").forEach((input) => input.addEventListener("change", () => { updateDraft(post.id, input.dataset.channel, { [input.dataset.copy]: input.value.trim() }); toast("Draft changes saved."); }));
  document.querySelectorAll(".approve-channel").forEach((button) => button.addEventListener("click", () => { approveChannel(post.id, button.dataset.channel); toast(`${button.dataset.channel} approved.`); openPost(post.id); }));
  document.querySelector("#approveAll")?.addEventListener("click", () => { approveAll(post.id); toast("All asset-ready channels approved."); openPost(post.id); });
  document.querySelectorAll('[data-asset-action="regenerate"]').forEach((button) => button.addEventListener("click", () => { updateAsset(post.id, button.dataset.channel, button.dataset.asset, { url: `/demo-ai/${Math.random() > .5 ? "team-culture-reel-cover.jpg" : "consistency-carousel-cover.jpg"}`, status: "ready" }); toast("Asset regenerated."); openPost(post.id); }));
  document.querySelectorAll('[data-asset-action="replace"]').forEach((button) => button.addEventListener("click", () => button.closest(".asset-card").querySelector("[data-upload]").click()));
  document.querySelectorAll("[data-upload]").forEach((input) => input.addEventListener("change", () => {
    const file = input.files[0]; if (!file) return; const reader = new FileReader();
    reader.onload = () => { updateAsset(post.id, input.dataset.channel, input.dataset.asset, { url: reader.result, name: file.name, status: "ready" }); toast("Asset uploaded."); openPost(post.id); }; reader.readAsDataURL(file);
  }));
  document.querySelector("#schedulePost")?.addEventListener("click", () => { const result = schedulePost(post.id); if (!result.ok) return toast(result.reason, "error"); toast("Post scheduled successfully."); openPost(post.id); });
  document.querySelector("#publishPost")?.addEventListener("click", () => { publishPost(post.id); toast("Post marked as published."); openPost(post.id); });
  document.querySelector("#deletePost")?.addEventListener("click", () => { if (!confirm("Delete this post? This cannot be undone.")) return; deletePost(post.id); closeModal(); renderRoute(); toast("Post deleted."); });
}
function bindPostOpen() { document.querySelectorAll("[data-open-post]").forEach((button) => button.addEventListener("click", () => openPost(button.dataset.openPost))); }
function bindCommon() {
  document.querySelectorAll("[data-open-generator]").forEach((button) => button.addEventListener("click", () => { closeModal(); openGenerator(); }));
  document.querySelectorAll("[data-route-link]").forEach((button) => button.addEventListener("click", () => { route = button.dataset.routeLink; renderShell(); }));
  bindPostOpen();
}
document.addEventListener("keydown", (event) => { if (event.key === "Escape" && !overlay.classList.contains("hidden")) closeModal(); });
if (localStorage.getItem(SESSION_KEY) === "active") renderShell(); else renderLogin();
