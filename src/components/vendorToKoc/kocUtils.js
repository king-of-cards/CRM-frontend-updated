// Vendors → KOC helpers (docs/API_REFERENCE.md section 11). Pure, no React.
import { toQueryString } from "../leads/leadFilters.js";
import { displayPhone } from "../shared/contact.js";
import { formatDateTime, formatDay } from "../shared/dates.js";
import { DUPLICATE_TEXT } from "../shared/duplicates.js";

export const KOC_PATH = "/vendor-to-koc";

// Update statuses, with the labels the export uses. null (no status yet) = "Pending".
export const STATUSES = [
  { value: "converted", label: "Converted" },
  { value: "not_converted", label: "Not converted" },
  { value: "purchased_elsewhere", label: "Already purchased somewhere else" },
  { value: "purchased_with_us", label: "Already purchased with us" },
  { value: "will_call_back", label: "Will call back" },
  { value: "did_not_pick_call", label: "Did not pick call" },
  { value: "interested", label: "Interested" },
  { value: "not_interested", label: "Not interested" },
];
export const PENDING = "pending";
export const statusLabel = (v) =>
  v == null || v === PENDING ? "Pending" : (STATUSES.find((s) => s.value === v)?.label ?? v);
// Filter values behind the dashboard's funnel steps
export const UPDATED = STATUSES.map((s) => s.value);
export const ENGAGED = ["interested", "will_call_back", "converted"];

export const SOURCES = [
  { value: "bulk_upload", label: "Bulk upload" },
  { value: "manual", label: "Manual" },
];
export const sourceLabel = (v) => SOURCES.find((s) => s.value === v)?.label ?? v;

// "2026-12-13" -> "13 Dec 2026" (as the list screens and exports); anything else as given
export function dayText(value) {
  return formatDay(value, "—");
}

// ISO date-time -> "14 Nov 2026, 10:30 am" (India time)
export function dateTimeText(iso) {
  return formatDateTime(iso, "—");
}

// Stored as 10 digits; shown as +91XXXXXXXXXX
// Indian numbers as 10 digits, others in full; "—" when empty
export const phoneText = (p) => displayPhone(p) || "—";

// A preview's valid date (YYYY-MM-DD) as a file accepts it (DD-MM-YYYY); other text unchanged
export function fileDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? ""));
  return m ? `${m[3]}-${m[2]}-${m[1]}` : (value ?? "");
}

function csvCell(value) {
  const text = value == null ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// Rows -> a CSV for POST /upload/preview (the re-check). Nothing is saved.
export function rowsToKocCsv(rows) {
  const lines = ["Name,Date,Phone,City"];
  for (const r of rows) lines.push([r.name, fileDate(r.date), r.phone, r.city].map(csvCell).join(","));
  return `${lines.join("\r\n")}\r\n`;
}

// The re-check's rows are numbered 2, 3, … (row 1 is the header): put the file's rows back
export function mapKocRecheck(sent, checked) {
  const original = new Map(sent.map((r, i) => [i + 2, r.row]));
  return checked.map((r) => ({ ...r, row: original.get(r.row) ?? r.row }));
}

// A row's errors for one field, exactly as the API sent them
export const fieldErrors = (row, field) =>
  (row.errors ?? []).filter((e) => e.field === field).map((e) => e.message);

// The kind of preview row: "duplicate", "invalid" (errors), "already" (already with KOC: valid and
// not a duplicate, but KOC has the phone, so it is never saved; docs section 21) or "valid". A
// duplicate wins over field errors (docs section 4: existing > in_file > errors); its errors are still
// listed, for information.
export const rowKind = (r) =>
  r.duplicate ? "duplicate" : (r.errors ?? []).length ? "invalid" : r.already_with_koc ? "already" : "valid";

// Upload previews of both flows (Vendor → KOC and Dhruva → KOC, docs sections 11, 13 and 21): a
// duplicate is only a row repeating an earlier row of the same file; a phone saved anywhere is
// "already present" instead.
export const KIND_LABELS = {
  valid: "Valid",
  no_phone: "Valid",
  invalid: "Needs fixing",
  duplicate: "Repeated in file",
  already: "Already present",
};
export const ALREADY_PRESENT_TEXT = "Already present in our database (skipped)";

// "Repeated in this file, same as row 4" (the API's own message wins)
export function repeatedInFileText(duplicate) {
  if (duplicate && typeof duplicate === "object" && typeof duplicate.message === "string" && duplicate.message.trim()) {
    return duplicate.message.trim();
  }
  if (typeof duplicate === "string" && duplicate.trim()) return duplicate.trim();
  const row = duplicate && typeof duplicate === "object" ? duplicate.duplicate_of_row : null;
  return row != null ? `Repeated in this file, same as row ${row}` : "Repeated in this file";
}

// The rows a submit sends: the new ones and the already present ones (the API records those and
// counts them in the WhatsApp upload summary; it never saves them). kinds: what counts as new.
export const rowsToSend = (rows, kindOf, newKinds = ["valid"]) =>
  rows.filter((r) => newKinds.includes(kindOf(r)) || kindOf(r) === "already");

// The submit button: "Submit 3 new leads", or "Submit (0 new)" when only already present rows go
export function submitLabel(newCount, alreadyCount) {
  if (!newCount && alreadyCount) return "Submit (0 new)";
  return `Submit ${newCount} new ${newCount === 1 ? "lead" : "leads"}`;
}

// The bulk save's result line: "3 new saved, 2 already present (not added)"
export const savedResultText = (added, already) =>
  `${Number(added ?? 0)} new saved, ${Number(already ?? 0)} already present (not added)`;

// Did a single add answer "already with KOC" (409 { code: "already_with_koc", message })?
export const isAlreadyWithKocError = (err) =>
  err?.status === 409 && (err?.detail?.code === "already_with_koc" || err?.code === "already_with_koc");

// Error text from an ApiError for these endpoints, without matching on the text:
// detail can be a string, or a list of { field, message } (lead rules) or { loc, msg } (FastAPI)
export function kocErrors(err) {
  const d = err?.detail;
  const fields = {};
  let message = "";
  if (Array.isArray(d)) {
    for (const e of d) {
      const field = e.field ?? (Array.isArray(e.loc) ? e.loc[e.loc.length - 1] : null);
      const text = e.message ?? e.msg ?? "";
      if (field) fields[field] = fields[field] ? `${fields[field]} ${text}` : text;
      else message = message ? `${message} ${text}` : text;
    }
    if (!message && !Object.keys(fields).length) message = err.message;
  } else if (d && typeof d === "object" && typeof d.message === "string" && d.message) {
    message = d.message;
  } else if (err?.status === 409 && !(typeof d === "string" && d)) {
    message = DUPLICATE_TEXT;
  } else {
    message = typeof d === "string" && d ? d : (err?.message ?? "Something went wrong.");
  }
  return { fields, message };
}

// A link to the list with these filters and a period ({ all } = no dates)
export function kocListLink(filters, period) {
  const q = { ...filters };
  if (period && !period.all) {
    q.date_from = period.from;
    q.date_to = period.to;
  }
  const qs = toQueryString(q);
  return qs ? `${KOC_PATH}?${qs}` : KOC_PATH;
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const leadsText = (n) => plural(n, "lead", "leads");
