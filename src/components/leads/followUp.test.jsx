import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { asksFollowUp, DID_NOT_PICK, followUpSave, tomorrowIst, withUpdate } from "./followUp.js";
import FollowUpPrompt from "./FollowUpPrompt.jsx";
import { UPDATE_OPTIONS, updateInfo } from "../../api/leadCrm.js";
import { STATUSES as KOC_STATUSES, statusLabel } from "../vendorToKoc/kocUtils.js";
import { STATUSES as DHRUVA_STATUSES } from "../../pages/dhruvaUtils.js";
import { UPDATE_LABELS } from "./leadFilters.js";
import { OPEN_UPDATES } from "../../pages/kocToDhruvaUtils.js";

// "Did not pick call" (docs/API_REFERENCE.md section 27): in every Update list, and choosing it
// offers a follow-up date, tomorrow by default, saved with it

describe("the value everywhere", () => {
  test("every Update list has it, right after Will call back", () => {
    for (const list of [UPDATE_OPTIONS, KOC_STATUSES, DHRUVA_STATUSES]) {
      const values = list.map((o) => o.value);
      expect(values[values.indexOf("will_call_back") + 1]).toBe(DID_NOT_PICK);
    }
    expect(updateInfo(DID_NOT_PICK).label).toBe("Did not pick call");
    expect(statusLabel(DID_NOT_PICK)).toBe("Did not pick call");
    expect(UPDATE_LABELS[DID_NOT_PICK]).toBe("Did not pick call");
  });
  test("an open status for KOC → Dhruva", () => {
    expect(OPEN_UPDATES).toContain(DID_NOT_PICK);
  });
});

describe("the follow-up date", () => {
  test("tomorrow in India time, also late in the evening", () => {
    expect(tomorrowIst(new Date("2026-12-04T10:00:00+05:30"))).toBe("2026-12-05");
    expect(tomorrowIst(new Date("2026-12-04T23:30:00+05:30"))).toBe("2026-12-05"); // 18:00 UTC
    expect(tomorrowIst(new Date("2026-12-31T08:00:00+05:30"))).toBe("2027-01-01");
  });
  test("one save: the Update with the date (an empty date: the Update alone)", () => {
    expect(followUpSave("2026-12-05")).toEqual({ update_status: DID_NOT_PICK, follow_up_date: "2026-12-05" });
    expect(followUpSave("")).toEqual({ update_status: DID_NOT_PICK });
  });
  test("panels: choosing it fills an empty date with tomorrow, keeps one already set", () => {
    const now = new Date("2026-12-04T10:00:00+05:30");
    expect(withUpdate({ update_status: "", follow_up_date: "" }, DID_NOT_PICK, { now })).toEqual({ update_status: DID_NOT_PICK, follow_up_date: "2026-12-05" });
    expect(withUpdate({ update_status: "", follow_up_date: "2026-12-20" }, DID_NOT_PICK, { now }).follow_up_date).toBe("2026-12-20");
    expect(withUpdate({ update_status: "", follow_up_date: "" }, "interested", { now })).toEqual({ update_status: "interested", follow_up_date: "" });
    expect(asksFollowUp("will_call_back")).toBe(false);
  });
  test("the inline prompt starts at tomorrow, with Save and Cancel", () => {
    const html = renderToString(<FollowUpPrompt onSave={() => {}} onCancel={() => {}} />);
    expect(html).toContain(`value="${tomorrowIst()}"`);
    expect(html).toContain("Follow-up date");
    expect(html).toContain("Save");
    expect(html).toContain("Cancel");
  });
});
