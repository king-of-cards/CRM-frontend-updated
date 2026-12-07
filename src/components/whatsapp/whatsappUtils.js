// WhatsApp settings (docs/API_REFERENCE.md sections 20 and 25): labels and texts. Pure, no React.
import { formatDateTime } from "../shared/dates.js";

// Test send: the two templates of section 20 (admin and vendor numbers alike)
export const TEST_TEMPLATES = [
  { value: "upload_summary", label: "Upload summary" },
  { value: "visit", label: "Store visit" },
];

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
export const RECIPIENT_TYPES = [
  { value: "admin", label: "Admin numbers" },
  { value: "vendor", label: "Vendor numbers" },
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

// ── Change log (GET /whatsapp-alerts/log) ──
const LOG_KINDS = { admin_number: "Admin number", vendor_number: "Vendor number", vendor_alerts: "Vendor alerts" };
const ACTIONS = {
  added: "Added", edited: "Edited", paused: "Paused", resumed: "Resumed", removed: "Removed",
  test: "Test sent", alerts_on: "Alerts switched on", alerts_off: "Alerts switched off",
};
export const LOG_KIND_FILTERS = Object.entries(LOG_KINDS).map(([value, label]) => ({ value, label }));
export const logKindLabel = (kind) => LOG_KINDS[kind] ?? kind ?? "";
export const actionLabel = (action) => ACTIONS[action] ?? action ?? "";

const onOff = (v) => (v ? "On" : "Off");
const show = (v) => (v == null || v === "" ? "—" : String(v));
const templateLabel = (t) => TEST_TEMPLATES.find((x) => x.value === t)?.label ?? show(t);

// What changed, as lines "Name: Ravi → Ravi K" (or one line describing the number / the result)
export function changeLines(entry) {
  const before = entry?.before ?? null;
  const after = entry?.after ?? null;
  const number = (x) => [x?.name, x?.phone].filter(Boolean).join(", ");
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
      if (before?.is_active !== after?.is_active && after?.is_active !== undefined) {
        lines.push(`Alerts: ${onOff(before?.is_active)} → ${onOff(after?.is_active)}`);
      }
      return lines.length ? lines : [number(after ?? before)];
    }
  }
}

// ── Store visits ledger (GET /whatsapp-alerts/store-visit-alerts) ──
export const VISIT_STATES = {
  alerted: "Alerted",
  alerts_off: "Alerts were off",
  no_template: "No template id",
  vendor_off: "Vendor switched off",
  no_numbers: "No numbers",
};
export const VISIT_FLOWS = { vendor_to_koc: "Vendor → KOC", dhruva: "Dhruva → KOC" };

// ── Status card (GET /whatsapp-alerts/status) ──
// The vendor assignment (new-lead) alerts are reported as off: vendor_assignment_alerts_enabled
// false, or vendor_assignment_alerts false / "off". Not reported (older API): on, as before.
export function vendorAssignmentAlertsOff(status) {
  const s = status ?? {};
  const flag = s.vendor_assignment_alerts_enabled ?? s.vendor_assignment_alerts;
  return flag === false || flag === "off";
}

// Each template id: set (shown) or missing (a warning naming the setting). The two vendor
// templates are left out while the vendor assignment alerts are off (the card says so instead).
export function templateRows(status) {
  const s = status ?? {};
  const vendorOff = vendorAssignmentAlertsOff(s);
  return [
    { key: "upload_summary", label: "Upload summary", id: s.upload_summary_template_id, setting: "KWIKENGAGE_UPLOAD_SUMMARY_TEMPLATE_ID" },
    { key: "visit", label: "Store visit", id: s.visit_template_id, setting: "KWIKENGAGE_VISIT_TEMPLATE_ID" },
    ...(vendorOff ? [] : [
      { key: "vendor_lead", label: "Vendor: one lead", id: s.vendor_lead_template_id, setting: "KWIKENGAGE_VENDOR_LEAD_TEMPLATE_ID" },
      { key: "vendor_bulk", label: "Vendor: several leads", id: s.vendor_bulk_template_id, setting: "KWIKENGAGE_VENDOR_BULK_TEMPLATE_ID" },
    ]),
  ].map((r) => ({ ...r, missing: r.id == null || String(r.id).trim() === "" }));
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
