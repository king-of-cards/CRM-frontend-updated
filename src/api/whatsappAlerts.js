import { apiRequest } from "./client.js";

// WhatsApp alerts (KwikEngage), docs/API_REFERENCE.md sections 20, 25 and 29. Admins: everything;
// view-only logins: the GETs; vendor and Dhruva logins: 403. Phones come back as E.164 ("+919845012345").
// Errors (422 bad number / on without an id, 409 duplicate, 400 missing key or template id) are shown
// as returned. (The old /recipients, /test, /vendors/{id}/numbers, /vendor-numbers and
// /vendors/{id}/alerts endpoints are gone: section 29, "Removed".)

const enc = encodeURIComponent;
const BASE = "/whatsapp-alerts";

// GET /status -> { schema_problems, enabled, api_key_set, phone_format, worker_seconds, templates,
// active_koc_contacts, active_dhruva_contacts, active_vendor_contacts, vendors_paused, dhruva_paused,
// contacts_not_moved, pending_messages,
// failed_messages, store_visit_alerts_started, store_visit_days, vendor_assignment_alerts_enabled,
// vendor_templates_required, vendor_scan_seconds, vendor_new_lead_days, vendor_alerts_started }
export function getAlertStatus() {
  return apiRequest(`${BASE}/status`, { reuseMs: 0 });
}

// ── Templates (section 29): one per alert type ──
// GET /templates -> [{ alert_type, label, template_id, language, enabled, ready, source, parameters,
// updated_by, updated_at }]
export function listTemplates() {
  return apiRequest(`${BASE}/templates`, { reuseMs: 0 });
}

// PATCH any of { template_id, language, enabled } -> the template. 422: on without an id
export function updateTemplate(alertType, changes) {
  return apiRequest(`${BASE}/templates/${enc(alertType)}`, { method: "PATCH", body: changes });
}

// POST { contact_id } -> the message, sent now (also while the template is off or the contact paused)
export function testTemplate(alertType, contactId) {
  return apiRequest(`${BASE}/templates/${enc(alertType)}/test`, { method: "POST", body: { contact_id: contactId } });
}

// ── Contacts (the recipients): KOC (vendor_id null) and vendors' ──
// GET /contacts?vendor_id=&koc=true|false&active=true|false -> [{ id, name, phone, owner (koc /
// dhruva / vendor), vendor_id, vendor_name, all_branches, branch_ids, is_active, alerts: { upload_summary, store_visit,
// vendor_lead, vendor_bulk }, created_at, updated_at }]
export function listContacts({ vendorId, koc, active } = {}) {
  return apiRequest(`${BASE}/contacts`, { query: { vendor_id: vendorId, koc, active }, reuseMs: 0 });
}

// POST { name, phone, vendor_id?, all_branches?, branch_ids?, is_active?, alerts? } -> the contact (201).
// 422: bad number, unknown vendor or branch, no branch; 409: its owner already has the number
export function addContact(contact) {
  return apiRequest(`${BASE}/contacts`, { method: "POST", body: contact });
}

// PATCH only the fields that changed (in alerts, only the toggles sent) -> the contact
export function updateContact(id, changes) {
  return apiRequest(`${BASE}/contacts/${enc(id)}`, { method: "PATCH", body: changes });
}

// DELETE -> 204 (messages already queued for it are still sent)
export function deleteContact(id) {
  return apiRequest(`${BASE}/contacts/${enc(id)}`, { method: "DELETE" });
}

// POST { template: alert type } -> the message, sent now
export function testContact(id, template) {
  return apiRequest(`${BASE}/contacts/${enc(id)}/test`, { method: "POST", body: { template } });
}

// ── Vendors ──
// GET /vendors -> [{ vendor_id, vendor_name, vendor_active, paused, contacts, active_contacts }]
export function listVendorAlerts() {
  return apiRequest(`${BASE}/vendors`, { reuseMs: 0 });
}

// PUT { paused }: none of the vendor's contacts gets alerts while paused (toggles are kept)
export function setVendorPaused(vendorId, paused) {
  return apiRequest(`${BASE}/vendors/${enc(vendorId)}/paused`, { method: "PUT", body: { paused } });
}

// ── Dhruva (an owner like a vendor) ──
// GET /dhruva -> { paused, contacts, active_contacts }
export function getDhruvaAlerts() {
  return apiRequest(`${BASE}/dhruva`, { reuseMs: 0 });
}

// PUT { paused }: none of Dhruva's contacts gets alerts while paused (KOC contacts still do)
export function setDhruvaPaused(paused) {
  return apiRequest(`${BASE}/dhruva/paused`, { method: "PUT", body: { paused } });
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

// GET /log?kind=contact|template|vendor_paused (older rows: admin_number|vendor_number|vendor_alerts)
// &vendor_id=&number_id=&page=&page_size=, newest first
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
