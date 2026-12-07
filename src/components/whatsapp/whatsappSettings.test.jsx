import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { AuthContext } from "../../auth/context.js";
import { canEdit, isViewer, navFor, redirectFor, seesAdminData } from "../../auth/permissions.js";
import RecipientsTable, { ContactForm, VendorPauses } from "./RecipientsTable.jsx";
import StatusCard from "./StatusCard.jsx";
import TemplatesCard from "./TemplatesCard.jsx";
import WhatsAppSettings from "../../pages/WhatsAppSettings.jsx";
import {
  ALERT_KEYS, alertTypesFor, branchText, changeLines, contactChanges, contactForm, contactMatches, defaultAlerts, goLiveRows,
  KIND_FILTERS, kindLabel, messageSummary, newContactBody, parameterLines, schemaProblems, sortContacts,
  templateChanges, templateRows, templatesByType, TEST_TEMPLATES, testResultText, toggleBlock,
  LOG_KIND_FILTERS, movesToDhruva, ownerKeyOf, RECIPIENT_TYPES, testContactsFor,
} from "./whatsappUtils.js";

// WhatsApp settings on the templates and contacts API (docs/API_REFERENCE.md sections 20, 25 and 29)

const TEMPLATES = [
  { alert_type: "upload_summary", label: "Upload summary", template_id: "111", language: "en", enabled: true, ready: true, source: "table", parameters: ["{{1}} vendor", "{{2}} leads shared"], updated_by: null, updated_at: "2026-12-08T04:30:00Z" },
  { alert_type: "store_visit", label: "Store visit", template_id: "222", language: "en", enabled: true, ready: true, source: "table", parameters: [], updated_by: 1, updated_at: null },
  { alert_type: "vendor_lead", label: "Vendor: new lead", template_id: null, language: "en", enabled: false, ready: false, source: "env", parameters: [], updated_by: null, updated_at: null },
  { alert_type: "vendor_bulk", label: "Vendor: several new leads", template_id: "444", language: "en", enabled: false, ready: false, source: "table", parameters: [], updated_by: null, updated_at: null },
];
const ALL_ON = { upload_summary: true, store_visit: true, vendor_lead: true, vendor_bulk: true };
const KOC = { id: 1, name: "Asha", phone: "+919845012345", vendor_id: null, vendor_name: null, all_branches: true, branch_ids: [], is_active: true, alerts: { ...ALL_ON, vendor_lead: false, vendor_bulk: false } };
const RAVI = { id: 2, name: "Ravi", phone: "+919845000000", vendor_id: 9, vendor_name: "Phodeo", all_branches: false, branch_ids: [4, 7], is_active: true, alerts: ALL_ON };
const DEEPA = { id: 3, name: "Deepa", phone: "+919845011111", owner: "dhruva", vendor_id: null, vendor_name: null, all_branches: true, branch_ids: [], is_active: true, alerts: { ...ALL_ON, vendor_lead: false, vendor_bulk: false } };
const VENDORS = [
  { vendor_id: 9, vendor_name: "Phodeo", vendor_active: true, paused: true, contacts: 1, active_contacts: 1 },
  { vendor_id: 3, vendor_name: "OHP", vendor_active: true, paused: false, contacts: 0, active_contacts: 0 },
];
const BRANCHES = [{ id: 4, name: "HSR Layout" }, { id: 5, name: "Hoodi" }];

