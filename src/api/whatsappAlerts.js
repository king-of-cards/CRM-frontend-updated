import { apiRequest } from "./client.js";

// WhatsApp alerts (KwikEngage): the numbers that get a message when a vendor adds leads.
// Admins only (backend docs section 20). Phones come back as E.164: "+919845012345".

// GET /whatsapp-alerts/recipients -> [{ id, name, phone, is_active }]
export function listRecipients() {
  return apiRequest("/whatsapp-alerts/recipients");
}

// POST { name, phone } -> the recipient. 409: number already on the list; 422: bad number
export function addRecipient({ name, phone }) {
  return apiRequest("/whatsapp-alerts/recipients", { method: "POST", body: { name, phone } });
}

// PATCH { name?, phone?, is_active? } -> the recipient (is_active: false pauses the alerts)
export function updateRecipient(id, changes) {
  return apiRequest(`/whatsapp-alerts/recipients/${encodeURIComponent(id)}`, { method: "PATCH", body: changes });
}

// DELETE -> 204
export function deleteRecipient(id) {
  return apiRequest(`/whatsapp-alerts/recipients/${encodeURIComponent(id)}`, { method: "DELETE" });
}


// GET /whatsapp-alerts/messages?page=&page_size= -> { items, total, page, page_size, pages }, newest first.
// Each item has display_status: pending | accepted | sent | delivered | read | failed
export function listMessages({ page = 1, pageSize = 25 } = {}) {
  return apiRequest("/whatsapp-alerts/messages", { query: { page, page_size: pageSize } });
}

// POST /whatsapp-alerts/messages/{id}/retry -> the message, back in the queue (failed ones only)
export function retryMessage(id) {
  return apiRequest(`/whatsapp-alerts/messages/${encodeURIComponent(id)}/retry`, { method: "POST" });
}