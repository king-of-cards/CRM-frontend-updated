// The saved login of this tab (sessionStorage), for the fast start in AuthProvider, and what a
// logout clears. Pure, no React.
import { clearCache } from "../api/client.js";

const USER_KEY = "crm-user";

export function savedUser() {
  try {
    return JSON.parse(sessionStorage.getItem(USER_KEY) || "null");
  } catch {
    return null;
  }
}

export function saveUser(user) {
  try {
    if (user) sessionStorage.setItem(USER_KEY, JSON.stringify(user));
    else sessionStorage.removeItem(USER_KEY);
  } catch {
    // storage unavailable: just no fast start next time
  }
}

// Logout (or a session that can't be renewed): forget the saved user and every cached or reused
// answer (lists, the bell's counts, filter options, vendors…), so the next login never sees them
export function endSession() {
  saveUser(null);
  clearCache();
}

// Why the last session ended, shown once on the login page (this tab only)
const NOTICE_KEY = "crm-session-notice";

export function setSessionNotice(text) {
  try {
    if (text) sessionStorage.setItem(NOTICE_KEY, text);
    else sessionStorage.removeItem(NOTICE_KEY);
  } catch {
    // storage unavailable: no notice
  }
}

export function takeSessionNotice() {
  try {
    const text = sessionStorage.getItem(NOTICE_KEY);
    sessionStorage.removeItem(NOTICE_KEY);
    return text || "";
  } catch {
    return "";
  }
}

// The login page's line for a refresh the backend refused with 403 (refreshSession's "forbidden"),
// with the API's text as returned. "Origin not allowed": name the address to add to CORS_ORIGINS.
export function refusedRefreshMessage(outcome, origin) {
  const detail = typeof outcome?.detail === "string" && outcome.detail ? outcome.detail : "Request failed (403)";
  if (/origin/i.test(detail) && origin) {
    return `${detail}: the backend doesn't accept session renewals from ${origin}, so every reload signs you out. Add "${origin}" to CORS_ORIGINS in the backend's .env and restart it.`;
  }
  return `Your session couldn't be renewed: ${detail}`;
}