describe("API calls: paths and bodies", () => {
  // Other test files replace the client module for the whole run (bun's mock.module), so record
  // apiRequest here and put back whatever was there afterwards
  let before;
  let calls = [];
  beforeAll(async () => {
    const client = await import("../../api/client.js");
    before = { ...client };
    mock.module("../../api/client.js", () => ({
      ...before,
      apiRequest: async (path, { method = "GET", query, body } = {}) => {
        const q = Object.fromEntries(Object.entries(query ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== "").map(([k, v]) => [k, String(v)]));
        calls.push({ path, method, query: q, body });
        return {};
      },
    }));
  });
  afterAll(() => {
    mock.module("../../api/client.js", () => before);
  });
  test("each endpoint (none of the removed ones)", async () => {
    const api = await import("../../api/whatsappAlerts.js");
    calls = [];
    await api.getAlertStatus();
    await api.listTemplates();
    await api.updateTemplate("vendor_lead", { enabled: true });
    await api.testTemplate("store_visit", 2);
    await api.listContacts({ vendorId: "9", active: true });
    await api.addContact({ name: "Ravi", phone: "98450 00000", vendor_id: 9 });
    await api.updateContact(2, { alerts: { vendor_bulk: false } });
    await api.deleteContact(2);
    await api.testContact(2, "vendor_bulk");
    await api.listVendorAlerts();
    await api.setVendorPaused(9, true);
    await api.getDhruvaAlerts();
    await api.setDhruvaPaused(true);
    await api.listMessages({ page: 2, recipientType: "vendor", vendorId: "9", kind: "store_visit" });
    await api.listChangeLog({ kind: "contact", vendorId: "9" });
    await api.listStoreVisitAlerts({ flow: "dhruva" });
    const p = "/whatsapp-alerts";
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      `GET ${p}/status`,
      `GET ${p}/templates`,
      `PATCH ${p}/templates/vendor_lead`,
      `POST ${p}/templates/store_visit/test`,
      `GET ${p}/contacts`,
      `POST ${p}/contacts`,
      `PATCH ${p}/contacts/2`,
      `DELETE ${p}/contacts/2`,
      `POST ${p}/contacts/2/test`,
      `GET ${p}/vendors`,
      `PUT ${p}/vendors/9/paused`,
      `GET ${p}/dhruva`,
      `PUT ${p}/dhruva/paused`,
      `GET ${p}/messages`,
      `GET ${p}/log`,
      `GET ${p}/store-visit-alerts`,
    ]);
    expect(calls[2].body).toEqual({ enabled: true });
    expect(calls[3].body).toEqual({ contact_id: 2 });
    expect(calls[4].query).toEqual({ vendor_id: "9", active: "true" });
    expect(calls[6].body).toEqual({ alerts: { vendor_bulk: false } });
    expect(calls[8].body).toEqual({ template: "vendor_bulk" });
    expect(calls[10].body).toEqual({ paused: true });
    expect(calls[12].body).toEqual({ paused: true });
    expect(calls[13].query).toEqual({ page: "2", page_size: "25", recipient_type: "vendor", vendor_id: "9", kind: "store_visit" });
    expect(calls[14].query).toEqual({ page: "1", page_size: "25", kind: "contact", vendor_id: "9" });
    expect(calls.some((c) => /recipients|vendor-numbers|\/numbers|\/alerts$|\/test$/.test(c.path) && !c.path.includes("/contacts/") && !c.path.includes("/templates/"))).toBe(false);
  });
});

describe("templates", () => {
  test("edit sends only what changed; an empty id is null", () => {
    const t = TEMPLATES[0];
    expect(templateChanges(t, { template_id: "111", language: "en" })).toEqual({});
    expect(templateChanges(t, { template_id: " 999 ", language: "hi" })).toEqual({ template_id: "999", language: "hi" });
    expect(templateChanges(t, { template_id: "", language: "en" })).toEqual({ template_id: null });
  });
  test("parameters as returned (strings or objects)", () => {
    expect(parameterLines(["{{1}} vendor"])).toEqual(["{{1}} vendor"]);
    expect(parameterLines([{ name: 1, description: "vendor" }, { placeholder: "{{2}}", label: "lead" }])).toEqual(["{{1}} vendor", "{{2}} lead"]);
    expect(parameterLines(null)).toEqual([]);
  });
  test("the card: one row per alert type, id, language, on / off, parameters; admins edit and test", () => {
    const html = renderToString(<TemplatesCard templates={TEMPLATES} contacts={[KOC]} canEdit onUpdate={() => {}} onTest={() => {}} />);
    for (const label of ["Upload summary", "Store visit", "Vendor: new lead", "Vendor: several new leads"]) expect(html).toContain(label);
    expect(html).toContain("111");
    expect(html).toContain("{{1}} vendor · {{2}} leads shared");
    expect(html).toContain("from .env");
    expect(html).toContain("Edit template Vendor: new lead");
    expect(html).toContain("Test template Store visit");
    expect(html.match(/role="switch"/g)).toHaveLength(4);
    expect(html).not.toMatch(/role="switch"[^>]* disabled=""/);
  });
  test("view-only: no Edit or Test, switches disabled", () => {
    const html = renderToString(<TemplatesCard templates={TEMPLATES} contacts={[KOC]} canEdit={false} onUpdate={() => {}} onTest={() => {}} />);
    expect(html).not.toContain("Edit template");
    expect(html).not.toContain("Test template");
    expect(html.match(/role="switch"[^>]* disabled=""/g)).toHaveLength(4);
  });
});

