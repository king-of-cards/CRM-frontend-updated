import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { AuthContext } from "../../auth/context.js";
import { canEdit, isViewer, navFor, redirectFor, seesAdminData } from "../../auth/permissions.js";
import NumberList from "./NumberList.jsx";
import StatusCard from "./StatusCard.jsx";
import WhatsAppSettings from "../../pages/WhatsAppSettings.jsx";
import {
  changeLines, goLiveRows, KIND_FILTERS, kindLabel, messageSummary, templateRows, TEST_TEMPLATES, testResultText,
} from "./whatsappUtils.js";

// WhatsApp settings (docs/API_REFERENCE.md sections 20 and 25)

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
  test("each endpoint", async () => {
    const api = await import("../../api/whatsappAlerts.js");
    calls = [];
    await api.getAlertStatus();
    await api.testRecipient(4, "visit");
    await api.listVendorAlerts();
    await api.addVendorNumber(9, { name: "Ravi", phone: "98450 12345" });
    await api.updateVendorNumber(12, { is_active: false });
    await api.deleteVendorNumber(12);
    await api.testVendorNumber(12, "upload_summary");
    await api.setVendorAlerts(9, false);
    await api.listMessages({ page: 2, recipientType: "vendor", vendorId: "9", kind: "store_visit" });
    await api.listChangeLog({ vendorId: "9" });
    await api.listStoreVisitAlerts({ flow: "dhruva" });
    const p = "/whatsapp-alerts";
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      `GET ${p}/status`,
      `POST ${p}/test`,
      `GET ${p}/vendors`,
      `POST ${p}/vendors/9/numbers`,
      `PATCH ${p}/vendor-numbers/12`,
      `DELETE ${p}/vendor-numbers/12`,
      `POST ${p}/vendor-numbers/12/test`,
      `PUT ${p}/vendors/9/alerts`,
      `GET ${p}/messages`,
      `GET ${p}/log`,
      `GET ${p}/store-visit-alerts`,
    ]);
    expect(calls[1].body).toEqual({ recipient_id: 4, template: "visit" });
    expect(calls[3].body).toEqual({ name: "Ravi", phone: "98450 12345" });
    expect(calls[6].body).toEqual({ template: "upload_summary" });
    expect(calls[7].body).toEqual({ enabled: false });
    expect(calls[8].query).toEqual({ page: "2", page_size: "25", recipient_type: "vendor", vendor_id: "9", kind: "store_visit" });
    expect(calls[9].query).toEqual({ page: "1", page_size: "25", vendor_id: "9" });
    expect(calls[10].query).toEqual({ page: "1", page_size: "25", flow: "dhruva" });
  });
});

describe("texts", () => {
  test("test templates: Upload summary or Store visit only (no old lead / bulk admin templates)", () => {
    expect(TEST_TEMPLATES.map((t) => t.value)).toEqual(["upload_summary", "visit"]);
    expect(KIND_FILTERS.map((k) => k.value)).toEqual(["upload_summary", "store_visit", "vendor_assigned", "vendor_assigned_bulk"]);
    expect(kindLabel("vendor_lead")).toBe("New lead (old)");
  });
  test("message summaries from the template parameters", () => {
    expect(messageSummary({ kind: "upload_summary", parameters: ["Phodeo", "12", "3", "9"] })).toBe("Phodeo · 12 shared, 3 already with KOC, 9 uploaded");
    expect(messageSummary({ kind: "store_visit", parameters: ["Dhruva", "Ravi, 9845012345", "Mysore store", "4 Dec 2026"] })).toBe("Dhruva · Ravi, 9845012345 · Mysore store · 4 Dec 2026");
    expect(messageSummary({ kind: "vendor_assigned_bulk", parameters: ["4 Dec 2026", "Phodeo", "4", "Spin 3, Wedding 1"] })).toBe("Phodeo · 4 leads (Spin 3, Wedding 1)");
  });
  test("change log: before → after", () => {
    const n = { name: "Ravi", phone: "+919845012345", is_active: true };
    expect(changeLines({ action: "edited", before: n, after: { ...n, name: "Ravi K", phone: "+919845000000" } }))
      .toEqual(["Name: Ravi → Ravi K", "Phone: +919845012345 → +919845000000"]);
    expect(changeLines({ action: "paused", before: n, after: { ...n, is_active: false } })).toEqual(["Ravi, +919845012345: On → Off"]);
    expect(changeLines({ action: "alerts_off", before: { alerts_enabled: true }, after: { alerts_enabled: false } })).toEqual(["Alerts: On → Off"]);
    expect(changeLines({ action: "removed", before: n, after: null })).toEqual(["Ravi, +919845012345"]);
    expect(changeLines({ action: "test", after: { ...n, template: "visit", status: "failed", error: "Template not approved" } }))
      .toEqual(["Ravi, +919845012345 · Store visit · failed · Template not approved"]);
  });
  test("status: template ids set or missing; go-live in India time", () => {
    const rows = templateRows({ upload_summary_template_id: "123", visit_template_id: "", vendor_lead_template_id: null, vendor_bulk_template_id: "9" });
    expect(rows.filter((r) => r.missing).map((r) => r.setting)).toEqual(["KWIKENGAGE_VISIT_TEMPLATE_ID", "KWIKENGAGE_VENDOR_LEAD_TEMPLATE_ID"]);
    const live = goLiveRows({ store_visit_alerts_started: "2026-12-04T05:00:00Z", vendor_alerts_started: { spin: { started_at: "2026-12-04T06:30:00Z", pairs: 1520 } } });
    expect(live[0].text).toBe("Since 4 Dec 2026, 10:30 am");
    expect(live[1]).toMatchObject({ label: "Vendor alerts: Spin", text: "Since 4 Dec 2026, 12:00 pm (1,520 existing assignments not alerted)" });
    expect(goLiveRows({})[0].text).toContain("Not started yet");
  });
  test("test result", () => {
    expect(testResultText({ status: "sent", to_phone: "+919845012345" })).toEqual({ ok: true, text: "Test sent to +919845012345" });
    expect(testResultText({ status: "failed", last_error: "Invalid template" })).toEqual({ ok: false, text: "Test failed: Invalid template" });
  });
});

