import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { AuthContext } from "../../auth/context.js";
import Users from "../../pages/Users.jsx";
import { AllLeadRules } from "./VendorsSection.jsx";
import {
  PAUSED_TEXT,
  activeVendors,
  addKeyword,
  conditionSave,
  conditionState,
  conditionText,
  currentRules,
  istInputValue,
  keywordSuggestions,
  logEntryText,
  newRuleBody,
  ruleChanges,
  ruleForm,
  sameKeywords,
  toInputValue,
} from "./leadRules.js";

// Lead rules on the Team page (docs section 22)

describe("India time", () => {
  test("API times -> datetime-local values in India time", () => {
    expect(toInputValue("2026-11-21T00:00:00+05:30")).toBe("2026-11-21T00:00");
    expect(toInputValue("2026-11-20T18:30:00Z")).toBe("2026-11-21T00:00");
    expect(toInputValue("2026-11-21T09:15")).toBe("2026-11-21T09:15");
    expect(toInputValue(null)).toBe("");
    expect(istInputValue(new Date("2026-12-03T07:20:11Z"))).toBe("2026-12-03T12:50");
  });
});

describe("service conditions", () => {
  test("null = takes every Spin lead; [] = paused; else keywords", () => {
    expect(conditionState({ keywords: null })).toBe("all");
    expect(conditionState(null)).toBe("all");
    expect(conditionState({ keywords: [] })).toBe("paused");
    expect(conditionState({ keywords: ["photography"] })).toBe("keywords");
    expect(conditionText({ keywords: [] })).toBe(PAUSED_TEXT);
    expect(PAUSED_TEXT).toBe("Paused — takes no Spin leads automatically");
    expect(conditionText(null)).toBe("Takes every Spin lead");
    expect(conditionText({ keywords: ["photography", "videography"] })).toBe("Only leads naming: photography, videography");
  });
  test("empty chips remove the condition; chips set it", () => {
    expect(conditionSave([])).toEqual({ action: "remove" });
    expect(conditionSave(["  ", ""])).toEqual({ action: "remove" });
    expect(conditionSave([" photo  graphy "])).toEqual({ action: "set", keywords: ["photo graphy"] });
  });
  test("chips: trimmed, repeats (any case) dropped; compared ignoring case and order", () => {
    expect(addKeyword(["Photography"], "  photography ")).toEqual(["Photography"]);
    expect(addKeyword(["Photography"], "Videography")).toEqual(["Photography", "Videography"]);
    expect(addKeyword([], "   ")).toEqual([]);
    expect(sameKeywords(["B", "a"], ["A", "b"])).toBe(true);
    expect(sameKeywords(["a"], ["a", "b"])).toBe(false);
  });
});

describe("partner rules", () => {
  const rule = {
    id: 1, keyword: "Wedding Gifts & Return Gifts", vendor_id: 5, vendor_name: "Kraftyz",
    active_from: "2026-11-21T00:00:00+05:30", active_to: null, status: "active",
  };
  test("a new rule: keyword cleaned, vendor by id, India-time from, optional end", () => {
    expect(newRuleBody({ keyword: " Gifts  ", active_from: "2026-12-03T10:00", active_to: "" }, 5)).toEqual({
      keyword: "Gifts", vendor_id: 5, active_from: "2026-12-03T10:00", active_to: null,
    });
    expect(newRuleBody({ keyword: "Gifts", active_from: "", active_to: "2027-01-01T00:00" }, "7").active_from).toBeUndefined();
  });
  test("an edit sends only what changed; clearing To sends null (no end)", () => {
    const form = ruleForm(rule);
    expect(form).toEqual({ keyword: rule.keyword, vendor_id: "5", active_from: "2026-11-21T00:00", active_to: "" });
    expect(ruleChanges(rule, form)).toEqual({});
    expect(ruleChanges(rule, { ...form, active_to: "2026-12-31T23:59", vendor_id: "6" })).toEqual({ vendor_id: 6, active_to: "2026-12-31T23:59" });
    expect(ruleChanges({ ...rule, active_to: "2026-12-31T23:59:00+05:30" }, form)).toEqual({ active_to: null });
  });
  test("summary: active and upcoming only, active first", () => {
    const list = currentRules([
      { id: 1, keyword: "b", status: "upcoming", active_from: "2027" },
      { id: 2, keyword: "a", status: "ended" },
      { id: 3, keyword: "c", status: "active", active_from: "2026" },
    ]);
    expect(list.map((r) => r.id)).toEqual([3, 1]);
  });
  test("vendors and suggestions", () => {
    expect(activeVendors([{ id: 1, is_active: true }, { id: 2, is_active: false }]).map((v) => v.id)).toEqual([1]);
    expect(keywordSuggestions([{ value: " Photography ", count: 3 }, { value: "Photography" }, { value: "" }, null])).toEqual(["Photography"]);
  });
  test("change log lines", () => {
    const t = logEntryText({
      kind: "partner_rule", action: "ended",
      before: { keyword: "Gifts", active_from: "2026-11-21T00:00:00+05:30", active_to: null },
      after: { keyword: "Gifts", active_from: "2026-11-21T00:00:00+05:30", active_to: "2026-12-03T12:50:00+05:30" },
    });
    expect(t.title).toBe("Ended · Partner rule");
    expect(t.before).toBe("Gifts (21 Nov 2026, 12:00 am → no end)");
    expect(t.after).toBe("Gifts (21 Nov 2026, 12:00 am → 3 Dec 2026, 12:50 pm)");
    const c = logEntryText({ kind: "service_condition", action: "set", before: { keywords: null }, after: { keywords: [] } });
    expect(c).toEqual({ title: "Set · Services it takes", before: "Takes every Spin lead", after: PAUSED_TEXT });
  });
});

describe("Team page", () => {
  test("All lead rules: keyword → vendor, from, to, status", () => {
    const html = renderToString(
      <AllLeadRules
        rules={[
          { id: 1, keyword: "Gifts", vendor_name: "Kraftyz", active_from: "2026-11-21T00:00:00+05:30", active_to: null, status: "active" },
          { id: 2, keyword: "Old", vendor_name: "Phodeo", active_from: "2026-01-01T00:00:00+05:30", active_to: "2026-02-01T00:00:00+05:30", status: "ended" },
        ]}
        fallback={false}
        error=""
      />,
    );
    expect(html).toContain("All lead rules");
    expect(html).toContain("Kraftyz");
    expect(html).toContain("no end");
    expect(html).not.toContain("Phodeo");
  });
  test("view-only logins: only the Vendors section, read-only", () => {
    const auth = {
      user: { id: 4, role: "viewer", name: "Viewer" }, isAdmin: false, isViewer: true, canEdit: false, seesAll: true,
      isVendor: false, isDhruva: false, vendor: null, canSeeLeads: true, isReady: true, login: async () => {}, logout: async () => {},
    };
    const html = renderToString(
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={["/users"]}>
          <Users />
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(html).toContain('id="vendors-title"');
    expect(html).toContain("All lead rules");
    expect(html).not.toContain("Team members");
    expect(html).not.toContain("Add vendor");
  });
});
