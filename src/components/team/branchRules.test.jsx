import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { BranchRulesSummary } from "./VendorsSection.jsx";
import { BranchRulesBlock } from "./LeadRulesPanel.jsx";
import {
  BRANCH_CHANGE_TEXT,
  branchRuleChanges,
  branchRuleForm,
  branchRuleSummary,
  fromText,
  logEntryText,
  newBranchRuleBody,
  sortBranchRules,
} from "./leadRules.js";

// Branch vendor rules (docs/API_REFERENCE.md section 22): a spin lead's branch vendor by the date
// it was received. Team → Vendors → Lead rules ("Branches" per vendor, "Branch rules" summary).

const HSR_PHODEO = {
  id: 3, branch_id: 2, branch_name: "HSR Layout", vendor_id: 2, vendor_name: "Phodeo",
  active_from: null, active_to: "2026-12-05T00:00:00+05:30", status: "active",
};
const HSR_OHP = {
  id: 9, branch_id: 2, branch_name: "HSR Layout", vendor_id: 3, vendor_name: "OHP",
  active_from: "2026-12-05T00:00:00+05:30", active_to: null, status: "upcoming",
};
const HOODI = {
  id: 4, branch_id: 5, branch_name: "Hoodi", vendor_id: 2, vendor_name: "Phodeo",
  active_from: null, active_to: null, status: "active",
};
const OLD = { id: 1, branch_id: 5, branch_name: "Hoodi", vendor_id: 1, vendor_name: "RJ", active_from: null, active_to: "2026-01-01T00:00:00+05:30", status: "ended" };

describe("the form and what is sent", () => {
  test("add: from a time (India time), or from the beginning", () => {
    const form = { branch_id: "2", vendor_id: "3", from_beginning: false, active_from: "2026-12-05T00:00", active_to: "" };
    expect(newBranchRuleBody(form)).toEqual({ branch_id: 2, vendor_id: 3, active_from: "2026-12-05T00:00", active_to: null });
    expect(newBranchRuleBody({ ...form, from_beginning: true, active_to: "2026-12-05T00:00" })).toEqual({
      branch_id: 2, vendor_id: 3, active_to: "2026-12-05T00:00", from_beginning: true,
    });
  });
  test("edit: only what changed (null start = from the beginning, null end = no end)", () => {
    const form = branchRuleForm(HSR_PHODEO);
    expect(form).toEqual({ branch_id: "2", vendor_id: "2", from_beginning: true, active_from: "", active_to: "2026-12-05T00:00" });
    expect(branchRuleChanges(HSR_PHODEO, form)).toEqual({});
    expect(branchRuleChanges(HSR_PHODEO, { ...form, active_to: "" })).toEqual({ active_to: null });
    expect(branchRuleChanges(HSR_PHODEO, { ...form, from_beginning: false, active_from: "2026-11-01T00:00" })).toEqual({ active_from: "2026-11-01T00:00" });
    expect(branchRuleChanges(HSR_OHP, { ...branchRuleForm(HSR_OHP), from_beginning: true, vendor_id: "2" })).toEqual({ vendor_id: 2, active_from: null });
  });
  test("a new rule starts now unless changed", () => {
    expect(branchRuleForm(null, 3, new Date("2026-12-04T06:30:00Z"))).toMatchObject({ vendor_id: "3", from_beginning: false, active_from: "2026-12-04T12:00" });
  });
});

describe("reading the rules", () => {
  test("order: active, upcoming, ended; by branch", () => {
    expect(sortBranchRules([OLD, HSR_OHP, HOODI, HSR_PHODEO]).map((r) => r.id)).toEqual([4, 3, 9, 1]);
    expect(fromText(null)).toBe("From the beginning");
  });
  test("summary: each branch's vendor now and its next scheduled change", () => {
    expect(branchRuleSummary([OLD, HSR_OHP, HOODI, HSR_PHODEO])).toEqual([
      { branch_id: 5, branch_name: "Hoodi", now: HOODI, next: null },
      { branch_id: 2, branch_name: "HSR Layout", now: HSR_PHODEO, next: HSR_OHP },
    ]);
    const html = renderToString(<BranchRulesSummary rules={[OLD, HSR_OHP, HOODI, HSR_PHODEO]} fallback={false} error="" />);
    expect(html).toContain("Branch rules");
    expect(html).toContain("HSR Layout");
    expect(html).toContain("From 5 Dec 2026, 12:00 am");
    expect(html).toContain("None scheduled");
    expect(html).not.toContain("RJ");
  });
  test("the change log names the branch and the vendors", () => {
    const t = logEntryText(
      { kind: "branch_vendor", action: "updated", branch_id: 2, branch_name: "HSR Layout", vendor_id: 2, vendor_name: "Phodeo",
        before: { branch_id: 2, vendor_id: 2, active_from: null, active_to: null },
        after: { branch_id: 2, vendor_id: 2, active_from: null, active_to: "2026-12-05T00:00:00+05:30", from_branches_page: true } },
      () => "?",
    );
    expect(t.title).toBe("Changed · Branch rule: HSR Layout (Branches page)");
    expect(t.before).toBe("Phodeo (From the beginning → no end)");
    expect(t.after).toBe("Phodeo (From the beginning → 5 Dec 2026, 12:00 am)");
  });
});

describe("a vendor's Branches", () => {
  const html = (canEdit, active = true) =>
    renderToString(<BranchRulesBlock rules={sortBranchRules([HSR_PHODEO, OLD])} editable={canEdit && active} canEdit={canEdit} active={active} onAdd={() => {}} onEdit={() => {}} onEnd={() => {}} />);
  test("admins: Add, Edit, End (not on an ended rule)", () => {
    const out = html(true);
    expect(out).toContain("Add branch");
    expect(out).toContain("Edit branch rule HSR Layout");
    expect(out).toContain("End branch rule HSR Layout");
    expect(out).not.toContain("End branch rule Hoodi");
  });
  test("view-only: the table, no buttons", () => {
    const out = html(false);
    expect(out).toContain("HSR Layout");
    expect(out).not.toContain("Add branch");
    expect(out).not.toContain("Edit branch rule");
  });
  test("the Branches page confirm text", () => {
    expect(BRANCH_CHANGE_TEXT).toContain("ends the current rule now and starts a new one from now");
  });
});
