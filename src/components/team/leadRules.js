// Lead rules on the Team page (docs/API_REFERENCE.md section 22): partner rules and service
// conditions for spin leads. Pure, no React. Every time is India time.
import { formatDateTime } from "../shared/dates.js";

const IST_OFFSET_MS = 330 * 60 * 1000;
const pad = (n) => String(n).padStart(2, "0");
const INPUT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

// A moment -> "YYYY-MM-DDTHH:mm" in India time (a datetime-local input's value)
export function istInputValue(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  const ist = new Date(d.getTime() + IST_OFFSET_MS);
  return `${ist.getUTCFullYear()}-${pad(ist.getUTCMonth() + 1)}-${pad(ist.getUTCDate())}T${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())}`;
}

// The API's "2026-11-21T00:00:00+05:30" (any offset) -> "2026-11-21T00:00"; empty -> ""
export function toInputValue(iso) {
  if (!iso) return "";
  const text = String(iso);
  // No offset: already India time
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(text)) return text.slice(0, 16);
  return istInputValue(new Date(text));
}

// Now, in India time, for "From" (minute precision)
export const nowInputValue = (now = new Date()) => istInputValue(now);

// An input's value -> what the API takes: "YYYY-MM-DDTHH:mm" (no offset = India time); empty -> null
export const toApiTime = (value) => (value && INPUT.test(value) ? value : value ? String(value) : null);

// "21 Nov 2026, 12:00 am" or a fallback
export const timeText = (iso, fallback = "—") => formatDateTime(iso, fallback);

export const STATUS_LABELS = { active: "Active", upcoming: "Upcoming", ended: "Ended" };
export const STATUS_CLASSES = {
  active: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  upcoming: "bg-sky-50 text-sky-700 ring-sky-200",
  ended: "bg-gray-100 text-gray-600 ring-gray-200",
};
export const statusLabel = (s) => STATUS_LABELS[s] ?? (s || "—");

// Rules in reading order: active, then upcoming, then ended; by keyword, then start
const ORDER = { active: 0, upcoming: 1, ended: 2 };
export function sortRules(rules) {
  return [...(rules ?? [])].sort(
    (a, b) =>
      (ORDER[a.status] ?? 3) - (ORDER[b.status] ?? 3) ||
      String(a.keyword ?? "").localeCompare(String(b.keyword ?? ""), "en", { sensitivity: "base" }) ||
      String(a.active_from ?? "").localeCompare(String(b.active_from ?? "")),
  );
}

// The "All lead rules" summary: active and upcoming partner rules
export const currentRules = (rules) => sortRules((rules ?? []).filter((r) => r.status === "active" || r.status === "upcoming"));

// ── Service conditions ──
// keywords null/undefined: no condition (takes every spin lead); []: paused; else the keywords
export function conditionState(condition) {
  const k = condition?.keywords;
  if (k == null) return "all";
  if (Array.isArray(k) && k.length === 0) return "paused";
  return "keywords";
}
export const PAUSED_TEXT = "Paused — takes no Spin leads automatically";
export const ALL_TEXT = "Takes every Spin lead";
export function conditionText(condition) {
  const state = conditionState(condition);
  if (state === "all") return ALL_TEXT;
  if (state === "paused") return PAUSED_TEXT;
  return `Only leads naming: ${condition.keywords.join(", ")}`;
}

// A keyword as typed: spaces collapsed and trimmed
export const cleanKeyword = (text) => String(text ?? "").replace(/\s+/g, " ").trim();

// Add a chip (repeats, any case, are dropped); returns the new list
export function addKeyword(list, text) {
  const k = cleanKeyword(text);
  if (!k) return list;
  return list.some((x) => x.toLowerCase() === k.toLowerCase()) ? list : [...list, k];
}

// What Save does with the chips: none -> remove the condition (takes every Spin lead); else set them
export function conditionSave(chips) {
  const keywords = (chips ?? []).map(cleanKeyword).filter(Boolean);
  return keywords.length ? { action: "set", keywords } : { action: "remove" };
}

// Are the chips the same as the saved keywords (any case and order)?
export function sameKeywords(chips, saved) {
  const norm = (l) => [...new Set((l ?? []).map((x) => cleanKeyword(x).toLowerCase()))].sort().join("\n");
  return norm(chips) === norm(saved);
}

// ── Partner rules ──
// A new rule's body: { keyword, vendor_id, active_from, active_to }
export function newRuleBody(form, vendorId) {
  return {
    keyword: cleanKeyword(form.keyword),
    vendor_id: Number(form.vendor_id ?? vendorId),
    active_from: toApiTime(form.active_from) ?? undefined, // empty: the API's default, now
    active_to: toApiTime(form.active_to),
  };
}

// An edit's body: only the fields that changed (active_to: null = no end); {} when nothing changed
export function ruleChanges(rule, form) {
  const out = {};
  const keyword = cleanKeyword(form.keyword);
  if (keyword !== cleanKeyword(rule.keyword)) out.keyword = keyword;
  if (Number(form.vendor_id) !== Number(rule.vendor_id)) out.vendor_id = Number(form.vendor_id);
  if ((form.active_from || "") !== toInputValue(rule.active_from)) out.active_from = toApiTime(form.active_from);
  if ((form.active_to || "") !== toInputValue(rule.active_to)) out.active_to = toApiTime(form.active_to);
  return out;
}

// A rule as the edit form starts
export const ruleForm = (rule) => ({
  keyword: rule?.keyword ?? "",
  vendor_id: rule?.vendor_id != null ? String(rule.vendor_id) : "",
  active_from: toInputValue(rule?.active_from),
  active_to: toInputValue(rule?.active_to),
});

// Keyword suggestions: Spin's "Other wedding services" filter options [{ value, count }] -> values
export const keywordSuggestions = (options) =>
  [...new Set((options ?? []).map((o) => cleanKeyword(o?.value)).filter(Boolean))];

// Only active vendors may be picked for a rule
export const activeVendors = (vendors) => (vendors ?? []).filter((v) => v.is_active !== false);

// ── Change log ──
const ACTIONS = { created: "Created", updated: "Changed", ended: "Ended", set: "Set", removed: "Removed" };
function ruleSide(s) {
  if (!s) return "";
  const to = s.active_to ? timeText(s.active_to) : "no end";
  return `${s.keyword ?? "—"} (${timeText(s.active_from)} → ${to})`;
}
function conditionSide(s) {
  if (!s) return ALL_TEXT;
  return conditionText(s);
}
// One log entry -> { title, before, after }
export function logEntryText(e) {
  const what = e.kind === "service_condition" ? "Services it takes" : "Partner rule";
  const title = `${ACTIONS[e.action] ?? e.action ?? "Changed"} · ${what}`;
  const side = e.kind === "service_condition" ? conditionSide : ruleSide;
  return {
    title,
    before: e.before ? side(e.before) : "",
    after: e.after ? side(e.after) : "",
  };
}
