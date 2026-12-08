// Already with KOC page helpers (docs/API_REFERENCE.md section 21). Pure, no React.
import { formatDateTime, formatDay } from "../components/shared/dates.js";

// Where KOC already had the phone, in the API's order. dhruva / vendor_to_koc: a phone already saved
// in Dhruva → KOC or Vendors → KOC (re-uploads of a flow's own leads too)
export const MATCHED_SOURCES = [
  { value: "kwik", label: "Kwik" },
  { value: "spin", label: "Spin" },
  { value: "whatsapp", label: "International" },
  { value: "wedding", label: "Wedding" },
  { value: "wedding_planner", label: "Wedding planner" },
  { value: "dhruva", label: "Dhruva → KOC" },
  { value: "vendor_to_koc", label: "Vendors → KOC" },
];
export const matchedSourceLabel = (v) => MATCHED_SOURCES.find((s) => s.value === v)?.label ?? (v || "—");

export const FLOWS = [
  { value: "vendor_to_koc", label: "Vendor → KOC" },
  { value: "dhruva", label: "Dhruva → KOC" },
];
export const flowLabel = (v) => FLOWS.find((f) => f.value === v)?.label ?? (v || "—");

export const PAGE_SIZES = [10, 25, 50, 100];
export const DEFAULT_PAGE_SIZE = 25;

const count = (n) => Number(n ?? 0).toLocaleString("en-IN");
const pct = (n) => `${Number(n ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 1 })}%`;

// URL ?date_from=&date_to=&flow=&vendor_id=…&matched_source=…&page=&page_size= -> filters + paging.
// The period: no date = Today (India time, `today`); ?period=all = All time (no dates sent).
export function filtersFromSearch(params, today = "") {
  const flow = params.get("flow");
  const size = Number(params.get("page_size"));
  const all = params.get("period") === "all";
  const from = params.get("date_from") || "";
  const to = params.get("date_to") || "";
  const noDate = !all && !from && !to;
  return {
    date_from: all ? "" : noDate ? today : from,
    date_to: all ? "" : noDate ? today : to,
    flow: FLOWS.some((f) => f.value === flow) ? flow : "",
    vendor_id: params.getAll("vendor_id").filter(Boolean),
    matched_source: params.getAll("matched_source").filter((s) => MATCHED_SOURCES.some((m) => m.value === s)),
    page: Math.max(1, Number.parseInt(params.get("page"), 10) || 1),
    page_size: PAGE_SIZES.includes(size) ? size : DEFAULT_PAGE_SIZE,
  };
}

// The filters the API reads (no paging), empty ones left out
export function apiFilters(f) {
  const out = {};
  if (f.date_from) out.date_from = f.date_from;
  if (f.date_to) out.date_to = f.date_to;
  if (f.flow) out.flow = f.flow;
  if (f.vendor_id?.length) out.vendor_id = f.vendor_id;
  if (f.matched_source?.length) out.matched_source = f.matched_source;
  return out;
}

// Filters + paging -> URL search params (page 1, the default size and the default period, Today,
// are left out; All time is ?period=all)
export function filtersToSearch(f, today = "") {
  const params = new URLSearchParams();
  const isToday = Boolean(today) && f.date_from === today && f.date_to === today;
  if (!f.date_from && !f.date_to) params.set("period", "all");
  for (const [k, v] of Object.entries(apiFilters(f))) {
    if (isToday && (k === "date_from" || k === "date_to")) continue;
    for (const item of [].concat(v)) params.append(k, item);
  }
  if (f.page > 1) params.set("page", String(f.page));
  if (f.page_size && f.page_size !== DEFAULT_PAGE_SIZE) params.set("page_size", String(f.page_size));
  return params;
}

// A vendor tile's filter: Dhruva = the Dhruva flow; a vendor = that vendor in the Vendor → KOC flow
export function tileFilter(tile) {
  if (tile?.flow === "dhruva") return { flow: "dhruva", vendor_id: [] };
  return { flow: "vendor_to_koc", vendor_id: tile?.vendor_id != null ? [String(tile.vendor_id)] : [] };
}

// Is this tile the one the filters show?
export function tileActive(tile, f) {
  if (tile?.flow === "dhruva") return f.flow === "dhruva";
  return f.vendor_id.length === 1 && f.vendor_id[0] === String(tile?.vendor_id);
}

// The KPI cards: uploaded, new saved, already known (with %), then one per matched source
export function kpiCardsOf(stats) {
  const s = stats ?? {};
  const bySource = new Map((s.by_source ?? []).map((b) => [b.source, b]));
  return [
    { key: "uploaded", label: "Uploaded", value: count(s.uploaded_rows) },
    { key: "new_saved", label: "New saved", value: count(s.new_saved) },
    { key: "already_known", label: "Already known", value: count(s.already_known), hint: `${pct(s.already_known_pct)} of uploaded` },
    ...MATCHED_SOURCES.map((m) => {
      const b = bySource.get(m.value);
      return { key: m.value, label: `By ${m.label}`, value: count(b?.count), hint: `${pct(b?.pct)} of uploaded` };
    }),
  ];
}

// Each KPI card's colour (the dashboards' Kpi gradient), by card key; the icons are in the page
export const KPI_GRADIENTS = {
  uploaded: "from-brand-600 to-brand-800",
  new_saved: "from-teal-500 to-teal-700",
  already_known: "from-amber-500 to-orange-600",
  kwik: "from-sky-500 to-sky-700",
  spin: "from-indigo-500 to-indigo-700",
  whatsapp: "from-cyan-500 to-cyan-700",
  wedding: "from-rose-500 to-rose-700",
  wedding_planner: "from-violet-500 to-violet-700",
  dhruva: "from-amber-400 to-amber-600",
  vendor_to_koc: "from-emerald-500 to-emerald-700",
};

// "Kwik last synced 3 Dec 2026, 12:50 pm · 53,409 contacts" (India time) and whether to warn
// (stale: no successful sync, or older than stale_after_minutes)
export function kwikSyncText(sync) {
  if (!sync) return null;
  const when = sync.last_success_at ? formatDateTime(sync.last_success_at) : "never";
  const text = `Kwik last synced ${when} · ${count(sync.contacts)} contacts`;
  const stale = Boolean(sync.stale) || !sync.last_success_at;
  const warning = stale
    ? sync.last_success_at
      ? `Kwik data is more than ${count(sync.stale_after_minutes ?? 60)} minutes old, so Kwik matches use older data.`
      : "Kwik has not synced yet, so Kwik matches use older data or none."
    : "";
  return { text, stale, warning };
}

// Whose lead a Vendors → KOC match is ("Phodeo"; the API sends it to admins and view-only logins)
export const matchedVendorText = (row) =>
  row?.matched_source === "vendor_to_koc" && row?.matched_vendor_name ? row.matched_vendor_name : "";

// The note under the KPI cards
export const KPI_NOTE =
  "Matched source filters the list only. A duplicate is a row repeated in the same file: duplicates and rows with errors aren't counted. Re-uploads of a flow's own leads count as already known (Dhruva → KOC, Vendors → KOC).";

// "Checked since 3 Dec 2026"
export const checkedFromText = (day) => (day ? `Checked since ${formatDay(day)}` : "");
