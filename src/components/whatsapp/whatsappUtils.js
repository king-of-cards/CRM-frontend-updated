// WhatsApp settings (docs/API_REFERENCE.md sections 20, 25 and 29): labels, form bodies and texts.
// Pure, no React.
import { formatDateTime } from "../shared/dates.js";

// The four alert types, in the API's order (section 29)
export const ALERT_TYPES = [
  { key: "upload_summary", label: "Upload summary" },
  { key: "store_visit", label: "Store visit" },
  { key: "vendor_lead", label: "Vendor: new lead" },
  { key: "vendor_bulk", label: "Vendor: several new leads" },
];
export const ALERT_KEYS = ALERT_TYPES.map((a) => a.key);
export const alertLabel = (key) => ALERT_TYPES.find((a) => a.key === key)?.label ?? key ?? "—";

// Test send: any of the four (a contact's Test menu)
export const TEST_TEMPLATES = ALERT_TYPES.map((a) => ({ value: a.key, label: a.label }));

// Message kinds. vendor_lead / vendor_bulk: rows from the old admin alerts (no longer sent)
export const MESSAGE_KINDS = {
  upload_summary: "Upload summary",
  store_visit: "Store visit",
  vendor_assigned: "Vendor assigned",
  vendor_assigned_bulk: "Vendor assigned (several leads)",
  test: "Test",
  vendor_lead: "New lead (old)",
  vendor_bulk: "Bulk upload (old)",
};
export const kindLabel = (kind) => MESSAGE_KINDS[kind] ?? kind ?? "—";

// The message log's Kind filter
export const KIND_FILTERS = [
  { value: "upload_summary", label: "Upload summary" },
  { value: "store_visit", label: "Store visit" },
  { value: "vendor_assigned", label: "Vendor assigned" },
  { value: "vendor_assigned_bulk", label: "Vendor assigned (several leads)" },
];
// recipient_type: admin = a KOC contact, dhruva = a Dhruva contact, vendor = a vendor's contact
export const RECIPIENT_TYPES = [
  { value: "admin", label: "KOC contacts" },
  { value: "dhruva", label: "Dhruva contacts" },
  { value: "vendor", label: "Vendor contacts" },
];

const p = (m, i) => {
  const v = (m.parameters ?? [])[i];
  return v == null || v === "" ? "-" : String(v);
};

// One line about what the message said, from its template parameters
export function messageSummary(m) {
  switch (m?.kind) {
    case "upload_summary":
      return `${p(m, 0)} · ${p(m, 1)} shared, ${p(m, 2)} already with KOC, ${p(m, 3)} uploaded`;
    case "store_visit":
      return `${p(m, 0)} · ${p(m, 1)} · ${p(m, 2)} · ${p(m, 3)}`;
    case "vendor_assigned":
      return `${p(m, 0)} · ${p(m, 1)} · ${p(m, 4)} · ${p(m, 3)}`;
    case "vendor_assigned_bulk":
      return `${p(m, 1)} · ${p(m, 2)} leads (${p(m, 3)})`;
    case "vendor_lead":
      return `${p(m, 0)} · ${p(m, 2)}`;
    case "vendor_bulk":
      return `${p(m, 1)} · ${p(m, 2)} leads`;
    default:
      return (m?.parameters ?? []).join(", ");
  }
}

// ── Templates ──
// Ready to send: on and with an id (the API's `ready`, else worked out)
export const templateReady = (t) =>
  Boolean(t) && (t.ready ?? (Boolean(t.enabled) && t.template_id != null && String(t.template_id).trim() !== ""));

// { alert_type: template } from GET /templates (or /status's templates)
export const templatesByType = (templates) =>
  Object.fromEntries((Array.isArray(templates) ? templates : []).map((t) => [t.alert_type, t]));

// The template edit form -> only what changed ({} = nothing to send). An empty id is null.
export function templateChanges(template, form) {
  const changes = {};
  const id = String(form.template_id ?? "").trim();
  const nextId = id === "" ? null : id;
  if (nextId !== (template?.template_id == null ? null : String(template.template_id))) changes.template_id = nextId;
  const language = String(form.language ?? "").trim();
  if (language && language !== (template?.language ?? "")) changes.language = language;
  return changes;
}

