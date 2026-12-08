import { describe, expect, test } from "bun:test";
import {
  apiFilters,
  checkedFromText,
  filtersFromSearch,
  filtersToSearch,
  KPI_NOTE,
  kpiCardsOf,
  KPI_GRADIENTS,
  kwikSyncText,
  MATCHED_SOURCES,
  matchedSourceLabel,
  matchedVendorText,
  tileActive,
  tileFilter,
} from "./alreadyWithKocUtils.js";
import {
  ALREADY_PRESENT_TEXT, isAlreadyWithKocError, KIND_LABELS, kocErrors, repeatedInFileText, rowKind as kocRowKind, rowsToSend,
  savedResultText, submitLabel,
} from "../components/vendorToKoc/kocUtils.js";
import { dhruvaErrors, rowKind as dhruvaRowKind } from "./dhruvaUtils.js";

// Already with KOC (docs section 21)

describe("upload previews: rows already with KOC", () => {
  test("Vendor → KOC: already_with_koc rows are their own kind, after duplicates and errors", () => {
    expect(kocRowKind({ errors: [], already_with_koc: true })).toBe("already");
    expect(kocRowKind({ errors: [], duplicate: { reason: "existing" }, already_with_koc: true })).toBe("duplicate");
    expect(kocRowKind({ errors: [{ field: "phone", message: "x" }], already_with_koc: true })).toBe("invalid");
    expect(kocRowKind({ errors: [], already_with_koc: false })).toBe("valid");
  });
  test("Dhruva → KOC: status already_with_koc", () => {
    expect(dhruvaRowKind({ status: "already_with_koc", errors: [], flags: [] })).toBe("already");
    expect(dhruvaRowKind({ status: "already_with_koc", errors: [], flags: ["no_phone"] })).toBe("already");
    expect(dhruvaRowKind({ status: "duplicate" })).toBe("duplicate");
    expect(dhruvaRowKind({ status: "ok" })).toBe("valid");
  });
  test("bulk save result line", () => {
    expect(savedResultText(3, 2)).toBe("3 new saved, 2 already present (not added)");
    expect(savedResultText(0, undefined)).toBe("0 new saved, 0 already present (not added)");
  });
  test("row texts: repeated in this file only; already present", () => {
    expect(repeatedInFileText({ reason: "in_file", duplicate_of_row: 4 })).toBe("Repeated in this file, same as row 4");
    expect(repeatedInFileText({ reason: "in_file" })).toBe("Repeated in this file");
    expect(repeatedInFileText({ reason: "in_file", message: "From the API" })).toBe("From the API");
    expect(ALREADY_PRESENT_TEXT).toBe("Already present in our database (skipped)");
    expect([KIND_LABELS.valid, KIND_LABELS.invalid, KIND_LABELS.duplicate, KIND_LABELS.already]).toEqual(["Valid", "Needs fixing", "Repeated in file", "Already present"]);
  });
  test("submit: new and already present rows are sent, repeats and rows needing fixing are not", () => {
    const rows = [
      { row: 2, errors: [] },
      { row: 3, errors: [], already_with_koc: true },
      { row: 4, errors: [], duplicate: { reason: "in_file", duplicate_of_row: 2 } },
      { row: 5, errors: [{ field: "phone", message: "x" }] },
    ];
    expect(rowsToSend(rows, kocRowKind).map((r) => r.row)).toEqual([2, 3]);
    const dhruva = [{ row: 2, status: "ok", flags: ["no_phone"] }, { row: 3, status: "already_with_koc" }, { row: 4, status: "duplicate" }];
    expect(rowsToSend(dhruva, dhruvaRowKind, ["valid", "no_phone"]).map((r) => r.row)).toEqual([2, 3]);
    expect(submitLabel(3, 2)).toBe("Submit 3 new leads");
    expect(submitLabel(1, 0)).toBe("Submit 1 new lead");
    expect(submitLabel(0, 4)).toBe("Submit (0 new)");
  });
  test("single add: the 409's message as returned, never the duplicate text", () => {
    const message = "This lead is already with KOC, so it was not added.";
    const err = { status: 409, detail: { code: "already_with_koc", message } };
    expect(isAlreadyWithKocError(err)).toBe(true);
    expect(kocErrors(err).message).toBe(message);
    expect(dhruvaErrors(err)).toEqual({ fields: {}, message, duplicate: null });
    expect(isAlreadyWithKocError({ status: 409, detail: { message: "dup", duplicate: {} } })).toBe(false);
    expect(isAlreadyWithKocError({ status: 422, detail: { code: "already_with_koc" } })).toBe(false);
  });
});

