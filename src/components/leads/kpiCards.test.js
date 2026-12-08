import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { kpiCards, pendingCardFilter } from "./kpiCards.js";
import { checkText, UPDATE_KEYS, updateCountFilter, updateCountsOf } from "./updateCounts.js";
import UpdateCounts from "./UpdateCounts.jsx";

// The list pages' numbers: Total leads, the six Update cards (Pending, Interested, Not interested,
// Converted, Not converted, Others = the other four; adding up to Total) and the amounts
// (docs/API_REFERENCE.md, "KPIs: the same everywhere, adding up to total")

const KPIS = {
  total: 120, pending: 52, interested: 14, will_call_back: 10, did_not_pick_call: 8, not_interested: 9,
  purchased_elsewhere: 12, purchased_with_us: 5, converted: 6, not_converted: 4,
  quoted_count: 11, quoted_total: 1650000, converted_pct: 5.0, conversion_count: 5, conversion_total: 720000,
};
const cardValues = (k) => kpiCards(k).filter((c) => c.kind !== "updates").map((c) => [c.label, c.value]);

describe("KPI cards (stats.kpis)", () => {
  test("Total leads, the Update cards, then the amount cards", () => {
    const cards = kpiCards(KPIS);
    expect(cards.map((c) => c.label)).toEqual(["Total leads", "Updates", "Quoted amount", "Conversion amount"]);
    expect(cardValues(KPIS)).toEqual([
      ["Total leads", "120"],
      ["Quoted amount", "₹16.5 L"],
      ["Conversion amount", "₹7.2 L"],
    ]);
    expect(cards[0].kind).toBe("total");
    expect(cards[1].counts.items.map((i) => [i.label, i.count])).toEqual([
      ["Pending", 52], ["Interested", 14], ["Not interested", 9], ["Converted", 6], ["Not converted", 4], ["Others", 35],
    ]);
    expect(cards[1].counts.items[5].parts.map((p) => [p.label, p.count])).toEqual([
      ["Will call back", 10], ["Did not pick call", 8], ["Already purchased elsewhere", 12], ["Already purchased with us", 5],
    ]);
  });
  test("— for zero or missing values (and while loading)", () => {
    expect(cardValues({ total: 0, quoted_count: 0, conversion_count: 0 }).map(([, v]) => v)).toEqual(["—", "—", "—"]);
    expect(cardValues(undefined).map(([, v]) => v)).toEqual(["—", "—", "—"]);
    expect(kpiCards(undefined)[1].counts.check).toBeNull();
  });
  test("cards contain no subtitle field", () => {
    expect(kpiCards({}).every((card) => !Object.hasOwn(card, "subtitle"))).toBe(true);
  });
});

describe("the six Update cards add up to Total", () => {
  test("they add up: = Total ✓", () => {
    const c = updateCountsOf(KPIS);
    expect(UPDATE_KEYS).toHaveLength(9);
    expect(c).toMatchObject({ total: 120, sum: 120, check: "ok" });
    expect(checkText(c).short).toBe("= Total ✓");
  });
  test("they don't: a warning with both numbers", () => {
    const c = updateCountsOf({ ...KPIS, not_converted: 2 });
    expect(c).toMatchObject({ total: 120, sum: 118, check: "mismatch" });
    expect(checkText(c).short).toBe("≠ Total: 118 of 120");
    // A count the answer leaves out counts as missing, so it doesn't add up either
    const { will_call_back: _, ...older } = KPIS;
    expect(updateCountsOf(older).check).toBe("mismatch");
  });
  test("by_status blocks use received; a total can be given", () => {
    expect(updateCountsOf({ ...KPIS, total: undefined, received: 120 }).check).toBe("ok");
    expect(updateCountsOf(KPIS, 121).check).toBe("mismatch");
    expect(checkText(updateCountsOf(null))).toBeNull();
  });
});

describe("each count filters the list", () => {
  const card = (filters, update) => kpiCards(KPIS, pendingCardFilter(filters, update))[1];
  test("without update: no filter", () => {
    expect(card({}, null).filter).toBeNull();
  });
  test("click sets update_status=<that key> (other filters are kept by update)", () => {
    const calls = [];
    const { filter } = card({ update_status: ["interested"], city: "Pune" }, (u) => calls.push(u));
    expect(filter.activeKey).toBe("interested");
    filter.pick("will_call_back");
    filter.pick("interested");
    expect(calls).toEqual([{ update_status: ["will_call_back"] }, { update_status: [] }]);
  });
  test("several Updates chosen: none is active", () => {
    expect(updateCountFilter({ update_status: ["pending", "converted"] }, () => {}).activeKey).toBeNull();
  });
  test("Others: all four at once (active when exactly those four), or one of them", () => {
    const calls = [];
    const four = ["will_call_back", "did_not_pick_call", "purchased_elsewhere", "purchased_with_us"];
    const none = updateCountFilter({}, (u) => calls.push(u));
    none.pick("others");
    expect(calls).toEqual([{ update_status: four }]);
    const on = updateCountFilter({ update_status: [...four].reverse() }, (u) => calls.push(u));
    expect(on.activeKey).toBe("others");
    on.pick("others");
    on.pick("did_not_pick_call");
    expect(calls.slice(1)).toEqual([{ update_status: [] }, { update_status: ["did_not_pick_call"] }]);
  });
});

describe("the cards", () => {
  const html = (props) => renderToString(<MemoryRouter><UpdateCounts {...props} /></MemoryRouter>);
  test("five cards and the Others dropdown (All four + the four), buttons on a list; Total with the check", () => {
    const out = html({ counts: updateCountsOf(KPIS), total: { value: "120" }, actionFor: (key) => ({ onClick: () => {}, active: key === "pending" }) });
    expect(out.match(/<button/g)).toHaveLength(10);
    expect(out.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(out).toContain("<details");
    expect(out).toContain("All four");
    expect(out).toContain("Already purchased elsewhere");
    expect(out).toContain("Total leads");
    expect(out).toContain("= Total ✓");
    expect(out.match(/>Will call back</g)).toHaveLength(1); // not a card of its own: only in the dropdown
  });
  test("a hint under a card (the conversion %)", () => {
    expect(html({ counts: updateCountsOf(KPIS), hints: { converted: "5% of shared" } })).toContain("5% of shared");
  });
  test("links on a dashboard; a warning when they don't add up", () => {
    const out = html({ counts: updateCountsOf({ ...KPIS, pending: 51 }), actionFor: (key) => ({ to: `/x?update_status=${key}` }) });
    expect(out.match(/<a /g)).toHaveLength(10);
    expect(out).toContain('href="/x?update_status=not_converted"');
    expect(out).toContain('href="/x?update_status=others"');
    expect(out).toContain("≠ Total: 119 of 120");
    expect(out).toContain('role="alert"');
  });
  test("loading: dashes, no check", () => {
    const out = html({ counts: updateCountsOf(null), loading: true });
    expect(out).not.toContain("Total ✓");
    expect(out).toContain("—");
  });
});