// The parameters as the API returns them: ["{{1}} vendor", ...] or [{ name / n, description }]
export function parameterLines(parameters) {
  if (!parameters) return [];
  if (!Array.isArray(parameters)) {
    if (typeof parameters === "object") return Object.entries(parameters).map(([k, v]) => `${k} ${v}`);
    return [String(parameters)];
  }
  return parameters.map((x, i) => {
    if (x == null) return `{{${i + 1}}}`;
    if (typeof x !== "object") return String(x);
    const n = x.placeholder ?? x.name ?? x.n ?? x.index ?? i + 1;
    const tag = String(n).startsWith("{{") ? String(n) : `{{${n}}}`;
    const text = x.description ?? x.label ?? x.value ?? "";
    return text ? `${tag} ${text}` : tag;
  });
}

// ── Contacts ──
// Owners (section 29): KOC, Dhruva or a vendor. In forms and filters one key: "koc", "dhruva" or
// "vendor:<id>". Contacts from before the owner field: KOC when vendor_id is null, else a vendor.
export const VENDOR_ALERT_KEYS = ["vendor_lead", "vendor_bulk"];
export const isVendorAlert = (key) => VENDOR_ALERT_KEYS.includes(key);

export function ownerKeyOf(contact) {
  const owner = contact?.owner ?? (contact?.vendor_id == null ? "koc" : "vendor");
  return owner === "vendor" ? `vendor:${contact?.vendor_id}` : owner;
}
export const isDhruva = (contactOrKey) => (typeof contactOrKey === "string" ? contactOrKey : ownerKeyOf(contactOrKey)) === "dhruva";
const vendorIdOfKey = (key) => (String(key ?? "").startsWith("vendor:") ? String(key).slice(7) : null);

// The alert types an owner can get: Dhruva never gets the two vendor ones
export const alertTypesFor = (ownerKey) => (ownerKey === "dhruva" ? ALERT_TYPES.filter((a) => !isVendorAlert(a.key)) : ALERT_TYPES);

// A template's test send: Dhruva contacts only for upload summary and store visit (else 422)
export const testContactsFor = (alertType, contacts) =>
  isVendorAlert(alertType) ? (contacts ?? []).filter((c) => !isDhruva(c)) : (contacts ?? []);

// "KOC", "Dhruva" or the vendor's name
export function ownerLabel(contact, vendorName) {
  const key = ownerKeyOf(contact);
  if (key === "koc") return "KOC";
  if (key === "dhruva") return "Dhruva";
  return contact?.vendor_name ?? vendorName?.(contact?.vendor_id) ?? `Vendor #${contact?.vendor_id}`;
}

// The toggles a new contact gets when none are chosen (the API's defaults): KOC and Dhruva →
// upload summary and store visit; a vendor's → all four
export function defaultAlerts(ownerKey) {
  const vendor = vendorIdOfKey(ownerKey) != null;
  return { upload_summary: true, store_visit: true, vendor_lead: vendor, vendor_bulk: vendor };
}

// The add / edit form of a contact (owner as a key; branch ids as strings)
export function contactForm(contact) {
  const c = contact ?? {};
  const owner = contact ? ownerKeyOf(c) : "koc";
  return {
    name: c.name ?? "",
    phone: c.phone ?? "",
    owner,
    all_branches: c.all_branches ?? true,
    branch_ids: (c.branch_ids ?? []).map(String),
    is_active: c.is_active ?? true,
    alerts: { ...defaultAlerts(owner), ...(c.alerts ?? {}) },
  };
}

const idValue = (v) => (/^\d+$/.test(String(v)) ? Number(v) : v);

// The owner as the API takes it: { owner: "koc" }, { owner: "dhruva" } or { owner: "vendor", vendor_id }
export function ownerBody(ownerKey) {
  const vendorId = vendorIdOfKey(ownerKey);
  if (vendorId != null) return { owner: "vendor", vendor_id: idValue(vendorId) };
  return { owner: ownerKey === "dhruva" ? "dhruva" : "koc" };
}

// The toggles to send: a Dhruva contact's vendor ones are always off (on = 422)
const formAlerts = (form) =>
  Object.fromEntries(ALERT_KEYS.map((k) => [k, form.owner === "dhruva" && isVendorAlert(k) ? false : Boolean(form.alerts?.[k])]));

