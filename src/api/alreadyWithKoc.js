import { apiRequest, peekFresh } from "./client.js";
import { rawFetch, saveFile } from "./crmLeads.js";
import { toQueryString } from "../components/leads/leadFilters.js";

// Already with KOC (docs/API_REFERENCE.md section 21): the Vendor → KOC and Dhruva → KOC leads that
// were not saved because KOC already had the phone. Admins and view-only logins; vendor and Dhruva
// logins get 403. Repeatable filters (vendor_id, matched_source) repeat the key.
// filters: { date_from, date_to, flow, vendor_id: [], matched_source: [] }

const BASE = "/already-with-koc";
const withQuery = (path, query) => {
  const qs = toQueryString(query);
  return qs ? `${path}?${qs}` : path;
};

// GET /stats -> { uploaded_rows, new_saved, already_known, already_known_pct, by_source, checked_from,
// by_vendor, kwik_sync } (matched_source is ignored by the API, so it isn't sent)
const statsQuery = ({ matched_source: _ignored, ...filters } = {}) => filters;
export function getAlreadyWithKocStats(filters) {
  return apiRequest(withQuery(`${BASE}/stats`, statsQuery(filters)));
}
getAlreadyWithKocStats.peek = (filters) => peekFresh(withQuery(`${BASE}/stats`, statsQuery(filters)));

// GET /uploads -> { items, total, page, page_size }
export function listAlreadyWithKoc(query) {
  return apiRequest(withQuery(`${BASE}/uploads`, query));
}
listAlreadyWithKoc.peek = (query) => peekFresh(withQuery(`${BASE}/uploads`, query));

// GET /uploads/export: the same rows and filters, no paging (over 50,000 rows: 400)
export async function exportAlreadyWithKoc(format, filters) {
  const res = await rawFetch(`${BASE}/uploads/export`, { query: { format, ...filters } });
  return saveFile(res, `already_with_koc.${format}`);
}