describe("recipients", () => {
  test("a new recipient's toggles: KOC → upload summary + store visit; a vendor's → all four", () => {
    expect(defaultAlerts("koc")).toEqual({ upload_summary: true, store_visit: true, vendor_lead: false, vendor_bulk: false });
    expect(defaultAlerts("dhruva")).toEqual({ upload_summary: true, store_visit: true, vendor_lead: false, vendor_bulk: false });
    expect(defaultAlerts("vendor:9")).toEqual(ALL_ON);
    const form = { ...contactForm(null), name: " Ravi ", phone: "98450 00000", owner: "vendor:9", all_branches: false, branch_ids: ["4"], alerts: ALL_ON };
    expect(newContactBody(form)).toEqual({ name: "Ravi", phone: "98450 00000", owner: "vendor", vendor_id: 9, all_branches: false, branch_ids: [4], is_active: true, alerts: ALL_ON });
    expect(newContactBody(contactForm(null))).toMatchObject({ owner: "koc" });
    expect(newContactBody(contactForm(null))).not.toHaveProperty("vendor_id");
    expect(newContactBody(contactForm(null))).not.toHaveProperty("branch_ids");
  });
  test("edit sends only what changed (only the toggles that changed)", () => {
    const form = contactForm(RAVI);
    expect(contactChanges(RAVI, form)).toEqual({});
    expect(contactChanges(RAVI, { ...form, branch_ids: ["7", "4"] })).toEqual({});
    expect(contactChanges(RAVI, { ...form, alerts: { ...form.alerts, vendor_bulk: false } })).toEqual({ alerts: { vendor_bulk: false } });
    expect(contactChanges(RAVI, { ...form, owner: "koc", all_branches: true })).toEqual({ owner: "koc", all_branches: true });
    expect(contactChanges(KOC, { ...contactForm(KOC), owner: "vendor:3" })).toEqual({ owner: "vendor", vendor_id: 3 });
    expect(contactChanges(RAVI, { ...form, branch_ids: ["5"] })).toEqual({ branch_ids: [5] });
  });
  test("filters, order and branches", () => {
    expect(contactMatches(KOC, { owner: "koc" })).toBe(true);
    expect(contactMatches(RAVI, { owner: "koc" })).toBe(false);
    expect(contactMatches(RAVI, { owner: "9" })).toBe(true);
    expect(contactMatches(RAVI, { owner: "vendor:9" })).toBe(true);
    expect(contactMatches(DEEPA, { owner: "dhruva" })).toBe(true);
    expect(contactMatches(DEEPA, { owner: "koc" })).toBe(false);
    expect(contactMatches(KOC, { owner: "dhruva" })).toBe(false);
    expect(contactMatches({ ...RAVI, is_active: false }, { activeOnly: true })).toBe(false);
    expect(sortContacts([RAVI, DEEPA, KOC]).map((c) => c.id)).toEqual([1, 3, 2]);
    expect(branchText(KOC, BRANCHES)).toBe("All");
    expect(branchText(RAVI, BRANCHES)).toBe("HSR Layout, Branch #7");
  });
  test("a toggle is blocked while its template is off or has no id", () => {
    const by = templatesByType(TEMPLATES);
    expect(toggleBlock(by.upload_summary)).toBeNull();
    expect(toggleBlock(by.vendor_lead)).toBe("Template off: turn it on in Templates");
    expect(toggleBlock({ enabled: true, template_id: "" })).toBe("Template has no KwikEngage id: set it in Templates");
  });

  const table = (props) =>
    renderToString(
      <RecipientsTable contacts={[RAVI, KOC]} vendors={VENDORS} branches={BRANCHES} templates={templatesByType(TEMPLATES)} onAdd={() => {}} onUpdate={() => {}} onRemove={() => {}} onTest={() => {}} {...props} />,
    );
  test("admins: the matrix with Add recipient, Test, Edit, Delete; off templates' toggles disabled with a tooltip; Vendor paused", () => {
    const html = table({ canEdit: true });
    for (const text of ["Add recipient", "Recipient", "Branches", "Status", "Edit Ravi", "Delete Ravi", "Test Ravi", "Whose recipients", "Active only"]) expect(html).toContain(text);
    expect(html).toContain("KOC");
    expect(html).toContain("HSR Layout, Branch #7");
    expect(html).toContain("Vendor paused");
    expect(html.match(/>Vendor paused</g)).toHaveLength(1); // Ravi's row only, not Asha's (KOC)
    expect(html).toContain('title="Template off: turn it on in Templates"');
    expect(html).toMatch(/aria-label="Vendor: new lead alerts for Ravi" disabled=""/);
    expect(html).not.toMatch(/aria-label="Upload summary alerts for Ravi" disabled=""/);
  });
  test("view-only: the matrix, every switch disabled, no Add, Edit or Delete", () => {
    const html = table({ canEdit: false });
    expect(html).toContain("Ravi");
    expect(html).not.toContain("Add recipient");
    expect(html).not.toContain("Edit Ravi");
    expect(html).not.toContain("Delete Ravi");
    expect(html).not.toMatch(/role="switch"(?![^>]*disabled="")/);
  });
  test("the add form: name, phone, vendor (KOC or a vendor), branches, the four toggles", () => {
    const html = renderToString(<ContactForm vendors={VENDORS} branches={BRANCHES} templates={templatesByType(TEMPLATES)} submitLabel="Add recipient" busyLabel="Adding…" onSubmit={() => {}} onCancel={() => {}} />);
    for (const text of ["Name", "WhatsApp number", "Owner", ">KOC<", ">Dhruva<", "Phodeo", "Branches", "All", "Chosen", "Upload summary", "Vendor: several new leads", "(template off)"]) expect(html).toContain(text);
  });
  test("Dhruva owner: body, owner keys, test menu, vendor toggles never sent on", () => {
    expect(ownerKeyOf(DEEPA)).toBe("dhruva");
    expect(ownerKeyOf(KOC)).toBe("koc");
    expect(ownerKeyOf(RAVI)).toBe("vendor:9");
    expect(ownerKeyOf({ owner: "vendor", vendor_id: 4 })).toBe("vendor:4");
    expect(alertTypesFor("dhruva").map((a) => a.key)).toEqual(["upload_summary", "store_visit"]);
    expect(alertTypesFor("vendor:9")).toHaveLength(4);
    const form = { ...contactForm(null), name: "Deepa", phone: "98450 11111", owner: "dhruva", alerts: ALL_ON };
    expect(newContactBody(form)).toEqual({ name: "Deepa", phone: "98450 11111", owner: "dhruva", all_branches: true, is_active: true, alerts: { ...ALL_ON, vendor_lead: false, vendor_bulk: false } });
    // Moving a vendor contact to Dhruva: the owner only (the API turns the vendor toggles off)
    const moved = { ...contactForm(RAVI), owner: "dhruva" };
    expect(movesToDhruva(RAVI, moved)).toBe(true);
    expect(movesToDhruva(DEEPA, contactForm(DEEPA))).toBe(false);
    expect(contactChanges(RAVI, moved)).toEqual({ owner: "dhruva" });
    expect(contactChanges(DEEPA, { ...contactForm(DEEPA), owner: "koc" })).toEqual({ owner: "koc" });
  });
  test("templates card test: Dhruva contacts for Upload summary and Store visit, not the vendor templates", () => {
    expect(testContactsFor("upload_summary", [DEEPA, KOC, RAVI]).map((c) => c.id)).toEqual([3, 1, 2]);
    expect(testContactsFor("store_visit", [DEEPA, KOC]).map((c) => c.id)).toEqual([3, 1]);
    expect(testContactsFor("vendor_lead", [DEEPA, KOC, RAVI]).map((c) => c.id)).toEqual([1, 2]);
    expect(testContactsFor("vendor_bulk", [DEEPA]).map((c) => c.id)).toEqual([]);
  });
  test("a Dhruva row: owner Dhruva, vendor toggles as —, Dhruva paused badge", () => {
    const html = table({ contacts: [DEEPA, KOC], canEdit: true, dhruvaPaused: true });
    expect(html).toContain(">Dhruva<");
    expect(html).toContain(">Dhruva paused<");
    expect(html.match(/>—<\/td>/g)).toHaveLength(2);
    expect(html).not.toContain("Vendor: new lead alerts for Deepa");
    expect(html).toContain("Upload summary alerts for Deepa");
    expect(html).toContain('value="dhruva"');
    expect(table({ contacts: [DEEPA], canEdit: true })).not.toContain("Dhruva paused");
  });
  test("the form for Dhruva: only Upload summary and Store visit", () => {
    const html = renderToString(<ContactForm initial={contactForm(DEEPA)} vendors={VENDORS} branches={BRANCHES} templates={templatesByType(TEMPLATES)} submitLabel="Save" busyLabel="Saving…" onSubmit={() => {}} />);
    expect(html).toContain("Upload summary");
    expect(html).toContain("Store visit");
    expect(html).not.toContain("Vendor: new lead");
    expect(html).not.toContain("Vendor: several new leads");
  });
  test("no recipients: an empty state", () => {
    expect(table({ contacts: [], canEdit: true })).toContain("No recipients yet");
  });
});

