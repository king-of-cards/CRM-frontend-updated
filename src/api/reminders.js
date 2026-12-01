import { apiRequest, hasFreshAnswer } from "./client.js";
import { BELL_REUSE_MS } from "./notifications.js";

// GET /reminders/follow-ups?days&sources (admins, vendors) or GET /dhruva/reminders/follow-ups?days&sources
// (admins, view-only, Dhruva logins; sources = dhruva or koc_to_dhruva, docs section 18).
// sources: an array of source names, sent comma-separated; left out when empty.
// Reused for 25 s across pages (the bell and the dashboard card ask for the same thing; both poll
// every 30 s, so each poll still asks the server); fresh: true always asks.
export function getFollowUpReminders({ days = 7, dhruva = false, sources = [], fresh = false } = {}) {
  const { path, query } = followUpRequest({ days, dhruva, sources });
  return apiRequest(path, { query, reuseMs: fresh ? 0 : BELL_REUSE_MS });
}
// Is there a reusable answer (no request needed)?
getFollowUpReminders.reusable = (params = {}) => {
  const { path, query } = followUpRequest(params);
  return hasFreshAnswer(path, { query, reuseMs: BELL_REUSE_MS });
};

function followUpRequest({ days = 7, dhruva = false, sources = [] } = {}) {
  const list = (sources ?? []).filter(Boolean);
  return {
    path: dhruva ? "/dhruva/reminders/follow-ups" : "/reminders/follow-ups",
    query: { days, sources: list.length ? list.join(",") : undefined },
  };
}