// POST /contacts body from the form
export function newContactBody(form) {
  const body = {
    name: form.name.trim(),
    phone: form.phone.trim(),
    ...ownerBody(form.owner),
    all_branches: Boolean(form.all_branches),
    is_active: Boolean(form.is_active),
    alerts: formAlerts(form),
  };
  if (!body.all_branches) body.branch_ids = form.branch_ids.map(idValue);
  return body;
}

// The contact moves to Dhruva with this form (the confirm before saving)
export const movesToDhruva = (contact, form) => form?.owner === "dhruva" && ownerKeyOf(contact) !== "dhruva";

// PATCH /contacts/{id}: only the fields that changed (in alerts, only the toggles that changed).
// Moved to Dhruva: the API turns its vendor toggles off itself, so they aren't sent.
export function contactChanges(contact, form) {
  const before = contactForm(contact);
  const next = newContactBody(form);
  const changes = {};
  if (next.name !== before.name) changes.name = next.name;
  if (next.phone !== before.phone) changes.phone = next.phone;
  if (form.owner !== before.owner) Object.assign(changes, ownerBody(form.owner));
  if (next.all_branches !== before.all_branches) changes.all_branches = next.all_branches;
  const sameBranches = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  if (!next.all_branches && !sameBranches(form.branch_ids.map(String), before.branch_ids)) changes.branch_ids = next.branch_ids;
  if (next.is_active !== before.is_active) changes.is_active = next.is_active;
  const keys = alertTypesFor(form.owner).map((a) => a.key);
  const alerts = Object.fromEntries(keys.filter((k) => next.alerts[k] !== Boolean(before.alerts[k])).map((k) => [k, next.alerts[k]]));
  if (Object.keys(alerts).length) changes.alerts = alerts;
  return changes;
}

// The filters on the loaded list: owner "" = all, "koc", "dhruva", "vendor:<id>" (or a bare vendor
// id); activeOnly
export function contactMatches(contact, { owner = "", activeOnly = false } = {}) {
  if (activeOnly && !contact.is_active) return false;
  if (!owner) return true;
  const key = ownerKeyOf(contact);
  if (owner === "koc" || owner === "dhruva" || String(owner).startsWith("vendor:")) return key === owner;
  return key === `vendor:${owner}`;
}

// KOC contacts first, then Dhruva's, then by vendor; each by name (as the API sorts)
export function sortContacts(list) {
  const rank = (c) => ({ koc: 0, dhruva: 1 })[ownerKeyOf(c)] ?? 2;
  const vendorKey = (c) => (rank(c) === 2 ? String(c.vendor_name ?? c.vendor_id) : "");
  return [...(list ?? [])].sort(
    (a, b) => rank(a) - rank(b) || vendorKey(a).localeCompare(vendorKey(b)) || String(a.name ?? "").localeCompare(String(b.name ?? "")),
  );
}

// "All" or the branch names ("Branch #7" when the Branches list isn't available)
export function branchText(contact, branches) {
  if (contact?.all_branches || !(contact?.branch_ids ?? []).length) return contact?.all_branches === false ? "None" : "All";
  const names = new Map((branches ?? []).map((b) => [String(b.id), b.name]));
  return contact.branch_ids.map((id) => names.get(String(id)) ?? `Branch #${id}`).join(", ");
}

// A toggle can be changed only while its template is ready; else the tooltip says why
export function toggleBlock(template) {
  if (templateReady(template)) return null;
  if (!template) return "No template for this alert";
  return template.enabled ? "Template has no KwikEngage id: set it in Templates" : "Template off: turn it on in Templates";
}

// ── Change log (GET /whatsapp-alerts/log) ──
const LOG_KINDS = {
  contact: "Recipient",
  template: "Template",
  vendor_paused: "Vendor pause",
  dhruva_paused: "Dhruva pause",
  admin_number: "Admin number (old)",
  vendor_number: "Vendor number (old)",
  vendor_alerts: "Vendor alerts (old)",
};
const ACTIONS = {
  added: "Added", edited: "Edited", paused: "Paused", resumed: "Resumed", removed: "Removed", unpaused: "Unpaused",
  test: "Test sent", alerts_on: "Alerts switched on", alerts_off: "Alerts switched off",
};
export const LOG_KIND_FILTERS = Object.entries(LOG_KINDS).map(([value, label]) => ({ value, label }));
export const logKindLabel = (kind) => LOG_KINDS[kind] ?? kind ?? "";
export const actionLabel = (action) => ACTIONS[action] ?? action ?? "";

