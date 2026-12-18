import "./social.css";
import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";
import { CONTENT_CATEGORIES, MARKETING_CHANNELS, POST_FORMATS, UI_KEY } from "./config.js";
import { applyBlogJobs, approveAll, approveChannel, bdOccurrencesBetween, canSchedule, canScheduleChannel, completeBdOccurrence, createBackup, createPost, deleteAsset, deleteBdOccurrence, deletePost, duplicatePost, findBdOccurrence, findPost, markBlogPublished, recordBlogPublication, recordBlogSchedule, regenerateAsset, regenerateDraft, restoreBackup, save, scheduleChannel, schedulePost, state, updateAsset, updateBdOccurrence, updateDraft, updatePost, updatePostSchedule } from "./store.js";

const app = document.querySelector("#app");
const overlay = document.querySelector("#overlay");
const brandMarks = {
  OpenAI: '<path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"/>',
  Instagram: '<path d="M7.03.084c-1.277.06-2.149.264-2.911.563-.789.308-1.458.72-2.123 1.388C1.33 2.703.92 3.372.616 4.162.321 4.926.12 5.798.064 7.076.008 8.353-.005 8.764.001 12.023c.006 3.259.021 3.667.083 4.947.061 1.277.264 2.149.564 2.911.308.789.72 1.457 1.388 2.123.668.665 1.336 1.074 2.128 1.38.763.295 1.636.496 2.913.552 1.277.056 1.688.069 4.946.063 3.258-.006 3.668-.021 4.948-.081 1.28-.061 2.147-.266 2.91-.564.789-.308 1.458-.72 2.123-1.388.665-.668 1.074-1.338 1.38-2.128.295-.763.496-1.636.551-2.913.056-1.281.069-1.69.063-4.948-.006-3.258-.021-3.667-.082-4.946-.061-1.28-.264-2.149-.563-2.912-.308-.789-.72-1.457-1.388-2.123C21.298 1.33 20.628.921 19.838.617 19.074.321 18.202.12 16.924.065 15.647.009 15.236-.005 11.977.001 8.718.008 8.31.022 7.03.084Zm.14 21.693c-1.17-.051-1.805-.245-2.228-.408-.561-.216-.96-.477-1.382-.895-.422-.418-.681-.819-.9-1.378-.164-.423-.362-1.058-.417-2.228-.06-1.265-.072-1.644-.079-4.848-.007-3.204.005-3.583.061-4.848.05-1.169.245-1.805.408-2.228.216-.561.476-.96.895-1.382.419-.422.818-.681 1.378-.9.423-.165 1.058-.361 2.227-.417 1.266-.06 1.645-.072 4.848-.079 3.203-.007 3.584.005 4.85.061 1.169.051 1.805.245 2.228.408.561.216.96.475 1.382.895.422.419.682.818.9 1.379.166.422.362 1.056.417 2.226.06 1.266.074 1.645.08 4.848.006 3.203-.006 3.584-.061 4.848-.051 1.17-.245 1.806-.408 2.23-.216.56-.476.96-.896 1.381-.419.422-.818.681-1.378.9-.422.165-1.058.362-2.226.417-1.266.06-1.645.072-4.849.079-3.204.007-3.582-.006-4.848-.061ZM16.953 5.586a1.44 1.44 0 1 0 2.88-.003 1.44 1.44 0 0 0-2.88.003ZM5.839 12.012c.006 3.403 2.77 6.156 6.173 6.149 3.402-.006 6.157-2.77 6.15-6.173-.006-3.403-2.77-6.156-6.174-6.15-3.403.007-6.156 2.771-6.15 6.174ZM8 12.008a4 4 0 1 1 4.008 3.992A4 4 0 0 1 8 12.008Z"/>',
  Facebook: '<path d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103.401.048.782.113 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z"/>',
  LinkedIn: '<path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286ZM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065Zm1.782 13.019H3.555V9h3.564v11.452ZM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003Z"/>',
  X: '<path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932L18.901 1.153Zm-1.291 19.491h2.039L6.486 3.24H4.298L17.61 20.644Z"/>',
  Blog: '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 3h9l4 4v14H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm8 0v5h5M8 12h8M8 16h6"/>',
};
const examples = ["Why your WooCommerce checkout loses sales", "Three ways consistent content builds customer trust", "What growing businesses should automate first"];
const SOCIAL_CHANNELS = MARKETING_CHANNELS.filter((channel) => channel !== "Blog");
let route = "Overview";
let selectedPostId = "";
let calendarCursor = new Date();
let calendarActivityFilter = "All";
let generator = null;
let activeReviewTab = "";
let postDirty = false;
let cropState = null;
const activeSlides = {};
let integrationVault = null;
let integrationBusy = "";
let currentUser = null;
let blogStatusTimer = null;
const filters = { search: "", preset: "All dates", from: "", to: "", channel: "All channels", status: "All statuses", type: "All types", sort: "Updated newest" };
let toastTimer;
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const localDate = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const formatDate = (value, options = {}) => value ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", ...options }).format(new Date(`${value}T12:00:00`)) : "Not set";
const futureDefault = () => { const date = new Date(); date.setDate(date.getDate() + 1); return localDate(date); };
const isPast = (post) => Boolean(post.date && post.time && new Date(`${post.date}T${post.time}`) < new Date());
const statusClass = (status) => status.toLowerCase().replace(/\s+/g, "-");
const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Local time";
const postStatus = (post) => post.channelDrafts?.some((draft) => draft.channel === "Blog" && draft.remoteUrl && draft.status === "Scheduled") ? "Publishing" : isPast(post) && post.contentStatus !== "Published" ? "Overdue" : post.contentStatus;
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

