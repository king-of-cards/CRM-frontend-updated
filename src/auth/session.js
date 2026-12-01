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