const onOff = (v) => (v ? "On" : "Off");
const show = (v) => (v == null || v === "" ? "—" : String(v));
const templateLabel = (t) => alertLabel(t === "visit" ? "store_visit" : t);
const branchesOf = (x) => (x?.all_branches !== false ? "All" : (x?.branch_ids ?? []).map((id) => `#${id}`).join(", ") || "None");
const ownerOf = (x, vendorName) => {
  const key = ownerKeyOf(x);
  if (key === "koc" || key === "dhruva") return key === "koc" ? "KOC" : "Dhruva";
  return vendorName?.(x.vendor_id) ?? `Vendor #${x.vendor_id}`;
};

// What changed, as lines "Name: Ravi → Ravi K" (or one line describing the contact / the result).
// vendorName(id) names a vendor (for a contact moved between owners).
export function changeLines(entry, vendorName) {
  const before = entry?.before ?? null;
  const after = entry?.after ?? null;
  const number = (x) => [x?.name, x?.phone].filter(Boolean).join(", ");
  if (entry?.kind === "template") {
    const t = after ?? before;
    if (entry.action === "paused" || entry.action === "resumed") {
      return [`${alertLabel(t?.alert_type)}: ${onOff(before?.enabled)} → ${onOff(after?.enabled)}`];
    }
    const lines = [];
    if (before?.template_id !== after?.template_id) lines.push(`${alertLabel(t?.alert_type)} id: ${show(before?.template_id)} → ${show(after?.template_id)}`);
    if (before?.language !== after?.language) lines.push(`Language: ${show(before?.language)} → ${show(after?.language)}`);
    if (Boolean(before?.enabled) !== Boolean(after?.enabled)) lines.push(`On: ${onOff(before?.enabled)} → ${onOff(after?.enabled)}`);
    return lines.length ? lines : [alertLabel(t?.alert_type)];
  }
  if (entry?.kind === "vendor_paused" || entry?.kind === "dhruva_paused") return [`Paused: ${before?.paused ? "Yes" : "No"} → ${after?.paused ? "Yes" : "No"}`];
  switch (entry?.action) {
    case "added":
      return [`${number(after)}${after?.is_active === false ? " (paused)" : ""}`];
    case "removed":
      return [number(before)];
    case "paused":
    case "resumed":
      return [`${number(after ?? before)}: ${onOff(before?.is_active)} → ${onOff(after?.is_active)}`];
    case "alerts_on":
    case "alerts_off":
      return [`Alerts: ${onOff(before?.alerts_enabled)} → ${onOff(after?.alerts_enabled)}`];
    case "test": {
      const result = after?.status ? ` · ${after.status}` : "";
      const error = after?.error ? ` · ${after.error}` : "";
      return [`${number(after ?? before)} · ${templateLabel(after?.template)}${result}${error}`];
    }
    default: {
      const lines = [];
      if (before?.name !== after?.name) lines.push(`Name: ${show(before?.name)} → ${show(after?.name)}`);
      if (before?.phone !== after?.phone) lines.push(`Phone: ${show(before?.phone)} → ${show(after?.phone)}`);
      if (after && ("vendor_id" in after || "owner" in after) && ownerOf(before, vendorName) !== ownerOf(after, vendorName)) {
        lines.push(`Owner: ${ownerOf(before, vendorName)} → ${ownerOf(after, vendorName)}`);
      }
      if (after && ("all_branches" in after || "branch_ids" in after) && branchesOf(before) !== branchesOf(after)) {
        lines.push(`Branches: ${branchesOf(before)} → ${branchesOf(after)}`);
      }
      if (before?.is_active !== after?.is_active && after?.is_active !== undefined) {
        lines.push(`Status: ${before?.is_active ? "Active" : "Paused"} → ${after.is_active ? "Active" : "Paused"}`);
      }
      for (const k of ALERT_KEYS) {
        const a = before?.alerts?.[k];
        const b = after?.alerts?.[k];
        if (after?.alerts && b !== undefined && Boolean(a) !== Boolean(b)) lines.push(`${alertLabel(k)}: ${onOff(a)} → ${onOff(b)}`);
      }
      return lines.length ? lines : [number(after ?? before)];
    }
  }
}