async function rasterizeBlogHero(source) {
  if (/^data:image\/(?:jpeg|png|webp);base64,/i.test(source)) return source;
  if (!/^data:image\//i.test(source)) throw new Error("Add a valid Blog featured image before publishing.");
  const image = new Image(); image.src = source; await image.decode();
  const scale = Math.min(1, 1600 / image.naturalWidth, 1200 / image.naturalHeight); const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/webp", .88);
}

async function prepareBlogCover(source) {
  const image = new Image(); image.src = source; await image.decode();
  const ratio = image.naturalWidth / image.naturalHeight;
  if (Math.abs(ratio - 1.5) > .01) throw new Error(`The cover image must use a 3:2 canvas. Create it at exactly 1200 × 800 px; this image is ${image.naturalWidth} × ${image.naturalHeight}px.`);
  if (image.naturalWidth < 1200 || image.naturalHeight < 800) throw new Error(`The cover image is too small (${image.naturalWidth} × ${image.naturalHeight}px). Use exactly 1200 × 800 px.`);
  const canvas = document.createElement("canvas"); canvas.width = 1200; canvas.height = 800; canvas.getContext("2d").drawImage(image, 0, 0, 1200, 800);
  return canvas.toDataURL("image/webp", .9);
}

async function ensureBlogHero(postId, draft) {
  if (/^https:\/\//i.test(draft.heroImageUrl)) return draft.heroImageUrl;
  const source = draft.heroImageUrl || draft.assets.find((asset) => asset.status === "ready" && asset.url)?.url;
  const dataUrl = await prepareBlogCover(source || "");
  const uploaded = await apiRequest("/api/blog", { method: "POST", body: JSON.stringify({ action: "upload-image", image: { dataUrl, slug: draft.slug } }) });
  draft.heroImageUrl = uploaded.url; const post = findPost(postId); if (post) post.updatedAt = new Date().toISOString(); save();
  return uploaded.url;
}

function brandIcon(name, classes = "channel-icon", title = "") {
  const slug = name.toLowerCase().replace(/\s+/g, "-");
  return `<span class="${classes} ${slug}"${title ? ` title="${esc(title)}"` : ""} aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false">${brandMarks[name]}</svg></span>`;
}
function channelBadge(channel) { return `${brandIcon(channel)}<span>${channel}</span>`; }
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
    try { const session = await apiRequest("/api/session", { method: "POST", redirectOnAuth: false, body: JSON.stringify({ email: form.elements.email.value.trim(), password: form.elements.password.value }) }); currentUser = session.user; state.profile.email = currentUser.email; save(); renderShell(); startBlogStatusSync(); }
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
    <div class="workspace"><header class="topbar"><button class="icon-button menu-button" id="menuButton" aria-label="Open navigation">☰</button><div class="route-title"><small>Content publishing</small><strong>${route === "Post" ? "Edit post" : route}</strong></div><button class="button secondary compact" data-open-generator aria-label="Generate posts">+ <span>Generate social</span></button><button class="button primary compact" data-open-blog aria-label="Publish blog">+ <span>Publish blog</span></button><button class="header-profile" data-route="Settings" aria-label="Open profile settings">${avatar("small")}<span class="profile-copy"><strong>${esc(state.profile.name)}</strong><small>${esc(state.profile.role)}</small></span></button></header><main class="page ${route === "Post" ? "editor-page" : ""}" id="page"></main></div>
  </div>`;
  document.querySelectorAll("[data-route]").forEach((button) => button.addEventListener("click", () => navigate(button.dataset.route)));
  document.querySelectorAll("[data-open-generator]").forEach((button) => button.addEventListener("click", openGenerator));
  document.querySelectorAll("[data-open-blog]").forEach((button) => button.addEventListener("click", openDirectBlog));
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
const bdStatus = (activity) => activity.completed ? "Completed" : "Planned";
const CALENDAR_ACTIVITY_TYPES = [
  { key: "local", label: "Local BD" },
  { key: "past-clients", label: "Past Clients" },
  { key: "partnerships", label: "Partnerships" },
  { key: "marketing", label: "Marketing" },
  { key: "follow-ups", label: "Follow-ups" },
  { key: "events", label: "Events" },
  { key: "content", label: "Content" },
];
const contentActivityType = () => CALENDAR_ACTIVITY_TYPES.at(-1);
function bdActivityType(activity) {
  const title = String(activity.title || "").toLowerCase();
  if (/\b(event|events|networking)\b/.test(title) && !/follow[ -]?up/.test(title)) return CALENDAR_ACTIVITY_TYPES.find((type) => type.key === "events");
  const typeByTemplate = { "local-business-development": "local", "past-clients-network": "past-clients", "partnerships-outreach": "partnerships", marketing: "marketing", "follow-ups-events": "follow-ups" };
  const key = typeByTemplate[activity.templateId] || (title.includes("past client") ? "past-clients" : title.includes("partner") || title.includes("outreach") ? "partnerships" : title.includes("market") ? "marketing" : title.includes("follow") ? "follow-ups" : "local");
  return CALENDAR_ACTIVITY_TYPES.find((type) => type.key === key);
}
const activityTypeBadge = (type, className = "activity-kind") => `<span class="${className} activity-tone-${type.key}">${type.label}</span>`;
function bdActivityRow(activity) {
  return `<button class="activity-row ${activity.completed ? "completed" : ""}" data-view-bd="${activity.id}">${activityTypeBadge(bdActivityType(activity))}<span><strong>${esc(activity.title)}</strong><small>${esc(activity.details)}</small></span><span class="activity-meta"><small>${esc(activity.time || "No time")}</small>${pill(bdStatus(activity))}</span></button>`;
}
function contentActivityRow(post) {
  return `<button class="activity-row ${post.completed ? "completed" : ""}" data-view-content="${post.id}">${activityTypeBadge(contentActivityType())}<span><strong>${esc(post.title)}</strong><small>${esc(postType(post))}</small></span><span class="activity-meta"><small>${esc(post.time || "No time")}</small>${pill(post.completed ? "Completed" : postStatus(post))}</span></button>`;
}
function plannerIcon(key) {
  const icons = {
    bd: '<path d="M8 7V5.5A2.5 2.5 0 0 1 10.5 3h3A2.5 2.5 0 0 1 16 5.5V7"/><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M3 12h18"/>',
    blog: '<path d="M6 3h9l4 4v14H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm9 0v5h4M8 13h8M8 17h5"/>',
    social: '<circle cx="18" cy="5" r="2.4"/><circle cx="6" cy="12" r="2.4"/><circle cx="18" cy="19" r="2.4"/><path d="m8.1 10.6 7.6-4.5M8.1 13.4l7.6 4.5"/>',
    reel: '<rect x="2.5" y="6" width="13" height="12" rx="2"/><path d="m17.5 10 4-2.5v9l-4-2.5"/>',
    research: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
    create: '<path d="M12 3a9 9 0 1 0 0 18h1.2a2 2 0 0 0 0-4H12a1.5 1.5 0 0 1 0-3h3a6 6 0 0 0 0-12h-3Z"/><circle cx="7.5" cy="10" r="1"/><circle cx="9" cy="6.5" r="1"/>',
    email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
    video: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18M10 14l4 2-4 2Z"/>',
    ads: '<path d="m4 13 2-7h12l2 7M6 13h12v7H6zM9 16h6"/>',
  };
  return `<svg class="planner-card-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[key] || ""}</svg>`;
}
function plannerContentType(post) {
  if (post.channels.includes("Blog")) return { key: "blog-post", label: "Publish Blog", icon: "blog" };
  if (post.channelDrafts.some((draft) => ["Reel", "Video/Reel"].includes(draft.format))) return { key: "reel-post", label: "Reel / Short", icon: "reel" };
  if (post.channelDrafts.some((draft) => draft.format === "Story")) return { key: "story-post", label: "Story", icon: "social" };
  return { key: "social-post", label: "Social Post", icon: "social" };
}
function weeklyPlannerDays() {
  const [weekStart] = weekRange();
  return Array.from({ length: 6 }, (_, index) => { const date = new Date(weekStart); date.setDate(weekStart.getDate() + index); return date; });
}
const WEEKLY_ROUTINE = [
  { day: "Mon", tasks: [{ label: "Local BD", tone: "local", icon: "bd", bd: "local" }, { label: "Research & Planning", tone: "research", icon: "research" }] },
  { day: "Tue", tasks: [{ label: "Past Clients & Network", tone: "past-clients", icon: "bd", bd: "past-clients" }, { label: "Publish Blog", tone: "blog-post", icon: "blog", content: "blog-post" }] },
  { day: "Wed", tasks: [{ label: "Partnerships & Outreach", tone: "partnerships", icon: "bd", bd: "partnerships" }, { label: "Content Creation", tone: "creation", icon: "create" }] },
  { day: "Thu", tasks: [{ label: "Email & WhatsApp", tone: "email", icon: "email", bd: "marketing" }, { label: "Social Post", tone: "social-post", icon: "social", content: "social-post" }] },
  { day: "Fri", tasks: [{ label: "Follow-ups", tone: "follow-ups", icon: "bd", bd: "follow-ups" }, { label: "Video Creation", tone: "video", icon: "video" }] },
  { day: "Sat", tasks: [{ label: "Events & Ads Review", tone: "ads", icon: "ads" }, { label: "Reel / Short", tone: "reel-post", icon: "reel", content: "reel-post" }] },
];
function routineSource(task, bdItems, dayPosts, usedPosts) {
  if (task.bd) return bdItems.find((activity) => bdActivityType(activity).key === task.bd);
  if (!task.content) return null;
  const post = dayPosts.find((item) => !usedPosts.has(item.id) && plannerContentType(item).key === task.content);
  if (post) usedPosts.add(post.id);
  return post;
}
function routineCard(task, source) {
  const completed = source?.completed === true; const classes = `planner-card activity-tone-${task.tone} ${completed ? "completed" : ""}`;
  const content = `${plannerIcon(task.icon)}<span>${esc(task.label)}</span>`;
  if (source?.kind === "bd") return `<button type="button" class="${classes}" data-view-bd="${source.id}" title="${esc(`${source.title} · ${bdStatus(source)}`)}">${content}</button>`;
  if (source?.kind === "content") return `<button type="button" class="${classes}" data-view-content="${source.id}" title="${esc(`${source.title} · ${completed ? "Completed" : postStatus(source)}`)}">${content}</button>`;
  return `<div class="${classes} routine-placeholder">${content}</div>`;
}
const BD_CATEGORY_CONTENT = [
  { heading: "Monday \u2013 Local BD", items: ["Identify local businesses.", "Research their websites.", "Find contact details.", "Send outreach messages."] },
  { heading: "Tuesday \u2013 Past Clients & Networking", items: ["Reach out to people met at events.", "Request reviews from local and international clients.", "Reconnect with existing clients and ask about new requirements.", "Ask past clients for referrals."] },
  { heading: "Wednesday \u2013 Partnerships & Outreach", items: ["Identify agencies for white-label partnerships.", "Explore mutual referral opportunities.", "Connect with web development and digital marketing agencies.", "Reach out to potential partners."] },
  { heading: "Thursday \u2013 Email & WhatsApp Marketing", items: ["Plan and run email marketing campaigns.", "Run WhatsApp marketing campaigns.", "Prepare targeted outreach campaigns."] },
  { heading: "Friday \u2013 Follow-ups", items: ["Follow up with previously contacted prospects.", "Follow up on pending proposals and quotations.", "Reconnect with interested prospects."] },
  { heading: "Saturday \u2013 Events & Ads Review", items: ["Review Google Ads and Meta Ads.", "Find upcoming business events and networking opportunities.", "Identify relevant events to attend."] },
];
function categoryCard(task, dayIndex) {
  return `<button type="button" class="planner-card activity-tone-${task.tone}" data-bd-category="${dayIndex}" title="${esc(task.label)}">${plannerIcon(task.icon)}<span>${esc(task.label)}</span></button>`;
}
function openBdCategory(dayIndex) {
  const entry = BD_CATEGORY_CONTENT[dayIndex]; if (!entry) return;
  showModal(`<div class="modal-header"><div><p class="eyebrow">Weekly BD routine</p><h2>${esc(entry.heading)}</h2></div><button class="icon-button" data-close aria-label="Close">\u00d7</button></div><div class="modal-body"><ul class="bd-category-list">${entry.items.map((item) => `<li>${esc(item)}</li>`).join("")}</ul></div>`, "modal small");
}
function renderWeeklyPlannerSection() {
  const today = localDate();
  const days = weeklyPlannerDays().map((date, index) => {
    const key = localDate(date);
    const bdItems = bdOccurrencesBetween(key, key);
    const dayPosts = state.activities.filter((post) => post.date === key);
    const usedPosts = new Set(); const routine = WEEKLY_ROUTINE[index];
    const cards = routine.tasks.map((task, taskIndex) => taskIndex === 0 ? categoryCard(task, index) : routineCard(task, routineSource(task, bdItems, dayPosts, usedPosts))).join("");
    const storyTask = { label: "Story", tone: "story-post", icon: "social", content: "story-post" };
    const story = routineCard(storyTask, routineSource(storyTask, bdItems, dayPosts, usedPosts));
    return `<div class="planner-day ${key === today ? "today" : ""}"><div class="planner-day-head"><strong>${routine.day}</strong></div><div class="planner-day-body">${cards}</div><div class="planner-story-slot">${story}</div></div>`;
  }).join("");
  return `<section class="card planner-section" aria-label="Monday to Saturday Weekly Planner"><div class="card-heading"><h2>Weekly Planner</h2><span class="planner-range">Monday – Saturday</span></div><div class="weekly-planner-grid">${days}</div></section>`;
}
function renderOverview() {
  const posts = state.activities;
  const today = localDate(); const todayContent = posts.filter((post) => post.date === today); const todayBd = bdOccurrencesBetween(today, today); const todayActivities = [...todayBd, ...todayContent].sort((a, b) => `${a.time}${a.title}`.localeCompare(`${b.time}${b.title}`));
  const scheduled = posts.filter((post) => post.contentStatus === "Scheduled" && !isPast(post)).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)).slice(0, 5);
  const attention = posts.flatMap((post) => attentionFor(post).map((reason) => ({ post, reason }))).slice(0, 8);
  const byChannel = MARKETING_CHANNELS.map((channel) => [channel, posts.filter((post) => post.channels.includes(channel)).length]);
  const maxChannel = Math.max(1, ...byChannel.map(([, count]) => count));
  document.querySelector("#page").innerHTML = `<div class="page-heading"><div><p class="eyebrow">Publishing overview</p><h1>Good ${new Date().getHours() < 12 ? "morning" : "afternoon"}, ${esc(state.profile.name.split(" ")[0])}</h1><p>See what is ready, what is scheduled and what needs attention.</p></div></div>
    <section class="card today-card"><div class="card-heading"><div><p class="eyebrow">${formatDate(today)}</p><h2>Today's activities</h2></div><button class="text-button" data-route-link="Calendar">View calendar</button></div>${todayActivities.length ? `<div class="today-activity-list">${todayActivities.map((item) => item.kind === "bd" ? bdActivityRow(item) : contentActivityRow(item)).join("")}</div>` : `<div class="success-state"><span>✓</span><div><strong>No activities today</strong><p>Your BD routine and scheduled content will appear here.</p></div></div>`}</section>
    ${renderWeeklyPlannerSection()}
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
  return `<article class="post-row"><button class="post-row-open" data-open-post="${post.id}"><span class="date-tile"><b>${post.date ? new Date(`${post.date}T12:00:00`).getDate() : "–"}</b><small>${post.date ? new Intl.DateTimeFormat("en", { month: "short" }).format(new Date(`${post.date}T12:00:00`)) : "Date"}</small></span><span class="post-row-main"><strong>${esc(post.title)}</strong><span class="post-row-details"><small>${esc(postType(post))}</small><span class="row-channels">${post.channels.map((channel) => brandIcon(channel, "compact-brand-icon", channel)).join("")}</span><small>${progress}/${post.channels.length} channels approved</small></span></span><span class="post-row-meta"><small>${esc(post.time || "No time")}</small>${pill(postStatus(post))}</span></button><details class="quick-menu"><summary aria-label="Post actions">•••</summary><div><button data-quick="edit" data-id="${post.id}">Edit</button><button data-quick="duplicate" data-id="${post.id}">Duplicate</button><button data-quick="reschedule" data-id="${post.id}">Reschedule</button><button class="danger" data-quick="delete" data-id="${post.id}">Delete</button></div></details></article>`;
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
  const visiblePosts = calendarActivityFilter === "BD" ? [] : state.activities; const visibleBd = calendarActivityFilter === "Content" ? [] : bdOccurrencesBetween(localDate(cells[0]), localDate(cells.at(-1)));
  document.querySelector("#page").innerHTML = `<div class="page-heading"><div><h1>Calendar</h1><p>Plan and manage BD activities, social media and Blog publishing.</p></div></div><div class="calendar-controls"><div class="activity-filter" role="group" aria-label="Calendar activity filter">${["All", "BD", "Content"].map((name) => `<button class="chip ${calendarActivityFilter === name ? "active" : ""}" data-activity-filter="${name}">${name}</button>`).join("")}</div><div class="calendar-legend" aria-label="Activity colour legend">${CALENDAR_ACTIVITY_TYPES.map((type) => `<span><i class="activity-tone-${type.key}"></i>${type.label}</span>`).join("")}</div></div>
    <div class="filter-summary"><span>${visiblePosts.filter((post) => post.date >= localDate(cells[0]) && post.date <= localDate(cells.at(-1))).length + visibleBd.length} activities shown</span></div>
    <section class="card calendar-card"><div class="calendar-toolbar"><button class="button secondary compact" id="calendarToday">Today</button><span class="calendar-month-controls"><button class="icon-button" data-month="-1" aria-label="Previous month">‹</button><h2>${new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(first)}</h2><button class="icon-button" data-month="1" aria-label="Next month">›</button></span></div>
    <div class="calendar-weekdays">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => `<span>${day}</span>`).join("")}</div>
    <div class="calendar-grid">${cells.map((date) => {
      const key = localDate(date); const dayPosts = visiblePosts.filter((post) => post.date === key); const dayBd = visibleBd.filter((activity) => activity.date === key); const markers = [...dayBd.map((activity) => { const type = bdActivityType(activity); return `<span class="calendar-activity-label activity-tone-${type.key} ${activity.completed ? "completed" : ""}" title="${esc(activity.title)} · ${bdStatus(activity)}">${type.label}</span>`; }), ...dayPosts.map((post) => `<span class="calendar-activity-label activity-tone-content ${post.completed ? "completed" : ""}" title="${esc(post.title)} · ${post.completed ? "Completed" : postStatus(post)}">Content</span>`)];
      return `<button class="calendar-cell ${date.getMonth() !== month ? "outside" : ""} ${key === localDate() ? "today" : ""}" data-day="${key}"><span>${date.getDate()}</span>${markers.length ? `<span class="calendar-posts">${markers.slice(0, 2).join("")}${markers.length > 2 ? `<small>+${markers.length - 2}</small>` : ""}</span>` : ""}</button>`;
    }).join("")}</div></section>`;
  document.querySelectorAll("[data-month]").forEach((button) => button.addEventListener("click", () => { calendarCursor = new Date(year, month + Number(button.dataset.month), 1); renderCalendar(); }));
  document.querySelector("#calendarToday").addEventListener("click", () => { calendarCursor = new Date(); renderCalendar(); });
  document.querySelectorAll("[data-activity-filter]").forEach((button) => button.addEventListener("click", () => { calendarActivityFilter = button.dataset.activityFilter; renderCalendar(); }));
  document.querySelectorAll("[data-day]").forEach((button) => button.addEventListener("click", () => openDay(button.dataset.day, visiblePosts, visibleBd)));
  bindCommon();
}
function openDay(date, source = state.activities, bdSource = bdOccurrencesBetween(date, date)) {
  const posts = source.filter((post) => post.date === date); const bdActivities = bdSource.filter((activity) => activity.date === date); const total = posts.length + bdActivities.length;
  showModal(`<div class="modal-header"><div><h2>${formatDate(date)}</h2><p>${total} ${total === 1 ? "activity" : "activities"} planned</p></div><button class="icon-button" data-close aria-label="Close">×</button></div><div class="modal-body">${total ? `<div class="day-post-list">${bdActivities.map((activity) => `<button data-open-bd="${activity.id}"><strong>${esc(activity.title)}</strong><span>${activityTypeBadge(bdActivityType(activity))}</span><small>${esc(activity.time || "No time")} · ${bdStatus(activity)}</small></button>`).join("")}${posts.map((post) => `<button data-open-post="${post.id}"><strong>${esc(post.title)}</strong><span>${activityTypeBadge(contentActivityType())}</span><small>${esc(post.time || "No time")} · ${post.completed ? "Completed" : postStatus(post)}</small></button>`).join("")}</div>` : `<p class="empty-day">No activities planned for this date.</p>`}</div><div class="modal-footer"><span></span><button class="button primary" data-generate-date="${date}">Generate content for this date</button></div>`, "modal small");
  document.querySelector("[data-generate-date]").addEventListener("click", (event) => { const selectedDate = event.currentTarget.dataset.generateDate; closeModal(true); openGenerator(selectedDate); });
  bindCommon();
}

function openBdActivity(id) {
  const activity = findBdOccurrence(id); if (!activity) return;
  showModal(`<div class="modal-header"><div><p class="eyebrow">Recurring BD activity</p><h2>${esc(activity.title)}</h2><p>Changes apply only to this occurrence. The weekly schedule stays unchanged.</p></div><button class="icon-button" data-close aria-label="Close">×</button></div><form id="bdActivityForm" class="modal-body form-stack"><label class="field"><span>Activity</span><input name="title" value="${esc(activity.title)}" required maxlength="120"></label><label class="field"><span>Details</span><textarea name="details" rows="5" maxlength="1000">${esc(activity.details)}</textarea></label><div class="field-pair"><label class="field"><span>Date</span><input name="date" type="date" value="${activity.date}" required></label><label class="field"><span>Time</span><input name="time" type="time" value="${activity.time}" required></label></div><small class="recurrence-note">Weekly recurrence: ${new Intl.DateTimeFormat("en", { weekday: "long" }).format(new Date(`${activity.sourceDate}T12:00:00`))}. Editing, rescheduling, completing or deleting this item affects this date only.</small></form><div class="modal-footer bd-activity-actions"><button class="button danger ghost" id="deleteBdActivity">Delete occurrence</button><span></span><button class="button secondary" id="completeBdActivity">${activity.completed ? "Mark incomplete" : "Mark completed"}</button><button class="button primary" type="submit" form="bdActivityForm">Save changes</button></div>`, "modal small bd-activity-modal");
  const finish = (message) => { closeModal(true); renderRoute(); toast(message); };
  document.querySelector("#bdActivityForm").addEventListener("submit", (event) => { event.preventDefault(); const data = new FormData(event.currentTarget); updateBdOccurrence(id, { title: cleanValue(data.get("title")), details: cleanValue(data.get("details")), date: cleanValue(data.get("date")), time: cleanValue(data.get("time")) }); finish("BD activity updated for this occurrence."); });
  document.querySelector("#completeBdActivity").addEventListener("click", () => { completeBdOccurrence(id, !activity.completed); finish(activity.completed ? "BD activity marked incomplete." : "BD activity completed."); });
  document.querySelector("#deleteBdActivity").addEventListener("click", () => { if (!confirm("Delete only this occurrence? The weekly schedule will continue.")) return; deleteBdOccurrence(id); finish("BD activity occurrence deleted."); });
}

function readonlyActivityDetails({ title, eyebrow, description, date, time, status, type }) {
  return `<div class="modal-header"><div><p class="eyebrow">${esc(eyebrow)}</p><h2>${esc(title)}</h2></div><button class="icon-button" data-close aria-label="Close">×</button></div><div class="modal-body activity-readonly"><div class="activity-readonly-type">${activityTypeBadge(type)}${pill(status)}</div>${description ? `<p>${esc(description)}</p>` : ""}<dl><div><dt>Date</dt><dd>${formatDate(date)}</dd></div><div><dt>Time</dt><dd>${esc(time || "No time")}</dd></div><div><dt>Status</dt><dd>${esc(status)}</dd></div></dl><small>Open this activity from Calendar to edit, reschedule or delete it.</small></div>`;
}
function openTodayBdActivity(id) {
  const activity = findBdOccurrence(id); if (!activity) return;
  showModal(`${readonlyActivityDetails({ title: activity.title, eyebrow: "Today's BD activity", description: activity.details, date: activity.date, time: activity.time, status: bdStatus(activity), type: bdActivityType(activity) })}<div class="modal-footer"><button class="button secondary" data-close>Close</button><button class="button primary" id="completeTodayActivity">${activity.completed ? "Mark as Incomplete" : "Mark as Completed"}</button></div>`, "modal small activity-readonly-modal");
  document.querySelector("#completeTodayActivity").addEventListener("click", () => { completeBdOccurrence(id, !activity.completed); closeModal(true); renderRoute(); toast(activity.completed ? "Activity marked incomplete." : "Activity marked as completed."); });
}
function openTodayContentActivity(id) {
  const post = findPost(id); if (!post) return;
  const status = post.completed ? "Completed" : postStatus(post);
  showModal(`${readonlyActivityDetails({ title: post.title, eyebrow: "Today's content activity", description: `${postType(post)} · ${post.channels.join(", ")}`, date: post.date, time: post.time, status, type: contentActivityType() })}<div class="modal-footer"><button class="button secondary" data-close>Close</button><button class="button primary" id="completeTodayActivity">${post.completed ? "Mark as Incomplete" : "Mark as Completed"}</button></div>`, "modal small activity-readonly-modal");
  document.querySelector("#completeTodayActivity").addEventListener("click", () => { const completed = !post.completed; updatePost(id, { completed }); closeModal(true); renderRoute(); toast(completed ? "Activity marked as completed." : "Activity marked incomplete."); });
}

function openDirectBlog() {
  const categories = CONTENT_CATEGORIES.Blog.map((category) => `<option>${esc(category)}</option>`).join("");
  const defaultSchedule = new Date(Date.now() + 30 * 60_000); defaultSchedule.setSeconds(0, 0); const scheduleValue = `${localDate(defaultSchedule)}T${String(defaultSchedule.getHours()).padStart(2, "0")}:${String(defaultSchedule.getMinutes()).padStart(2, "0")}`;
  showModal(`<div class="modal-header"><div><p class="eyebrow">Blog publishing</p><h2>Publish a Blog article</h2><p>Paste the final API-ready content, then publish immediately or choose a future time.</p></div><button class="icon-button" data-close aria-label="Close">×</button></div>
    <form id="directBlogForm" class="modal-body generator-body">
      <fieldset class="field publish-mode"><legend>Publishing time</legend><div class="publish-mode-options"><label><input type="radio" name="publishMode" value="now" checked><span><strong>Publish now</strong><small>Send it to Webster immediately.</small></span></label><label><input type="radio" name="publishMode" value="schedule"><span><strong>Schedule</strong><small>Publish automatically at a future time.</small></span></label></div><label class="field hidden" id="blogScheduleField"><span>Date and time</span><input name="scheduledFor" type="datetime-local" value="${scheduleValue}" min="${scheduleValue}"><small>${esc(timezone)} · WAVE checks scheduled posts every minute.</small></label></fieldset>
      <label class="field"><span>Article title</span><input name="title" minlength="5" maxlength="160" required autofocus></label>
      <div class="field-pair"><label class="field"><span>Slug</span><input name="slug" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" placeholder="article-url-slug" required><small>Lowercase letters, numbers and hyphens only.</small></label><label class="field"><span>Category</span><select name="category" required>${categories}</select></label></div>
      <label class="field"><span>Excerpt</span><textarea name="excerpt" rows="3" minlength="20" maxlength="400" required></textarea></label>
      <label class="field"><span>Full article body</span><div class="rich-blog-editor article-body" id="directBlogBody" contenteditable="true" role="textbox" aria-multiline="true" data-placeholder="Paste your formatted Google Doc here…"></div><small>Google Docs headings, tables, lists, bold, links and images are preserved and converted to publish-ready Markdown.</small></label>
      <label class="field"><span>Tags <small>Optional</small></span><input name="tags" placeholder="Web Design, Conversion, Strategy"><small>Separate tags with commas.</small></label>
      <div class="field-pair"><label class="field"><span>SEO title</span><input name="seoTitle" maxlength="70"></label><label class="field"><span>Meta description</span><textarea name="seoDescription" rows="2" maxlength="200"></textarea></label></div>
      <fieldset class="field direct-blog-image"><legend>Hero image</legend><label class="compact-upload"><input name="heroFile" type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml"><strong>Upload hero image</strong><small>Exact canvas: 1200 × 800 px (3:2). Keep important text away from the edges. Maximum 3 MB.</small></label><span>or</span><label class="field"><span>Public HTTPS image URL</span><input name="heroImageUrl" type="url" placeholder="https://example.com/hero.webp"><small>The linked image should also be 1200 × 800 px.</small></label></fieldset>
    </form>
    <div class="modal-footer"><small id="directBlogModeHint">Publishes immediately to webster.co.in.</small><button class="button primary" id="directBlogPublish" type="submit" form="directBlogForm">Publish now</button></div>`, "modal generator-modal direct-blog-modal");
  const form = document.querySelector("#directBlogForm"); const editor = document.querySelector("#directBlogBody"); const title = form.elements.title; const slug = form.elements.slug; let slugEdited = false;
  const slugifyTitle = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  title.addEventListener("input", () => { if (!slugEdited) slug.value = slugifyTitle(title.value); });
  slug.addEventListener("input", () => { slugEdited = Boolean(slug.value); });
  editor.addEventListener("paste", (event) => { const html = event.clipboardData?.getData("text/html"); if (!html) return; event.preventDefault(); insertPastedHtml(editor, html); });
  const updatePublishMode = () => { const scheduled = form.elements.publishMode.value === "schedule"; document.querySelector("#blogScheduleField").classList.toggle("hidden", !scheduled); form.elements.scheduledFor.required = scheduled; document.querySelector("#directBlogPublish").textContent = scheduled ? "Schedule article" : "Publish now"; document.querySelector("#directBlogModeHint").textContent = scheduled ? `Publishes automatically in ${timezone}.` : "Publishes immediately to webster.co.in."; };
  form.elements.publishMode.forEach((input) => input.addEventListener("change", updatePublishMode)); updatePublishMode();
  form.addEventListener("submit", async (event) => {
    event.preventDefault(); const button = document.querySelector("#directBlogPublish"); const file = form.elements.heroFile.files[0]; let heroImageUrl = cleanValue(form.elements.heroImageUrl.value); const publishMode = form.elements.publishMode.value; const scheduledFor = publishMode === "schedule" ? new Date(form.elements.scheduledFor.value) : null;
    if (publishMode === "schedule" && (!Number.isFinite(scheduledFor?.getTime()) || scheduledFor.getTime() < Date.now() + 60_000)) { toast("Choose a publishing time at least one minute in the future.", "error"); return; }
    if (!cleanValue(editor.textContent) && !editor.querySelector("img")) { toast("Add the full article body before publishing.", "error"); editor.focus(); return; }
    if (!file && !heroImageUrl) { toast("Upload a hero image or add its public HTTPS URL.", "error"); return; }
    if (file?.size > 3_000_000) { toast("The hero image must be under 3 MB.", "error"); return; }
    button.disabled = true;
    try {
      if (file) {
        button.textContent = "Uploading image…";
        const dataUrl = await prepareBlogCover(await uploadData(file));
        const uploaded = await apiRequest("/api/blog", { method: "POST", body: JSON.stringify({ action: "upload-image", image: { dataUrl, slug: form.elements.slug.value } }) });
        heroImageUrl = uploaded.url;
      }
      button.textContent = "Preparing article…";
      const body = await prepareDirectBlogBody(editor, cleanValue(form.elements.slug.value), (current, total) => { button.textContent = `Uploading inline image ${current}/${total}…`; });
      if (body.length < 200) throw new Error("Blog body must contain at least 200 characters after formatting.");
      button.textContent = publishMode === "schedule" ? "Scheduling…" : "Publishing…";
      const tags = cleanValue(form.elements.tags.value).split(",").map((tag) => tag.trim().replace(/^#/, "")).filter(Boolean);
      const article = { title: cleanValue(form.elements.title.value), slug: cleanValue(form.elements.slug.value), excerpt: cleanValue(form.elements.excerpt.value), body, category: form.elements.category.value, tags, heroImageUrl, seoTitle: cleanValue(form.elements.seoTitle.value), seoDescription: cleanValue(form.elements.seoDescription.value), status: "published", publishAt: publishMode === "now" ? new Date().toISOString() : "", target: "production" };
      let result;
      try { result = await apiRequest("/api/blog", { method: "POST", body: JSON.stringify(publishMode === "schedule" ? { action: "schedule", article, scheduledFor: scheduledFor.toISOString() } : { action: "publish", article }) }); }
      catch (error) {
        if (publishMode !== "now" || error.status !== 409 || !confirm("An article already uses this slug. Update the existing article with this content?")) throw error;
        button.textContent = "Updating article…"; result = await apiRequest("/api/blog", { method: "POST", body: JSON.stringify({ action: "publish", article, updateExisting: true }) });
      }
      const planned = publishMode === "schedule" ? scheduledFor : new Date(); const time = `${String(planned.getHours()).padStart(2, "0")}:${String(planned.getMinutes()).padStart(2, "0")}`;
      const post = createPost({ topic: article.title, channels: ["Blog"], categories: { Blog: article.category }, formats: { Blog: "Article" }, date: localDate(planned), time, channelDrafts: [{ channel: "Blog", category: article.category, format: "Article", status: publishMode === "schedule" ? "Scheduled" : "Ready for Review", title: article.title, summary: article.excerpt, body: article.body, hashtags: tags.map((tag) => `#${tag}`).join(" "), slug: article.slug, seoTitle: article.seoTitle, seoDescription: article.seoDescription, heroImageUrl, assets: [{ id: crypto.randomUUID(), role: "Featured image", width: 1200, height: 800, type: "image", url: heroImageUrl, status: "ready", name: `${article.slug}-hero` }] }] });
      if (publishMode === "schedule") recordBlogSchedule(post.id, result.job); else recordBlogPublication(post.id, result.publication); closeModal(true); openPost(post.id);
      if (publishMode === "schedule") toast(`Article scheduled for ${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(scheduledFor)}.`);
      else { const buildFailed = result.publication.build === "not_started" || result.publication.live === "build_not_started"; toast(buildFailed ? "Article saved, but the Webster build did not start." : "Article accepted. Waiting for the live page…", buildFailed ? "error" : "success"); if (!buildFailed) void watchBlogPublication(post.id, result.publication.url); }
    } catch (error) { button.disabled = false; updatePublishMode(); toast(error.message, "error"); }
  });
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
  const channelName = id === "x" ? "X" : definition.label; const badge = ["Instagram", "Facebook", "X", "LinkedIn", "Blog"].includes(channelName) ? channelBadge(channelName) : record.custom ? `<span class="provider-mark">${record.definition.type === "mcp" ? "M" : "API"}</span><span>${esc(definition.label)}</span>` : `${brandIcon("OpenAI")}<span>${esc(definition.label)}</span>`;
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
const markdownConverter = new TurndownService({ headingStyle: "atx", bulletListMarker: "-", codeBlockStyle: "fenced", emDelimiter: "*", strongDelimiter: "**" });
markdownConverter.use(gfm);
const safePastedUrl = (value, image = false) => { try { const url = new URL(value, location.href); return ["http:", "https:", ...(image ? ["data:"] : ["mailto:"])].includes(url.protocol) && (!image || url.protocol !== "data:" || /^data:image\/(?:jpeg|png|webp|svg\+xml);/i.test(value)) ? value : ""; } catch { return ""; } };
function sanitizeBlogHtml(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script,style,meta,link,iframe,object,embed").forEach((node) => node.remove());
  const allowed = new Set(["P", "BR", "DIV", "SPAN", "H1", "H2", "H3", "H4", "H5", "H6", "STRONG", "B", "EM", "I", "U", "S", "DEL", "A", "UL", "OL", "LI", "BLOCKQUOTE", "PRE", "CODE", "TABLE", "THEAD", "TBODY", "TFOOT", "TR", "TH", "TD", "IMG", "HR", "SUP", "SUB"]);
  [...doc.body.querySelectorAll("*")].forEach((node) => {
    if (!allowed.has(node.tagName)) { node.replaceWith(...node.childNodes); return; }
    const href = node.tagName === "A" ? safePastedUrl(node.getAttribute("href") || "") : "";
    const src = node.tagName === "IMG" ? safePastedUrl(node.getAttribute("src") || "", true) : "";
    const alt = node.tagName === "IMG" ? node.getAttribute("alt") || "" : ""; const title = node.getAttribute("title") || "";
    const normalWeightWrapper = /^(B|STRONG)$/.test(node.tagName) && /^(normal|400)$/i.test(node.style.fontWeight.trim());
    const normalItalicWrapper = /^(I|EM)$/.test(node.tagName) && /^normal$/i.test(node.style.fontStyle.trim());
    const isBold = /^(SPAN|P|DIV)$/.test(node.tagName) && (/bold/i.test(node.style.fontWeight) || Number(node.style.fontWeight) >= 600);
    const isItalic = /^(SPAN|P|DIV)$/.test(node.tagName) && /italic/i.test(node.style.fontStyle);
    [...node.attributes].forEach((attribute) => node.removeAttribute(attribute.name));
    if (normalWeightWrapper || normalItalicWrapper) { node.replaceWith(...node.childNodes); return; }
    if (href) node.setAttribute("href", href); if (src) node.setAttribute("src", src); if (alt) node.setAttribute("alt", alt); if (title) node.setAttribute("title", title);
    if (node.tagName === "A" && !href) node.replaceWith(...node.childNodes);
    if (node.tagName === "IMG" && !src) node.remove();
    if ((isBold || isItalic) && node.parentNode) { const wrapper = doc.createElement(isBold ? "strong" : "em"); while (node.firstChild) wrapper.append(node.firstChild); node.append(wrapper); if (isBold && isItalic) { const emphasis = doc.createElement("em"); while (wrapper.firstChild) emphasis.append(wrapper.firstChild); wrapper.append(emphasis); } }
  });
  doc.body.querySelectorAll("h1").forEach((heading) => {
    const content = heading.textContent.trim();
    const tag = content.length > 120 || content.split(/\s+/).length > 18 ? "p" : "h2";
    const replacement = doc.createElement(tag); while (heading.firstChild) replacement.append(heading.firstChild); heading.replaceWith(replacement);
  });
  return doc.body.innerHTML;
}
function blogHtmlToMarkdown(html) {
  const doc = new DOMParser().parseFromString(sanitizeBlogHtml(html), "text/html");
  const tables = [];
  doc.querySelectorAll("table").forEach((table, tableIndex) => {
    const rows = [...table.rows].map((row) => [...row.cells]); const columns = Math.max(0, ...rows.map((row) => row.length));
    if (!rows.length || !columns) { table.remove(); return; }
    const cellMarkdown = (cell, fallback = "") => (markdownConverter.turndown(cell.innerHTML).trim() || fallback).replace(/\s*\n+\s*/g, " ").replace(/\|/g, "\\|").trim();
    const header = Array.from({ length: columns }, (_, index) => cellMarkdown(rows[0][index] || doc.createElement("td"), `Column ${index + 1}`));
    const body = rows.slice(1).map((row) => Array.from({ length: columns }, (_, index) => cellMarkdown(row[index] || doc.createElement("td"))));
    const markdownTable = [`| ${header.join(" | ")} |`, `| ${header.map(() => "---").join(" | ")} |`, ...body.map((row) => `| ${row.join(" | ")} |`)].join("\n");
    const marker = `WAVETABLE${tableIndex}TOKEN`; tables.push([marker, markdownTable]); table.replaceWith(doc.createTextNode(marker));
  });
  let markdown = markdownConverter.turndown(doc.body.innerHTML).trim();
  tables.forEach(([marker, markdownTable]) => { markdown = markdown.replace(marker, `\n\n${markdownTable}\n\n`); });
  markdown = markdown.replace(/^#\s+(.+)$/gm, (_line, content) => content.length > 120 || content.trim().split(/\s+/).length > 18 ? content : `## ${content}`).replace(/\n{3,}/g, "\n\n").trim();
  if (/<\/?[A-Za-z][A-Za-z0-9-]*(?:\s[^>]*)?>/.test(markdown)) throw new Error("Some pasted document formatting could not be converted to Markdown. Check the table structure and try again.");
  return markdown;
}
function insertPastedHtml(editor, html) {
  const safeHtml = sanitizeBlogHtml(html); const selection = getSelection();
  if (!selection?.rangeCount) { editor.insertAdjacentHTML("beforeend", safeHtml); return; }
  const range = selection.getRangeAt(0); range.deleteContents(); const fragment = range.createContextualFragment(safeHtml); const last = fragment.lastChild; range.insertNode(fragment);
  if (last) { range.setStartAfter(last); range.collapse(true); selection.removeAllRanges(); selection.addRange(range); }
}
async function prepareDirectBlogBody(editor, slug, onUpload) {
  const doc = new DOMParser().parseFromString(sanitizeBlogHtml(editor.innerHTML), "text/html"); const images = [...doc.querySelectorAll("img")];
  for (const [index, image] of images.entries()) {
    const source = image.getAttribute("src") || "";
    if (/^data:image\//i.test(source)) { onUpload?.(index + 1, images.length); const dataUrl = await rasterizeBlogHero(source); const uploaded = await apiRequest("/api/blog", { method: "POST", body: JSON.stringify({ action: "upload-image", image: { dataUrl, slug: `${slug}-inline-${index + 1}` } }) }); image.setAttribute("src", uploaded.url); }
    else if (!/^https?:\/\//i.test(source)) throw new Error("A pasted inline image could not be published. Replace it with an uploaded or public image.");
  }
  return blogHtmlToMarkdown(doc.body.innerHTML);
}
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
      <fieldset class="field channel-builder"><legend>Social channels</legend><div class="field-row"><small>Choose at least one social channel. Blog publishing has its own direct form.</small><button class="text-button" id="selectAll" type="button">Select all</button></div><div class="channel-chips">${SOCIAL_CHANNELS.map((channel) => `<button type="button" class="channel-chip ${generator.channels.includes(channel) ? "selected" : ""}" data-channel="${channel}" aria-pressed="${generator.channels.includes(channel)}">${channelBadge(channel)}</button>`).join("")}</div><small id="channelHint">${generator.channels.length ? `${generator.channels.length} selected` : "Select at least one channel to continue."}</small><div class="channel-configurations">${generator.channels.map((channel) => `<article><header>${channelBadge(channel)}</header><label><span>Content category</span><select data-category="${channel}">${CONTENT_CATEGORIES[channel].map((category) => `<option ${generator.categories[channel] === category ? "selected" : ""}>${category}</option>`).join("")}</select></label><label><span>Content format</span><select data-format="${channel}">${POST_FORMATS[channel].map((format) => `<option ${generator.formats[channel] === format ? "selected" : ""}>${format}</option>`).join("")}</select></label></article>`).join("")}</div></fieldset>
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
    document.querySelector("#selectAll").addEventListener("click", () => { generator.topic = document.querySelector("#postTopic").value; generator.channels = [...SOCIAL_CHANNELS]; generator.channels.forEach((channel) => { generator.categories[channel] ||= CONTENT_CATEGORIES[channel][0]; generator.formats[channel] ||= POST_FORMATS[channel][0]; }); renderGenerator(); });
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
  const totalAssets = post.channelDrafts.reduce((sum, draft) => sum + draft.assets.length, 0); const readyAssets = post.channelDrafts.reduce((sum, draft) => sum + draft.assets.filter((asset) => asset.status === "ready" && asset.url).length, 0); const readiness = canSchedule(post); const blogDraft = post.channelDrafts.find((draft) => draft.channel === "Blog"); const canPublishBlog = blogDraft?.status === "Scheduled" && !blogDraft.remoteUrl && !blogDraft.scheduledJobId; const fixedSchedule = Boolean(blogDraft?.scheduledJobId && blogDraft.status === "Scheduled");
  const workflowCopy = blogDraft?.scheduledError ? `Scheduled publishing failed: ${esc(blogDraft.scheduledError)}` : blogDraft?.status === "Published" && blogDraft.remoteUrl ? `Live on Webster: ${esc(blogDraft.remoteUrl)}` : blogDraft?.remoteUrl ? `Publishing on Webster: ${esc(blogDraft.remoteUrl)}` : fixedSchedule ? `Scheduled to publish automatically on ${formatDate(post.date)} at ${esc(post.time)}.` : readiness.reason;
  document.querySelector("#page").innerHTML = `<button class="back-link" id="backToPosts">‹ Back to posts</button><section class="editor-heading"><div><h1>${esc(post.title)}</h1><div class="header-meta">${pill(postStatus(post))}<span>${formatDate(post.date)} at ${esc(post.time || "–")}</span><span>${timezone}</span></div></div><div class="schedule-fields"><label><span>Date</span><input id="editPublishDate" type="date" value="${esc(post.date)}" ${fixedSchedule ? "disabled" : ""}></label><label><span>Time</span><input id="editPublishTime" type="time" value="${esc(post.time)}" ${fixedSchedule ? "disabled" : ""}></label><button class="button secondary" id="approveAll" ${post.channelDrafts.every((draft) => draft.status !== "Ready for Review") ? "disabled" : ""}>Approve all</button></div></section>
    <nav class="review-tabs editor-tabs" aria-label="Post editing sections">${post.channelDrafts.map((draft) => `<button class="${activeReviewTab === draft.channel ? "active" : ""}" data-review-tab="${draft.channel}" aria-label="${draft.channel}, ${draft.status}">${channelBadge(draft.channel)}<i class="tab-status ${statusClass(draft.status)}" title="${draft.status}"></i></button>`).join("")}<button class="${activeReviewTab === "Assets" ? "active" : ""}" data-review-tab="Assets"><span class="tab-asset-icon">▦</span><span>Assets</span><small>${readyAssets}/${totalAssets}</small></button></nav>
    <div class="editor-panels">${post.channelDrafts.map((draft) => editorSection(post, draft, activeReviewTab === draft.channel)).join("")}<section class="all-assets card ${activeReviewTab === "Assets" ? "" : "hidden"}" data-review-panel="Assets"><div class="card-heading"><div><h2>Assets</h2><p>${readyAssets} of ${totalAssets} ready across ${post.channelDrafts.length} channels.</p></div></div>${post.channelDrafts.map((draft) => `<div class="asset-group"><h4>${channelBadge(draft.channel)}</h4>${draft.assets.length ? `<div class="asset-grid compact-assets">${draft.assets.map((asset) => assetCard(post, draft, asset)).join("")}</div>` : `<p class="inline-note">${draft.format} does not require a creative asset.</p>`}</div>`).join("")}</section></div>
    <footer class="editor-footer"><div><strong id="editState">${blogDraft?.status === "Published" ? "Published" : fixedSchedule ? "Scheduled" : blogDraft?.remoteUrl ? "Publishing" : readiness.ok ? "Ready to schedule" : "Workflow status"}</strong><small>${workflowCopy}</small></div><div class="footer-actions"><button class="button danger ghost" id="deletePost">Delete post</button><button class="button secondary hidden" id="savePostChanges">Save changes</button>${canPublishBlog ? '<button class="button primary" id="publishBlog">Publish Blog now</button>' : ""}<button class="button primary" id="schedulePost" ${!readiness.ok || ["Scheduled", "Published"].includes(post.contentStatus) ? "disabled" : ""}>Schedule all approved</button></div></footer>`;
  bindPostEditor(post);
}
function editorSection(post, draft, active) {
  const copyFields = draft.channel === "Blog" ? `<label class="field"><span>Article title</span><input data-copy="title" data-channel="Blog" value="${esc(draft.title)}"></label><label class="field"><span>Summary</span><textarea rows="3" data-copy="summary" data-channel="Blog">${esc(draft.summary)}</textarea></label><label class="field"><span>Full article body</span><textarea class="article-body" rows="14" data-copy="body" data-channel="Blog">${esc(draft.body)}</textarea></label><div class="field-pair"><label class="field"><span>SEO title</span><input data-copy="seoTitle" data-channel="Blog" value="${esc(draft.seoTitle)}"></label><label class="field"><span>Slug</span><input data-copy="slug" data-channel="Blog" value="${esc(draft.slug)}"></label></div><label class="field"><span>Meta description</span><textarea rows="3" maxlength="200" data-copy="seoDescription" data-channel="Blog">${esc(draft.seoDescription)}</textarea></label><label class="field"><span>Public hero image URL</span><input type="url" data-copy="heroImageUrl" data-channel="Blog" value="${esc(draft.heroImageUrl)}" placeholder="https://example.com/hero.webp"><small>Required for publishing. JPEG, PNG or WebP under 3 MB.</small></label><label class="field"><span>Website link</span><input type="url" ${draft.remoteUrl ? "" : 'data-copy="link" data-channel="Blog"'} value="${esc(draft.remoteUrl || draft.link)}" placeholder="Created after publishing" ${draft.remoteUrl ? "readonly" : ""}></label>` : `<label class="field"><span>Caption</span><textarea rows="8" data-copy="caption" data-channel="${draft.channel}">${esc(draft.caption)}</textarea></label><label class="field"><span>Hashtags</span><input data-copy="hashtags" data-channel="${draft.channel}" value="${esc(draft.hashtags)}"></label><label class="field"><span>Link</span><input type="url" data-copy="link" data-channel="${draft.channel}" value="${esc(draft.link)}" placeholder="https://"></label>`;
  const schedule = canScheduleChannel(post, draft.channel);
  return `<section class="editor-workspace ${active ? "" : "hidden"}" data-review-panel="${draft.channel}" data-review-channel="${draft.channel}"><div class="editor-column editor-copy"><div class="channel-review-heading"><div><h2>${channelBadge(draft.channel)}</h2><small>${esc(draft.category)} · ${esc(draft.format)}</small></div>${pill(draft.status)}</div>${copyFields}<div class="editing-actions"><button class="button secondary" data-regenerate-copy="${draft.channel}">Regenerate ${draft.channel === "Blog" ? "article" : "caption"}</button><button class="button secondary approve-channel" data-channel="${draft.channel}" ${draft.status !== "Ready for Review" || draft.assets.some((asset) => asset.status !== "ready") ? "disabled" : ""}>${draft.status === "Ready for Review" ? "Approve channel" : "Approved"}</button><button class="button primary schedule-channel" data-channel="${draft.channel}" ${!schedule.ok || ["Scheduled", "Published"].includes(draft.status) ? "disabled" : ""}>${draft.status === "Scheduled" ? "Scheduled" : "Schedule channel"}</button></div><small class="workflow-hint">${schedule.reason}</small></div><aside class="editor-column preview-column"><div class="preview-heading"><div><strong>${draft.channel} preview</strong><small>${esc(draft.category)} · ${esc(draft.format)}</small></div>${draft.assets.length ? `<button class="text-button" data-regenerate-creative="${draft.channel}">Regenerate creative</button>` : ""}</div>${platformPreview(draft)}${draft.assets.length > 1 ? `<div class="creative-strip">${draft.assets.map((asset, index) => `<button class="${(activeSlides[draft.channel] || 0) === index ? "active" : ""}" data-slide-index="${index}" data-channel="${draft.channel}" title="${esc(asset.role)}"><img src="${esc(asset.url)}" alt=""></button>`).join("")}</div>` : ""}<p class="asset-tab-hint">Use the Assets tab to replace, upload, download or delete individual files.</p></aside></section>`;
}
function platformPreview(draft) {
  const index = Math.min(activeSlides[draft.channel] || 0, Math.max(0, draft.assets.length - 1)); const asset = draft.assets[index]; const copy = draft.channel === "Blog" ? draft.summary : draft.caption;
  return `<div class="platform-preview ${draft.channel.toLowerCase()}"><div class="preview-account">${brandIcon(draft.channel)}<div><strong>Webster Solutions</strong><small>${draft.channel}</small></div></div>${asset ? `<div class="preview-media"><img src="${esc(asset.url)}" alt="${esc(asset.role)}">${draft.assets.length > 1 ? `<button data-slide="prev" data-channel="${draft.channel}" aria-label="Previous slide">‹</button><button data-slide="next" data-channel="${draft.channel}" aria-label="Next slide">›</button><small>${index + 1}/${draft.assets.length}</small>` : ""}</div>` : ""}<p>${esc(copy)}</p>${draft.hashtags ? `<span>${esc(draft.hashtags)}</span>` : ""}</div>`;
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
  document.querySelector("#publishBlog")?.addEventListener("click", async (event) => {
    if (postDirty) saveEdits();
    const draft = findPost(post.id)?.channelDrafts.find((item) => item.channel === "Blog"); const button = event.currentTarget;
    button.disabled = true; button.textContent = "Preparing hero…";
    const tags = String(draft.hashtags || "").match(/#[\w-]+/g)?.map((tag) => tag.slice(1)) || [];
    try {
      const heroImageUrl = await ensureBlogHero(post.id, draft); button.textContent = "Publishing…";
      const result = await apiRequest("/api/blog", { method: "POST", body: JSON.stringify({ action: "publish", article: { title: draft.title, slug: draft.slug, excerpt: draft.summary, body: draft.body, category: draft.category, tags, heroImageUrl, seoTitle: draft.seoTitle, seoDescription: draft.seoDescription, status: "published", publishAt: new Date().toISOString(), target: "production" } }) });
      recordBlogPublication(post.id, result.publication); const buildFailed = result.publication.build === "not_started" || result.publication.live === "build_not_started"; const message = buildFailed ? "Blog saved, but the Webster build did not start." : result.publication.build === "started_by_hook" ? "Blog accepted. Webster started the build through its fallback hook." : "Blog accepted. Webster build started."; toast(message, buildFailed ? "error" : "success"); renderPostEditor();
    } catch (error) { button.disabled = false; button.textContent = "Publish Blog now"; toast(error.message, "error"); }
  });
  document.querySelector("#deletePost")?.addEventListener("click", async () => { if (!confirm(`Delete “${post.title}”? This cannot be undone.`)) return; const scheduledJobId = post.channelDrafts.find((draft) => draft.channel === "Blog")?.scheduledJobId; if (scheduledJobId) { try { await apiRequest("/api/blog", { method: "POST", body: JSON.stringify({ action: "cancel-schedule", jobId: scheduledJobId }) }); } catch (error) { if (error.status !== 409 && error.status !== 404) return toast(`Could not cancel the scheduled publish: ${error.message}`, "error"); } } deletePost(post.id); postDirty = false; route = "Posts"; renderShell(); toast(scheduledJobId ? "Scheduled article cancelled and removed." : "Post deleted."); });
}

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
async function watchBlogPublication(postId, url) {
  for (let attempt = 0; attempt < 18; attempt += 1) {
    if (attempt) await wait(5_000);
    try {
      const status = await apiRequest("/api/blog", { method: "POST", body: JSON.stringify({ action: "check-live", url }) });
      if (!status.live) continue;
      markBlogPublished(postId, { url });
      if (route === "Post" && selectedPostId === postId) renderPostEditor(); else if (["Overview", "Posts", "Calendar"].includes(route)) renderRoute();
      toast("Blog is live on Webster."); return true;
    } catch { return false; }
  }
  return false;
}
async function refreshBlogStatuses() {
  if (!currentUser) return;
  let changed = false;
  try { const response = await apiRequest("/api/blog"); changed = applyBlogJobs(response.jobs) || changed; } catch { return; }
  const pending = state.activities.flatMap((post) => post.channelDrafts.filter((draft) => draft.channel === "Blog" && draft.remoteUrl && draft.status !== "Published").map((draft) => ({ postId: post.id, url: draft.remoteUrl })));
  for (const item of pending.slice(0, 10)) {
    try { const status = await apiRequest("/api/blog", { method: "POST", body: JSON.stringify({ action: "check-live", url: item.url }) }); if (status.live) { markBlogPublished(item.postId, { url: item.url }); changed = true; } } catch { /* Keep the current state and retry later. */ }
  }
  if (changed) { if (route === "Post") renderPostEditor(); else renderRoute(); }
}
function startBlogStatusSync() { clearInterval(blogStatusTimer); void refreshBlogStatuses(); blogStatusTimer = setInterval(() => void refreshBlogStatuses(), 60_000); }
function bindPostOpen() {
  document.querySelectorAll("[data-open-post]:not([data-bound])").forEach((button) => { button.dataset.bound = "true"; button.addEventListener("click", () => { closeModal(true); openPost(button.dataset.openPost); }); });
  document.querySelectorAll("[data-quick]:not([data-bound])").forEach((button) => { button.dataset.bound = "true"; button.addEventListener("click", () => {
    const { quick, id } = button.dataset;
    if (quick === "edit" || quick === "reschedule") { openPost(id); if (quick === "reschedule") setTimeout(() => document.querySelector("#editPublishDate")?.focus(), 0); }
    if (quick === "duplicate") { const copy = duplicatePost(id); toast("Post duplicated as a new review draft."); openPost(copy.id); }
    if (quick === "delete" && confirm("Delete this post? This cannot be undone.")) { deletePost(id); renderRoute(); toast("Post deleted."); }
  }); });
}
function bindBdOpen() {
  document.querySelectorAll("[data-open-bd]:not([data-bound])").forEach((button) => { button.dataset.bound = "true"; button.addEventListener("click", () => { const id = button.dataset.openBd; closeModal(true); openBdActivity(id); }); });
}
function bindTodayActivityViews() {
  document.querySelectorAll("[data-view-bd]:not([data-bound])").forEach((button) => { button.dataset.bound = "true"; button.addEventListener("click", () => openTodayBdActivity(button.dataset.viewBd)); });
  document.querySelectorAll("[data-view-content]:not([data-bound])").forEach((button) => { button.dataset.bound = "true"; button.addEventListener("click", () => openTodayContentActivity(button.dataset.viewContent)); });
}
function bindCommon() {
  document.querySelectorAll("[data-open-generator]").forEach((button) => button.addEventListener("click", () => { closeModal(); openGenerator(); }));
  document.querySelectorAll("[data-open-blog]").forEach((button) => button.addEventListener("click", () => { closeModal(); openDirectBlog(); }));
  document.querySelectorAll("[data-route-link]").forEach((button) => button.addEventListener("click", () => navigate(button.dataset.routeLink)));
  document.querySelectorAll("[data-bd-category]").forEach((button) => button.addEventListener("click", () => openBdCategory(Number(button.dataset.bdCategory))));
  bindPostOpen();
  bindBdOpen();
  bindTodayActivityViews();
}
document.addEventListener("keydown", (event) => { if (event.key === "Escape" && !overlay.classList.contains("hidden")) closeModal(); });
window.addEventListener("beforeunload", (event) => { if (!postDirty) return; event.preventDefault(); event.returnValue = ""; });
async function initialize() {
  localStorage.removeItem("webster.wave.session.v1"); app.innerHTML = `<section class="login-shell"><div class="login-card login-loading" role="status"><img src="/brand/wave-momentum-mark.svg" alt=""><p>Checking administrator session…</p></div></section>`;
  try { const session = await apiRequest("/api/session", { redirectOnAuth: false }); currentUser = session.user; state.profile.email = currentUser.email; save(); renderShell(); startBlogStatusSync(); }
  catch { renderLogin(); }
}
initialize();
