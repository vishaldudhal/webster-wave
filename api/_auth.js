import { parseCookies } from "./_vault.js";

const requiredEnv = (name, env = process.env) => {
  const value = env[name];
  if (!value) throw Object.assign(new Error(`Authentication is not configured (${name}).`), { statusCode: 503 });
  return value;
};
const authUrl = (path, env) => `${requiredEnv("SUPABASE_URL", env).replace(/\/$/, "")}/auth/v1/${path}`;
const serviceKey = (env) => requiredEnv("SUPABASE_SERVICE_ROLE_KEY", env);
const secure = (env) => env.NODE_ENV === "production" || env.VERCEL ? "; Secure" : "";
const cookie = (name, value, maxAge, env) => `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure(env)}`;
const sessionCookies = (payload, env) => [cookie("wave_access", payload.access_token, Math.max(60, Number(payload.expires_in || 3600)), env), cookie("wave_refresh", payload.refresh_token, 2592000, env)];
export const clearSessionCookies = (env = process.env) => [cookie("wave_access", "", 0, env), cookie("wave_refresh", "", 0, env)];

async function authRequest(path, options = {}, env = process.env) {
  let response;
  try { response = await fetch(authUrl(path, env), { ...options, signal: AbortSignal.timeout(12000), headers: { apikey: serviceKey(env), "Content-Type": "application/json", ...(options.headers || {}) } }); }
  catch { throw Object.assign(new Error("Authentication service timed out. Please retry."), { statusCode: 503 }); }
  return response;
}

export async function signInWithPassword(email, password, env = process.env) {
  const response = await authRequest("token?grant_type=password", { method: "POST", body: JSON.stringify({ email: String(email || "").trim(), password: String(password || "") }) }, env);
  if (!response.ok) throw Object.assign(new Error("Invalid email or password."), { statusCode: 401 });
  const payload = await response.json();
  if (!payload.user?.id || !payload.access_token || !payload.refresh_token) throw Object.assign(new Error("Supabase returned an invalid session."), { statusCode: 502 });
  return { user: payload.user, cookies: sessionCookies(payload, env) };
}

async function getUser(accessToken, env) {
  if (!accessToken) return null;
  const response = await authRequest("user", { method: "GET", headers: { Authorization: `Bearer ${accessToken}` } }, env);
  return response.ok ? response.json() : null;
}

async function refreshSession(refreshToken, env) {
  if (!refreshToken) return null;
  const response = await authRequest("token?grant_type=refresh_token", { method: "POST", body: JSON.stringify({ refresh_token: refreshToken }) }, env);
  if (!response.ok) return null;
  const payload = await response.json();
  return payload.user?.id && payload.access_token && payload.refresh_token ? { user: payload.user, cookies: sessionCookies(payload, env) } : null;
}

export async function requireAdmin(req, env = process.env) {
  const cookies = parseCookies(req.headers.cookie); const user = await getUser(cookies.wave_access, env);
  if (user?.id) return { user, cookies: [] };
  const refreshed = await refreshSession(cookies.wave_refresh, env);
  if (refreshed) return refreshed;
  throw Object.assign(new Error("Your session has expired. Sign in again."), { statusCode: 401, clearCookies: true });
}

export async function revokeSession(req, env = process.env) {
  const accessToken = parseCookies(req.headers.cookie).wave_access;
  if (accessToken) await authRequest("logout", { method: "POST", headers: { Authorization: `Bearer ${accessToken}` } }, env).catch(() => {});
}

export function setCookies(res, values = []) {
  if (!values.length) return;
  const existing = res.getHeader?.("Set-Cookie"); const current = existing ? (Array.isArray(existing) ? existing : [existing]) : [];
  res.setHeader("Set-Cookie", [...current, ...values]);
}

export const publicUser = (user) => ({ id: user.id, email: user.email || "" });
