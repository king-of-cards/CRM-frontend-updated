// One place for every call to the FastAPI backend.
//
// How login works with this backend:
// - POST /auth/login returns a short-lived access token (15 min) in the JSON body,
//   and sets a long-lived refresh token as an HttpOnly cookie (the browser keeps it;
//   JavaScript can't read it, which is the point).
// - The access token is kept in memory only (this variable), never in localStorage.
// - When a request gets 401 (token expired or page reloaded), we call /auth/refresh
//   once, which uses the cookie to get a new access token, then retry the request.
// - Only a 401 from /auth/refresh means signed out (403: this site may not renew sessions;
//   5xx / no network: still signed in, tried again). See refreshSession.

import { VIEW_ONLY_EVENT, isViewOnlyError } from "../auth/permissions.js";

const API_BASE = import.meta.env.VITE_API_URL ?? "/api/v1";

let accessToken = null;
let refreshPromise = null;
let onSessionExpired = null;

export function setAccessToken(token) {
  accessToken = token;
}

export function hasAccessToken() {
  return Boolean(accessToken);
}

export function getAccessToken() {
  return accessToken;
}

// Called with the refresh outcome when the session has ended (401) or can't be renewed from this
// site (403); never for a server that is briefly unreachable
export function setSessionExpiredHandler(handler) {
  onSessionExpired = handler;
}

// A view-only login tried to change something (403 "View-only logins cannot change data."):
// tell the page frame, which shows a friendly toast (ViewOnlyToast). The error is still thrown.
export function notifyViewOnly(error) {
  if (!isViewOnlyError(error) || typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent(VIEW_ONLY_EVENT));
  } catch {
    // No CustomEvent (very old browsers): the page shows the error text instead
  }
}