// ── Store visits ledger (GET /whatsapp-alerts/store-visit-alerts) ──
export const VISIT_STATES = {
  alerted: "Alerted",
  alerts_off: "Alerts were off",
  no_template: "Template off",
  vendor_off: "Vendor paused",
  no_numbers: "No contacts",
};
export const VISIT_FLOWS = { vendor_to_koc: "Vendor → KOC", dhruva: "Dhruva → KOC" };

// ── Status card (GET /whatsapp-alerts/status) ──
// The vendor new-lead alerts are off: vendor_assignment_alerts_enabled false (both vendor templates off)
export function vendorAssignmentAlertsOff(status) {
  return status?.vendor_assignment_alerts_enabled === false;
}

// One row per template (from /status's templates): on and ready, on without an id, or off.
// The two vendor templates are left out while the vendor new-lead alerts are off (the card says so).
export function templateRows(status) {
  const byType = templatesByType(status?.templates);
  const vendorOff = vendorAssignmentAlertsOff(status);
  return ALERT_TYPES.filter((a) => !(vendorOff && (a.key === "vendor_lead" || a.key === "vendor_bulk"))).map((a) => {
    const t = byType[a.key];
    const ready = templateReady(t);
    return {
      key: a.key,
      label: a.label,
      id: t?.template_id ?? null,
      state: ready ? "ready" : t?.enabled ? "no_id" : "off",
    };
  });
}

// Tables in an older shape: [{ table, missing, fix }]
export function schemaProblems(status) {
  const p = status?.schema_problems;
  if (!p || typeof p !== "object") return [];
  return Object.entries(p).map(([table, v]) => ({
    table,
    missing: Array.isArray(v?.missing_columns) ? v.missing_columns.join(", ") : String(v?.missing_columns ?? ""),
    fix: v?.fix ?? "",
  }));
}

const SOURCE_LABELS = { spin: "Spin", whatsapp: "International", wedding: "Wedding", wedding_planner: "Wedding planner" };

// Go-live times: store visits, then the vendor alerts per source (India time)
export function goLiveRows(status) {
  const s = status ?? {};
  const rows = [
    {
      key: "store_visit",
      label: "Store visit alerts",
      text: s.store_visit_alerts_started ? `Since ${formatDateTime(s.store_visit_alerts_started)}` : "Not started yet (starts at the first scan)",
    },
  ];
  for (const [source, v] of Object.entries(s.vendor_alerts_started ?? {})) {
    const at = v?.started_at;
    const pairs = v?.pairs;
    rows.push({
      key: `vendor_${source}`,
      label: `Vendor alerts: ${SOURCE_LABELS[source] ?? source}`,
      text: at
        ? `Since ${formatDateTime(at)}${pairs != null ? ` (${Number(pairs).toLocaleString("en-IN")} existing assignments not alerted)` : ""}`
        : "Not started yet",
    });
  }
  return rows;
}

// The test result line: KwikEngage's answer
export function testResultText(message) {
  const status = message?.display_status ?? message?.status;
  if (status === "failed") {
    const answer = message.provider_response;
    const reason = message.last_error || (answer && typeof answer === "object" ? JSON.stringify(answer) : answer) || "no reason given";
    return { ok: false, text: `Test failed: ${reason}` };
  }
  return { ok: true, text: `Test ${status === "sent" ? "sent" : `queued (${status ?? "unknown"})`} to ${message?.to_phone ?? "the number"}` };
}

// vendors ([{ vendor_id, vendor_name }]) as filter options
export const vendorOptions = (vendors) =>
  (vendors ?? []).map((v) => ({ value: String(v.vendor_id), label: v.vendor_name }));

// A vendor's name by id ("Vendor #3" when unknown)
export const vendorNameOf = (vendors, id) =>
  id == null ? null : ((vendors ?? []).find((v) => String(v.vendor_id) === String(id))?.vendor_name ?? `Vendor #${id}`);