describe("page filters", () => {
  test("read from the URL; unknown values dropped; paging defaults", () => {
    const f = filtersFromSearch(new URLSearchParams("date_from=2026-12-01&date_to=2026-12-03&flow=x&vendor_id=2&vendor_id=5&matched_source=kwik&matched_source=bogus&page=3&page_size=7"));
    expect(f).toEqual({
      date_from: "2026-12-01", date_to: "2026-12-03", flow: "", vendor_id: ["2", "5"], matched_source: ["kwik"], page: 3, page_size: 25,
    });
  });
  test("period: Today (India time) by default, ?period=all for All time; Today stays out of the URL", () => {
    const today = "2026-12-08";
    const def = filtersFromSearch(new URLSearchParams(""), today);
    expect([def.date_from, def.date_to]).toEqual([today, today]);
    expect(apiFilters(def)).toEqual({ date_from: today, date_to: today });
    expect(filtersToSearch(def, today).toString()).toBe("");
    const all = filtersFromSearch(new URLSearchParams("period=all"), today);
    expect([all.date_from, all.date_to]).toEqual(["", ""]);
    expect(apiFilters(all)).toEqual({});
    expect(filtersToSearch(all, today).toString()).toBe("period=all");
    const range = filtersFromSearch(new URLSearchParams("date_from=2026-12-01&date_to=2026-12-03"), today);
    expect(filtersToSearch(range, today).toString()).toBe("date_from=2026-12-01&date_to=2026-12-03");
    // Round trip: each period reads back the same
    for (const f of [def, all, range]) expect(filtersFromSearch(filtersToSearch(f, today), today)).toEqual(f);
  });
  test("API filters leave out empty ones; the URL keeps page and a non-default size", () => {
    const f = { date_from: "", date_to: "", flow: "dhruva", vendor_id: [], matched_source: ["spin", "kwik"], page: 2, page_size: 50 };
    expect(apiFilters(f)).toEqual({ flow: "dhruva", matched_source: ["spin", "kwik"] });
    expect(filtersToSearch(f).toString()).toBe("period=all&flow=dhruva&matched_source=spin&matched_source=kwik&page=2&page_size=50");
    expect(filtersToSearch({ ...f, page: 1, page_size: 25 }).toString()).toBe("period=all&flow=dhruva&matched_source=spin&matched_source=kwik");
  });
  test("vendor tiles: Dhruva sets the flow, a vendor its id", () => {
    expect(tileFilter({ flow: "dhruva", vendor_id: null })).toEqual({ flow: "dhruva", vendor_id: [] });
    expect(tileFilter({ flow: "vendor_to_koc", vendor_id: 2 })).toEqual({ flow: "vendor_to_koc", vendor_id: ["2"] });
    const f = { flow: "vendor_to_koc", vendor_id: ["2"] };
    expect(tileActive({ flow: "vendor_to_koc", vendor_id: 2 }, f)).toBe(true);
    expect(tileActive({ flow: "dhruva" }, f)).toBe(false);
  });
});

describe("KPIs and Kwik freshness", () => {
  const stats = {
    uploaded_rows: 6, new_saved: 3, already_known: 3, already_known_pct: 50.0,
    by_source: [{ source: "kwik", count: 1, pct: 16.7 }, { source: "whatsapp", count: 1, pct: 16.7 }],
  };
  test("cards: uploaded, new saved, already known, then each source with %", () => {
    const cards = kpiCardsOf(stats);
    expect(cards.map((c) => c.label)).toEqual([
      "Uploaded", "New saved", "Already known", "By Kwik", "By Spin", "By International", "By Wedding", "By Wedding planner",
      "By Dhruva → KOC", "By Vendors → KOC",
    ]);
    expect(cards[0]).toEqual({ key: "uploaded", label: "Uploaded", value: "6" }); // no "New saved + already known" line
    expect(cards[2]).toMatchObject({ value: "3", hint: "50% of uploaded" });
    // Every card has its own colour
    for (const c of cards) expect(KPI_GRADIENTS[c.key]).toMatch(/^from-\S+ to-\S+$/);
    expect(new Set(cards.map((c) => KPI_GRADIENTS[c.key])).size).toBe(cards.length);
    expect(cards[3]).toMatchObject({ value: "1", hint: "16.7% of uploaded" });
    expect(cards[4]).toMatchObject({ value: "0", hint: "0% of uploaded" });
    expect(matchedSourceLabel("wedding_planner")).toBe("Wedding planner");
    expect(matchedSourceLabel("dhruva")).toBe("Dhruva → KOC");
    expect(matchedSourceLabel("vendor_to_koc")).toBe("Vendors → KOC");
  });
  test("new sources: in the filter and the URL; the matched vendor; the note has no date", () => {
    expect(MATCHED_SOURCES.map((m) => m.value)).toEqual(["kwik", "spin", "whatsapp", "wedding", "wedding_planner", "dhruva", "vendor_to_koc"]);
    expect(filtersFromSearch(new URLSearchParams("matched_source=dhruva&matched_source=vendor_to_koc")).matched_source).toEqual(["dhruva", "vendor_to_koc"]);
    expect(matchedVendorText({ matched_source: "vendor_to_koc", matched_vendor_name: "Phodeo" })).toBe("Phodeo");
    expect(matchedVendorText({ matched_source: "vendor_to_koc", matched_vendor_name: null })).toBe("");
    expect(matchedVendorText({ matched_source: "spin", matched_vendor_name: "Phodeo" })).toBe("");
    expect(KPI_NOTE).toContain("A duplicate is a row repeated in the same file");
    expect(KPI_NOTE).toContain("Re-uploads of a flow's own leads count as already known (Dhruva → KOC, Vendors → KOC)");
    expect(KPI_NOTE).not.toMatch(/\d{4}/);
  });
  test("Kwik line in India time; a warning when stale or never synced", () => {
    const fresh = kwikSyncText({ last_success_at: "2026-12-03T07:20:11+00:00", contacts: 53409, stale: false, stale_after_minutes: 60 });
    expect(fresh).toEqual({ text: "Kwik last synced 3 Dec 2026, 12:50 pm · 53,409 contacts", stale: false, warning: "" });
    const stale = kwikSyncText({ last_success_at: "2026-12-03T07:20:11+00:00", contacts: 10, stale: true, stale_after_minutes: 60 });
    expect(stale.stale).toBe(true);
    expect(stale.warning).toContain("more than 60 minutes old");
    const never = kwikSyncText({ last_success_at: null, contacts: 0, stale: true });
    expect(never.text).toBe("Kwik last synced never · 0 contacts");
    expect(never.warning).toContain("not synced yet");
    expect(kwikSyncText(undefined)).toBeNull();
    expect(checkedFromText("2026-12-03")).toBe("Checked since 3 Dec 2026");
  });
});
