import { apiRequest } from "./client.js";
import { toQueryString } from "../components/leads/leadFilters.js";

// Spin assignment rules (docs/API_REFERENCE.md section 22): partner rules, service conditions and
// branch vendor rules.
// Admins read and change; view-only logins read (writes: 403); vendor and Dhruva logins: 403.
// Times: send "YYYY-MM-DDTHH:mm" (no offset = India time); answers carry "+05:30".

const BASE = "/assignment-rules";
const withQuery = (path, query) => {
  const qs = toQueryString(query);
  return qs ? `${path}?${qs}` : path;
};

// Every rule: { partner_rules, service_conditions, branch_vendor_rules, fallback: { partner_rules,
// service_conditions, branch_vendor_rules } }
export function getAssignmentRules() {
  return apiRequest(BASE, { reuseMs: 0 });
}

// The same for one vendor (404: unknown vendor)
export function getVendorAssignmentRules(vendorId) {
  return apiRequest(`${BASE}/vendors/${encodeURIComponent(vendorId)}`, { reuseMs: 0 });
}

// ── Partner rules ──
// status: all | active | upcoming | ended
export function listPartnerRules({ vendorId, status } = {}) {
  return apiRequest(withQuery(`${BASE}/partner-rules`, { vendor_id: vendorId, status }), { reuseMs: 0 });
}
// { keyword, vendor_id, active_from?, active_to? } -> 201 the rule; 409 overlap; 422 validation
export function createPartnerRule(rule) {
  return apiRequest(`${BASE}/partner-rules`, { method: "POST", body: rule });
}
// Any of { keyword, vendor_id, active_from, active_to } (active_to: null = no end)
export function updatePartnerRule(id, changes) {
  return apiRequest(`${BASE}/partner-rules/${encodeURIComponent(id)}`, { method: "PATCH", body: changes });
}
// End now (409 when it has already ended)
export function endPartnerRule(id) {
  return apiRequest(`${BASE}/partner-rules/${encodeURIComponent(id)}/end`, { method: "POST" });
}

// ── Service conditions ──
export function listServiceConditions() {
  return apiRequest(`${BASE}/service-conditions`, { reuseMs: 0 });
}
// keywords: [...] ([] = never automatically: "paused")
export function setServiceCondition(vendorId, keywords) {
  return apiRequest(`${BASE}/service-conditions/${encodeURIComponent(vendorId)}`, { method: "PUT", body: { keywords } });
}
// No condition any more: the vendor takes every spin lead its rules give it
export function removeServiceCondition(vendorId) {
  return apiRequest(`${BASE}/service-conditions/${encodeURIComponent(vendorId)}`, { method: "DELETE" });
}

// ── Branch vendor rules ── a spin lead's branch vendor by its received date
// status: all | active | upcoming | ended
export function listBranchVendorRules({ branchId, vendorId, status } = {}) {
  return apiRequest(withQuery(`${BASE}/branch-vendor-rules`, { branch_id: branchId, vendor_id: vendorId, status }), { reuseMs: 0 });
}
// { branch_id, vendor_id, active_from?, active_to?, from_beginning? } -> 201 the rule; 409 overlap; 422
export function createBranchVendorRule(rule) {
  return apiRequest(`${BASE}/branch-vendor-rules`, { method: "POST", body: rule });
}
// Any of { vendor_id, active_from (null = from the beginning), active_to (null = no end) }
export function updateBranchVendorRule(id, changes) {
  return apiRequest(`${BASE}/branch-vendor-rules/${encodeURIComponent(id)}`, { method: "PATCH", body: changes });
}
// End now (409 when it has already ended)
export function endBranchVendorRule(id) {
  return apiRequest(`${BASE}/branch-vendor-rules/${encodeURIComponent(id)}/end`, { method: "POST" });
}

// ── Change log ── { items, total, page, page_size }; kind: partner_rule | service_condition | branch_vendor
export function getAssignmentRulesLog({ page = 1, pageSize = 10, kind, vendorId } = {}) {
  return apiRequest(withQuery(`${BASE}/log`, { page, page_size: pageSize, kind, vendor_id: vendorId }), { reuseMs: 0 });
}