describe("vendors: Pause vendor and Pause Dhruva", () => {
  test("a Pause Dhruva row on top, paused shown; its load error as returned", () => {
    const html = renderToString(<VendorPauses vendors={VENDORS} dhruva={{ paused: true, contacts: 2, active_contacts: 1 }} canEdit onPause={() => {}} onPauseDhruva={() => {}} />);
    expect(html).toMatch(/aria-checked="true"[^>]*aria-label="Pause Dhruva"/);
    expect(html.indexOf("Pause Dhruva")).toBeLessThan(html.indexOf("Pause Phodeo"));
    const off = renderToString(<VendorPauses vendors={VENDORS} dhruva={{ paused: false, contacts: 2, active_contacts: 1 }} canEdit onPause={() => {}} onPauseDhruva={() => {}} />).replace(/<!-- -->/g, "");
    expect(off).toContain("1 of 2 contacts active");
    expect(renderToString(<VendorPauses vendors={VENDORS} dhruvaError="Forbidden" canEdit onPause={() => {}} />)).toContain("Forbidden");
  });
  test("a switch per vendor, paused shown; view-only disabled", () => {
    const html = renderToString(<VendorPauses vendors={VENDORS} canEdit onPause={() => {}} />);
    expect(html).toContain("Pause Phodeo");
    expect(html).toContain("Paused: its contacts get no alerts");
    expect(html).toContain("0 of 0 contacts active");
    expect(html).toMatch(/aria-checked="true"[^>]*aria-label="Pause Phodeo"/);
    expect(renderToString(<VendorPauses vendors={VENDORS} canEdit={false} onPause={() => {}} />).match(/role="switch"[^>]* disabled=""/g)).toHaveLength(2);
  });
});

