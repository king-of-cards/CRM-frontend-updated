import { describe, expect, test } from "bun:test";
import { KOC_TO_DHRUVA_SORTS, sortParams, WEDDING_SORTS } from "./listSorts.js";

// docs/API_REFERENCE.md section 24: every list opens newest first; "Newest first" / "Oldest first"
// send the sort the docs name for that list
const pick = (sorts, label) => sortParams(sorts.find((s) => s.label === label)?.value);

describe("Newest first / Oldest first", () => {
  test("Wedding: submitted_at desc / asc; newest first is the default", () => {
    expect(WEDDING_SORTS[0].label).toBe("Newest first");
    expect(pick(WEDDING_SORTS, "Newest first")).toEqual({ sort: "submitted_at", order: "desc" });
    expect(pick(WEDDING_SORTS, "Oldest first")).toEqual({ sort: "submitted_at", order: "asc" });
  });
  test("KOC → Dhruva: received desc / asc; newest first is the default", () => {
    expect(KOC_TO_DHRUVA_SORTS[0].label).toBe("Newest first");
    expect(pick(KOC_TO_DHRUVA_SORTS, "Newest first")).toEqual({ sort: "received", order: "desc" });
    expect(pick(KOC_TO_DHRUVA_SORTS, "Oldest first")).toEqual({ sort: "received", order: "asc" });
  });
  test("an empty value sends no sort", () => {
    expect(sortParams("")).toEqual({});
  });
});