export class ApiError extends Error {
  constructor(status, detail) {
    super(messageFrom(status, detail));
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

// FastAPI errors: { detail: "text" } or, for validation (422), { detail: [{ msg, loc }, ...] }
function messageFrom(status, detail) {
  if (typeof detail === "string" && detail) return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((d) => {
        const field = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : null;
        return field && field !== "body" ? `${field}: ${d.msg}` : d.msg;
      })
      .join(". ");
  }
  if (status === 0) return "Can't reach the server. Is the backend running?";
  return `Request failed (${status})`;
}

function buildUrl(path, query) {
  const url = `${API_BASE}${path}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") params.append(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

async function readBody(res) {
  if (res.status === 204) return null;
  const type = res.headers.get("content-type") || "";
  if (type.includes("application/json")) return res.json();
  const text = await res.text();
  return text || null;
}

// Get a new access token using the refresh cookie. Parallel callers share one request,
// because the backend rotates the refresh token on every use.
//
// refreshSession() -> { status, token, httpStatus, detail }:
//   "ok"          a new access token
//   "signed_out"  401: no cookie, or it is expired, revoked or reused. The only "you are signed out".
//   "forbidden"   403 (e.g. "Origin not allowed": this site's address is not in the backend's
//                 CORS_ORIGINS). The session can't be renewed from here, so it ends too, with a message.
//   "unavailable" 5xx, a proxy error or no network (the backend restarting, say): the user stays
//                 signed in; it was tried a few times, and the next request tries again.
let retryDelaysMs = [400, 1200, 2500];

// Tests: no waiting between tries
export function setRefreshRetryDelays(delays) {
  retryDelaysMs = delays;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function refreshOnce() {
  let res;
  try {
    res = await fetch(buildUrl("/auth/refresh"), { method: "POST", credentials: "include" });
  } catch {
    return { status: "unavailable", token: null, httpStatus: 0, detail: null };
  }
  if (res.ok) {
    try {
      const data = await res.json();
      if (data?.access_token) return { status: "ok", token: data.access_token, httpStatus: res.status, detail: null };
    } catch {
      // an answer that isn't the token (a proxy page, say): try again
    }
    return { status: "unavailable", token: null, httpStatus: res.status, detail: null };
  }
  let body = null;
  try {
    body = await readBody(res);
  } catch {
    // no readable body
  }
  const detail = body && typeof body === "object" ? body.detail : body;
  if (res.status === 401) return { status: "signed_out", token: null, httpStatus: 401, detail };
  if (res.status === 403) return { status: "forbidden", token: null, httpStatus: 403, detail };
  return { status: "unavailable", token: null, httpStatus: res.status, detail };
}

let lastRefresh = null;

// The last refresh's outcome (null before any)
export function lastRefreshOutcome() {
  return lastRefresh;
}

export function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      let outcome = await refreshOnce();
      for (const delay of retryDelaysMs) {
        if (outcome.status !== "unavailable") break;
        await wait(delay);
        outcome = await refreshOnce();
      }
      // Signed out or refused: forget the token. Unavailable: keep whatever we had.
      if (outcome.status === "ok") accessToken = outcome.token;
      else if (outcome.status !== "unavailable") accessToken = null;
      lastRefresh = outcome;
      return outcome;
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

// The new access token, or null (see refreshSession for why)
export async function refreshAccessToken() {
  const outcome = await refreshSession();
  return outcome.status === "ok" ? outcome.token : null;
}

// Did this refresh end the session (as opposed to the server being briefly unreachable)?
export const sessionEnded = (outcome) => outcome?.status === "signed_out" || outcome?.status === "forbidden";

// ── Response cache (makes pages open instantly) ─────────────────────────
// Every successful GET is remembered for this browser tab (memory + sessionStorage).
// Pages call peek() to show the last answer immediately, then fetch a fresh one.
// sessionStorage is cleared when the tab closes, and clearCache() runs on logout.
const CACHE_STORAGE_KEY = "crm-api-cache";
const CACHE_MAX_AGE_MS = 30 * 60 * 1000; // older answers are not shown
const CACHE_MAX_ENTRIES = 80;
let cache = null; // url -> { at, data }
let persistTimer = null;

function loadCache() {
  if (cache) return cache;
  cache = new Map();
  try {
    const saved = JSON.parse(sessionStorage.getItem(CACHE_STORAGE_KEY) || "[]");
    for (const [url, entry] of saved) cache.set(url, entry);
  } catch {
    // unreadable storage: start empty
  }
  return cache;
}

function persistCache() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    try {
      const entries = [...loadCache().entries()].sort((a, b) => b[1].at - a[1].at).slice(0, CACHE_MAX_ENTRIES);
      sessionStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // storage full or unavailable: memory cache still works
    }
  }, 300);
}

function remember(url, data) {
  loadCache().set(url, { at: Date.now(), data });
  persistCache();
}

// Last answer for this GET (or undefined). Same path + query as the request.
export function peek(path, query) {
  const hit = loadCache().get(buildUrl(path, query));
  return hit && Date.now() - hit.at < CACHE_MAX_AGE_MS ? hit.data : undefined;
}

// ── Brief reuse (no refetch on every navigation) ───────────────────────
// The same GET twice within FRESH_MS (e.g. leaving a page and coming back) gets the answer it
// just had instead of a new request, and identical GETs in flight share one request. Any change
// (POST / PATCH / PUT / DELETE, uploads) ends the reuse, so lists reload after a save as before.
// ?refresh=true (the dashboards' Refresh) always asks the server.
const FRESH_MS = 10_000;
let generation = 0; // goes up on every change; answers from an older generation aren't reused
const fresh = new Map(); // url -> { gen, at } of the last answer
const inflight = new Map(); // `${gen} ${url}` -> Promise

export function markDataChanged() {
  generation += 1;
}

// reuseMs: how long this answer may be reused (default FRESH_MS). Data that changes slowly asks for
// longer (the bell's counts: 25 s; filter options, vendors, branches, users: 60 s); 0 = always ask.
// Any change (generation) and logout (clearCache) end every window at once.
function freshAnswer(url, query, reuseMs = FRESH_MS) {
  if (typeof window === "undefined" || query?.refresh || !reuseMs) return undefined;
  const mark = fresh.get(url);
  const hit = loadCache().get(url);
  return mark && hit && mark.gen === generation && Date.now() - mark.at < reuseMs ? hit : undefined;
}

// Reference data that changes rarely (filter options, vendors, branches, users): reused for 60 s
// across pages; any change made in the app (or logout) ends the reuse at once, as for every GET
export const REFERENCE_REUSE_MS = 60_000;

// Lists, stats and dashboards: the cached answer only while apiRequest would reuse it (same request,
// no change made since, within FRESH_MS), so what's shown first is exactly what the request answers.
// An older answer isn't shown: with filters it could have fewer leads and a smaller total, which
// then "grew" when the fresh answer came (rows trickling in). Reference data still uses peek().
export function peekFresh(path, query) {
  return freshAnswer(buildUrl(path, query), query)?.data;
}

// Would apiRequest(path, { query, reuseMs }) answer from the reuse window (no request)?
export function hasFreshAnswer(path, { query, reuseMs = FRESH_MS } = {}) {
  return Boolean(freshAnswer(buildUrl(path, query), query, reuseMs));
}

export function clearCache() {
  inflight.clear();
  fresh.clear();
  generation += 1;
  loadCache().clear();
  try {
    sessionStorage.removeItem(CACHE_STORAGE_KEY);
  } catch {
    // nothing to clear
  }
}

/**
 * apiRequest("/users", { method: "POST", body: {...} })
 *   body  -> sent as JSON
 *   form  -> sent as application/x-www-form-urlencoded (used by /auth/login)
 *   query -> URL query parameters; empty values are skipped
 *   auth  -> attach the access token and retry once after a refresh on 401 (default true)
 *   reuseMs -> GET only: reuse an answer this recent (default 10 s; 0 = always ask the server)
 */
export function apiRequest(path, options = {}) {
  const { method = "GET", query, auth = true, reuseMs } = options;
  if (method !== "GET") {
    markDataChanged();
    return send(path, options).finally(markDataChanged);
  }
  if (!auth) return send(path, options);
  const url = buildUrl(path, query);
  const reuse = freshAnswer(url, query, reuseMs);
  if (reuse) return Promise.resolve(reuse.data);
  const gen = generation;
  const key = `${gen} ${url}`;
  if (inflight.has(key)) return inflight.get(key);
  const request = send(path, options)
    .then((data) => {
      fresh.set(url, { gen, at: Date.now() });
      return data;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, request);
  return request;
}

async function send(path, { method = "GET", body, form, query, auth = true, retry: allowRetry = true } = {}) {
  let retry = allowRetry;
  const headers = { Accept: "application/json" };
  let payload;

  if (form) {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    payload = new URLSearchParams(form);
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }

  // No token yet (page just loaded): get one first instead of failing with 401 and retrying
  if (auth && !accessToken && retry) {
    const outcome = await refreshSession();
    if (outcome.status === "unavailable") throw new ApiError(outcome.httpStatus, outcome.detail); // still signed in
    if (outcome.status !== "ok") retry = false; // no session: one request, no second refresh
  }

  if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let res;
  try {
    res = await fetch(buildUrl(path, query), { method, headers, body: payload, credentials: "include" });
  } catch {
    throw new ApiError(0, null);
  }

  if (res.status === 401 && auth) {
    if (retry) {
      const outcome = await refreshSession();
      if (outcome.status === "ok") return send(path, { method, body, form, query, auth, retry: false });
    }
    // Only a refresh that was refused ends the session; a server that is briefly down does not
    if (!accessToken && sessionEnded(lastRefresh)) onSessionExpired?.(lastRefresh);
  }

  const data = await readBody(res);
  if (!res.ok) {
    const error = new ApiError(res.status, data && typeof data === "object" ? data.detail : data);
    notifyViewOnly(error);
    throw error;
  }
  if (method === "GET" && auth) remember(buildUrl(path, query), data);
  return data;
}