describe("numbers: admins edit, view-only logins read", () => {
  const numbers = [{ id: 1, name: "Ravi", phone: "+919845012345", is_active: true }];
  const empty = "No numbers — this vendor gets no WhatsApp alerts";
  const list = (props) => renderToString(<NumberList numbers={numbers} owner="Phodeo" emptyText={empty} {...props} />);
  test("admin: Add, Test, Edit, Remove and the switch", () => {
    const html = list({ canEdit: true });
    for (const text of ["Add number", "Test", "Edit", "Remove Ravi"]) expect(html).toContain(text);
    expect(html).not.toMatch(/role="switch"[^>]* disabled=""/);
  });
  test("view-only: the numbers and a disabled switch, no buttons", () => {
    const html = list({ canEdit: false });
    expect(html).toContain("Ravi");
    expect(html).not.toContain("Add number");
    expect(html).not.toContain("Remove Ravi");
    expect(html).toMatch(/role="switch"[^>]* disabled=""/);
  });
  test("a vendor with no numbers", () => {
    expect(renderToString(<NumberList numbers={[]} canEdit owner="X" emptyText={empty} />)).toContain(empty);
  });
});

describe("status card", () => {
  test("alerts on/off, missing template warning", () => {
    const html = renderToString(<StatusCard status={{ enabled: false, api_key_set: true, upload_summary_template_id: "1", visit_template_id: null }} />);
    expect(html).toContain("Alerts off");
    expect(html.replace(/<!-- -->/g, "")).toContain("Missing (KWIKENGAGE_VISIT_TEMPLATE_ID)");
    expect(html).toContain('role="alert"');
    expect(renderToString(<StatusCard status={{ enabled: true, api_key_set: true }} />)).toContain("Alerts on");
  });
  const base = { enabled: true, api_key_set: true, upload_summary_template_id: "1", visit_template_id: "2", vendor_lead_template_id: null, vendor_bulk_template_id: null };
  test("vendor assignment alerts off: no vendor template rows or warning, one muted line", () => {
    for (const off of [{ vendor_assignment_alerts_enabled: false }, { vendor_assignment_alerts: false }, { vendor_assignment_alerts: "off" }]) {
      const html = renderToString(<StatusCard status={{ ...base, ...off }} />).replace(/<!-- -->/g, "");
      expect(html).toContain("Vendor new-lead alerts: off");
      expect(html).not.toContain("Vendor: one lead");
      expect(html).not.toContain("Vendor: several leads");
      expect(html).not.toContain("KWIKENGAGE_VENDOR_");
      expect(html).not.toContain('role="alert"');
      expect(templateRows({ ...base, ...off }).map((r) => r.key)).toEqual(["upload_summary", "visit"]);
    }
  });
  test("on, or not reported: the vendor rows and their warning as before", () => {
    for (const on of [{}, { vendor_assignment_alerts_enabled: true }]) {
      const html = renderToString(<StatusCard status={{ ...base, ...on }} />).replace(/<!-- -->/g, "");
      expect(html).not.toContain("Vendor new-lead alerts: off");
      expect(html).toContain("Vendor: one lead");
      expect(html).toContain("Missing (KWIKENGAGE_VENDOR_LEAD_TEMPLATE_ID)");
      expect(html).toContain('role="alert"');
    }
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
    for (const tab of ["Numbers", "Change log", "Message log", "Store visits"]) expect(html).toContain(tab);
  });
});
