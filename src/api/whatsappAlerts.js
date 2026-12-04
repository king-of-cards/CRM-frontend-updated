import { apiRequest } from "./client.js";

// WhatsApp alerts (KwikEngage), docs/API_REFERENCE.md sections 20 and 25. Admins: everything;
// view-only logins: the GETs; vendor and Dhruva logins: 403. Phones come back as E.164 ("+919845012345").
// Errors (422 bad number, 409 already on the list, 400 missing key / template) are shown as returned.

const enc = encodeURIComponent;
const BASE = "/whatsapp-alerts";

// GET /status -> { enabled, api_key_set, upload_summary_template_id, visit_template_id, language,
// phone_format, worker_seconds, active_recipients, pending_messages, failed_messages,
// store_visit_alerts_started, store_visit_days, vendor_lead_template_id, vendor_bulk_template_id,
// vendor_scan_seconds, vendor_new_lead_days, active_vendor_numbers, vendors_alerts_off,
// vendor_alerts_started: { source: { started_at, pairs } } }
export function getAlertStatus() {
  return apiRequest(`${BASE}/status`, { reuseMs: 0 });
}

// ── Admin numbers (section 20) ──
// GET /recipients -> [{ id, name, phone, is_active }], by name
export function listRecipients() {
  return apiRequest(`${BASE}/recipients`, { reuseMs: 0 });
}

// POST { name, phone } -> the number (201). 422: bad number; 409: already on the list
export function addRecipient({ name, phone }) {
  return apiRequest(`${BASE}/recipients`, { method: "POST", body: { name, phone } });
}

// PATCH any of { name, phone, is_active } -> the number (is_active: false pauses it)
export function updateRecipient(id, changes) {
  return apiRequest(`${BASE}/recipients/${enc(id)}`, { method: "PATCH", body: changes });
}

// DELETE -> 204 (messages already queued for it are still sent)
export function deleteRecipient(id) {
  return apiRequest(`${BASE}/recipients/${enc(id)}`, { method: "DELETE" });
}

// POST /test { recipient_id, template: "upload_summary" | "visit" } -> the message, sent now
export function testRecipient(id, template) {
  return apiRequest(`${BASE}/test`, { method: "POST", body: { recipient_id: id, template } });
}

// ── Vendor numbers (section 25) ──
// GET /vendors -> [{ vendor_id, vendor_name, vendor_active, alerts_enabled, active_numbers,
// numbers: [{ id, vendor_id, name, phone, is_active }] }]
export function listVendorAlerts() {
  return apiRequest(`${BASE}/vendors`, { reuseMs: 0 });
}

// POST { name, phone } -> the number (201). 422: bad number; 409: this vendor already has it
export function addVendorNumber(vendorId, { name, phone }) {
  return apiRequest(`${BASE}/vendors/${enc(vendorId)}/numbers`, { method: "POST", body: { name, phone } });
}

// PATCH any of { name, phone, is_active } -> the number
export function updateVendorNumber(id, changes) {
  return apiRequest(`${BASE}/vendor-numbers/${enc(id)}`, { method: "PATCH", body: changes });
}

// DELETE -> 204
export function deleteVendorNumber(id) {
  return apiRequest(`${BASE}/vendor-numbers/${enc(id)}`, { method: "DELETE" });
}

// POST { template } -> the message, sent now (also while alerts are off or the number is paused)
export function testVendorNumber(id, template) {
  return apiRequest(`${BASE}/vendor-numbers/${enc(id)}/test`, { method: "POST", body: { template } });
}

// PUT { enabled }: the vendor's switch, for all its numbers
export function setVendorAlerts(vendorId, enabled) {
  return apiRequest(`${BASE}/vendors/${enc(vendorId)}/alerts`, { method: "PUT", body: { enabled } });
}

// ── Logs ──
const paging = (page, pageSize) => ({ page, page_size: pageSize });

// GET /messages?status=&recipient_type=admin|vendor&vendor_id=&kind=&page=&page_size=, newest first
export function listMessages({ page = 1, pageSize = 25, status, recipientType, vendorId, kind } = {}) {
  return apiRequest(`${BASE}/messages`, {
    query: { ...paging(page, pageSize), status, recipient_type: recipientType, vendor_id: vendorId, kind },
    reuseMs: 0,
  });
}

// POST /messages/{id}/retry -> the message, back in the queue (failed ones only, else 409)
export function retryMessage(id) {
  return apiRequest(`${BASE}/messages/${enc(id)}/retry`, { method: "POST" });
}

// GET /log?kind=admin_number|vendor_number|vendor_alerts&vendor_id=&page=&page_size=, newest first
export function listChangeLog({ page = 1, pageSize = 25, kind, vendorId } = {}) {
  return apiRequest(`${BASE}/log`, { query: { ...paging(page, pageSize), kind, vendor_id: vendorId }, reuseMs: 0 });
}

// GET /store-visit-alerts?flow=vendor_to_koc|dhruva&vendor_id=&state=&page=&page_size=, newest first
export function listStoreVisitAlerts({ page = 1, pageSize = 25, flow, vendorId, state } = {}) {
  return apiRequest(`${BASE}/store-visit-alerts`, {
    query: { ...paging(page, pageSize), flow, vendor_id: vendorId, state },
    reuseMs: 0,
  });
}
