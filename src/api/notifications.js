import { apiRequest, hasFreshAnswer, peek } from "./client.js";

// The bell's numbers are reused for 25 s across pages (just under its 30 s polling, so each poll
// still asks the server); fresh: true (opening the bell) always asks
export const BELL_REUSE_MS = 25_000;

export function getNotifications({ page = 1, pageSize = 10 } = {}) {
  return apiRequest("/notifications", { query: { page, page_size: pageSize } });
}

export function getNotificationUnreadCount({ fresh = false } = {}) {
  return apiRequest("/notifications/unread-count", { reuseMs: fresh ? 0 : BELL_REUSE_MS });
}
// The reusable answer (no request), or undefined: lets a page change show the count at once
getNotificationUnreadCount.reusable = () =>
  hasFreshAnswer("/notifications/unread-count", { reuseMs: BELL_REUSE_MS }) ? peek("/notifications/unread-count") : undefined;

export function markNotificationRead(id) {
  return apiRequest(`/notifications/${encodeURIComponent(id)}/read`, { method: "POST" });
}

export function markAllNotificationsRead() {
  return apiRequest("/notifications/read-all", { method: "POST" });
}