describe("texts", () => {
  test("test templates: the four alert types", () => {
    expect(TEST_TEMPLATES.map((t) => t.value)).toEqual(ALERT_KEYS);
    expect(KIND_FILTERS.map((k) => k.value)).toEqual(["upload_summary", "store_visit", "vendor_assigned", "vendor_assigned_bulk"]);
    expect(kindLabel("vendor_lead")).toBe("New lead (old)");
  });
  test("message summaries from the template parameters", () => {
    expect(messageSummary({ kind: "upload_summary", parameters: ["Phodeo", "12", "3", "9"] })).toBe("Phodeo · 12 shared, 3 already with KOC, 9 uploaded");
    expect(messageSummary({ kind: "vendor_assigned_bulk", parameters: ["4 Dec 2026", "Phodeo", "4", "Spin 3, Wedding 1"] })).toBe("Phodeo · 4 leads (Spin 3, Wedding 1)");
  });
  test("change log: contacts, templates and vendor pauses (and older rows)", () => {
    const name = (id) => (id === 9 ? "Phodeo" : null);
    const before = { name: "Ravi", phone: "+919845012345", vendor_id: null, all_branches: true, branch_ids: [], is_active: true, alerts: { ...ALL_ON, vendor_lead: false } };
    expect(changeLines({ kind: "contact", action: "edited", before, after: { ...before, vendor_id: 9, all_branches: false, branch_ids: [4], alerts: ALL_ON } }, name))
      .toEqual(["Owner: KOC → Phodeo", "Branches: All → #4", "Vendor: new lead: Off → On"]);
    expect(changeLines({ kind: "contact", action: "paused", before, after: { ...before, is_active: false } })).toEqual(["Ravi, +919845012345: On → Off"]);
    expect(changeLines({ kind: "template", action: "edited", before: { alert_type: "vendor_lead", template_id: null, language: "en", enabled: false }, after: { alert_type: "vendor_lead", template_id: "77", language: "en", enabled: false } }))
      .toEqual(["Vendor: new lead id: — → 77"]);
    expect(changeLines({ kind: "template", action: "resumed", before: { alert_type: "store_visit", enabled: false }, after: { alert_type: "store_visit", enabled: true } })).toEqual(["Store visit: Off → On"]);
    expect(changeLines({ kind: "vendor_paused", action: "paused", before: { paused: false }, after: { paused: true } })).toEqual(["Paused: No → Yes"]);
    expect(changeLines({ kind: "dhruva_paused", action: "unpaused", before: { paused: true }, after: { paused: false } })).toEqual(["Paused: Yes → No"]);
    expect(changeLines({ kind: "contact", action: "edited", before: { ...before, owner: "vendor", vendor_id: 9 }, after: { ...before, owner: "dhruva", vendor_id: null } }, name)).toEqual(["Owner: Phodeo → Dhruva"]);
    // Older rows have no owner: KOC before, owner "koc" after is no move
    expect(changeLines({ kind: "contact", action: "edited", before, after: { ...before, owner: "koc", name: "Ravi K" } })).toEqual(["Name: Ravi → Ravi K"]);
    expect(LOG_KIND_FILTERS.map((k) => k.value)).toContain("dhruva_paused");
    expect(RECIPIENT_TYPES.map((r) => r.value)).toEqual(["admin", "dhruva", "vendor"]);
    expect(changeLines({ kind: "contact", action: "test", after: { ...before, template: "vendor_bulk", status: "failed", error: "Template not approved" } }))
      .toEqual(["Ravi, +919845012345 · Vendor: several new leads · failed · Template not approved"]);
    expect(changeLines({ kind: "vendor_alerts", action: "alerts_off", before: { alerts_enabled: true }, after: { alerts_enabled: false } })).toEqual(["Alerts: On → Off"]);
  });
  test("go-live in India time; test result", () => {
    const live = goLiveRows({ store_visit_alerts_started: "2026-12-04T05:00:00Z", vendor_alerts_started: { spin: { started_at: "2026-12-04T06:30:00Z", pairs: 1520 } } });
    expect(live[0].text).toBe("Since 4 Dec 2026, 10:30 am");
    expect(live[1]).toMatchObject({ label: "Vendor alerts: Spin", text: "Since 4 Dec 2026, 12:00 pm (1,520 existing assignments not alerted)" });
    expect(testResultText({ status: "sent", to_phone: "+919845012345" })).toEqual({ ok: true, text: "Test sent to +919845012345" });
    expect(testResultText({ status: "failed", last_error: "Invalid template" })).toEqual({ ok: false, text: "Test failed: Invalid template" });
  });
});

