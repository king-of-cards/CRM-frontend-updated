// Lead rules on the Team page (docs/API_REFERENCE.md section 22): partner rules, service
// conditions and branch vendor rules for spin leads. Pure, no React. Every time is India time.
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

// ── Branch vendor rules ── (a branch's vendor for spin leads received in the rule's dates)
// active_from null = from the beginning; active_to null = no end
export const fromText = (iso) => (iso ? timeText(iso) : "From the beginning");
export const toText = (iso) => (iso ? timeText(iso) : "No end");

const byName = (a, b) => String(a ?? "").localeCompare(String(b ?? ""), "en", { sensitivity: "base" });
// Active, then upcoming, then ended; by branch, then start (from the beginning first)
export function sortBranchRules(rules) {
  return [...(rules ?? [])].sort(
    (a, b) =>
      (ORDER[a.status] ?? 3) - (ORDER[b.status] ?? 3) ||
      byName(a.branch_name, b.branch_name) ||
      String(a.active_from ?? "").localeCompare(String(b.active_from ?? "")),
  );
}

// The form: { branch_id, vendor_id, from_beginning, active_from, active_to } (inputs' values)
export const branchRuleForm = (rule, vendorId, now) => ({
  branch_id: rule?.branch_id != null ? String(rule.branch_id) : "",
  vendor_id: String(rule?.vendor_id ?? vendorId ?? ""),
  from_beginning: rule ? rule.active_from == null : false,
  active_from: rule ? toInputValue(rule.active_from) : nowInputValue(now),
  active_to: toInputValue(rule?.active_to),
});

// POST body: from the beginning sends no start
export function newBranchRuleBody(form) {
  const body = { branch_id: Number(form.branch_id), vendor_id: Number(form.vendor_id), active_to: toApiTime(form.active_to) };
  if (form.from_beginning) body.from_beginning = true;
  else if (form.active_from) body.active_from = toApiTime(form.active_from);
  return body;
}

// PATCH body: only what changed (active_from null = from the beginning, active_to null = no end)
export function branchRuleChanges(rule, form) {
  const out = {};
  if (Number(form.vendor_id) !== Number(rule.vendor_id)) out.vendor_id = Number(form.vendor_id);
  const from = form.from_beginning ? "" : form.active_from || "";
  if (form.from_beginning ? rule.active_from != null : from !== toInputValue(rule.active_from)) {
    out.active_from = form.from_beginning ? null : toApiTime(from);
  }
  if ((form.active_to || "") !== toInputValue(rule.active_to)) out.active_to = toApiTime(form.active_to);
  return out;
}

// The "Branch rules" summary: one row per branch with a rule in force or scheduled:
// { branch_id, branch_name, now: rule in force or null, next: the next rule to start or null }
export function branchRuleSummary(rules) {
  const byBranch = new Map();
  for (const r of rules ?? []) {
    if (r.status !== "active" && r.status !== "upcoming") continue;
    const row = byBranch.get(r.branch_id) ?? { branch_id: r.branch_id, branch_name: r.branch_name, now: null, next: null };
    if (r.status === "active") row.now = r;
    else if (!row.next || String(r.active_from ?? "") < String(row.next.active_from ?? "")) row.next = r;
    byBranch.set(r.branch_id, row);
  }
  return [...byBranch.values()].sort((a, b) => byName(a.branch_name, b.branch_name));
}

// The Branches page: what a vendor change from now does (docs: PATCH /branches/{id})
export const BRANCH_CHANGE_TEXT =
  "This ends the current rule now and starts a new one from now. Leads received before now keep their vendor.";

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
// A branch rule's dates and vendor; vendorName(id) names a vendor id (the entry's own when it matches)
function branchSide(s, e, vendorName) {
  if (!s) return "";
  const name = String(s.vendor_id) === String(e.vendor_id) && e.vendor_name ? e.vendor_name : vendorName?.(s.vendor_id) ?? `Vendor #${s.vendor_id}`;
  return `${name} (${fromText(s.active_from)} → ${s.active_to ? timeText(s.active_to) : "no end"})`;
}
// One log entry -> { title, before, after }. vendorName(id): optional, names vendors of branch rules.
export function logEntryText(e, vendorName) {
  if (e.kind === "branch_vendor") {
    const page = e.after?.from_branches_page ? " (Branches page)" : "";
    return {
      title: `${ACTIONS[e.action] ?? e.action ?? "Changed"} · Branch rule: ${e.branch_name ?? `Branch #${e.branch_id}`}${page}`,
      before: e.before ? branchSide(e.before, e, vendorName) : "",
      after: e.after ? branchSide(e.after, e, vendorName) : "",
    };
  }
  const what = e.kind === "service_condition" ? "Services it takes" : "Partner rule";
  const title = `${ACTIONS[e.action] ?? e.action ?? "Changed"} · ${what}`;
  const side = e.kind === "service_condition" ? conditionSide : ruleSide;
  return {
    title,
    before: e.before ? side(e.before) : "",
    after: e.after ? side(e.after) : "",
  };
}