describe("status card", () => {
  const base = { enabled: true, api_key_set: true, templates: TEMPLATES, active_koc_contacts: 2, active_dhruva_contacts: 1, active_vendor_contacts: 5, vendors_paused: 1 };
  test("templates from /status, contact counts", () => {
    expect(templateRows(base).map((r) => [r.key, r.state])).toEqual([["upload_summary", "ready"], ["store_visit", "ready"], ["vendor_lead", "off"], ["vendor_bulk", "off"]]);
    const html = renderToString(<StatusCard status={base} />).replace(/<!-- -->/g, "");
    expect(html).toContain("Alerts on");
    expect(html).toContain("2 KOC contacts on · 1 Dhruva contacts on · 5 vendor contacts on · 1 vendors paused");
    expect(html).not.toContain("Dhruva paused");
    expect(renderToString(<StatusCard status={{ ...base, dhruva_paused: true }} />).replace(/<!-- -->/g, "")).toContain("1 vendors paused · Dhruva paused");
    expect(renderToString(<StatusCard status={{ ...base, enabled: false }} />)).toContain("Alerts off");
  });
  test("vendor new-lead alerts off: no vendor template rows, one muted line", () => {
    const html = renderToString(<StatusCard status={{ ...base, vendor_assignment_alerts_enabled: false }} />);
    expect(html).toContain("Vendor new-lead alerts: off");
    expect(html).not.toContain("Vendor: new lead<");
    expect(html).not.toContain("Vendor: several new leads");
    expect(renderToString(<StatusCard status={{ ...base, vendor_assignment_alerts_enabled: true }} />)).not.toContain("Vendor new-lead alerts: off");
  });
  test("warnings: contacts not moved, tables in an older shape", () => {
    const status = { ...base, contacts_not_moved: true, schema_problems: { crm_whatsapp_messages: { missing_columns: ["recipient_type"], fix: "run migrations/2026-12-04_vendor_whatsapp.sql" } } };
    expect(schemaProblems(status)).toEqual([{ table: "crm_whatsapp_messages", missing: "recipient_type", fix: "run migrations/2026-12-04_vendor_whatsapp.sql" }]);
    const html = renderToString(<StatusCard status={status} />).replace(/<!-- -->/g, "");
    expect(html).toContain("2026-12-08_whatsapp_contacts_templates.sql");
    expect(html).toContain("crm_whatsapp_messages");
    expect(schemaProblems({ schema_problems: {} })).toEqual([]);
  });
});

describe("who opens the page", () => {
  const user = (role) => ({ id: 1, role, name: "U", email: "u@x.in", vendor: role === "vendor" ? { id: 9, name: "Phodeo" } : null });
  test("menu: admins and view-only logins; never vendor or Dhruva logins", () => {
    expect(navFor(user("admin")).whatsapp).toBe(true);
    expect(navFor(user("viewer")).whatsapp).toBe(true);
    expect(navFor(user("vendor")).whatsapp).toBe(false);
    expect(navFor(user("dhruva")).whatsapp).toBe(false);
    expect(redirectFor(user("dhruva"), "/whatsapp-settings")).toBe("/dashboard?flow=dhruva");
  });
  test("view-only: the page says so and shows the tabs", () => {
    const u = user("viewer");
    const auth = {
      user: u, isAdmin: false, isViewer: isViewer(u), canEdit: canEdit(u), seesAll: seesAdminData(u), isVendor: false,
      isDhruva: false, vendor: null, canSeeLeads: true, isReady: true, login: async () => {}, logout: async () => {},
    };
    const html = renderToString(<AuthContext.Provider value={auth}><MemoryRouter><WhatsAppSettings /></MemoryRouter></AuthContext.Provider>);
    expect(html).toContain("View only");
    for (const tab of ["Recipients", "Change log", "Message log", "Store visits", "Templates", "Vendors"]) expect(html).toContain(tab);
    expect(html).not.toContain("Add recipient");
  });
});
