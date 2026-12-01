import { describe, expect, test } from "bun:test";
import { kpiCards, pendingCardFilter } from "./kpiCards.js";

const values = (k) => kpiCards(k).map((c) => [c.label, c.value]);

describe("KPI cards (stats.kpis)", () => {
  test("Total, Pending and the six cards, in order, with their formats", () => {
    expect(
      values({
        total: 120,
        pending: 80,
        interested: 14,
        not_interested: 9,
        quoted_count: 11,
        quoted_total: 1650000,
        converted: 6,
        converted_pct: 5.0,
        conversion_count: 5,
        conversion_total: 720000,
      }),
    ).toEqual([
      ["Total leads", "120"],
      ["Pending", "80"],
      ["Interested", "14"],
      ["Not interested", "9"],
      ["Quoted amount", "₹16.5 L"],
      ["Converted", "6"],
      ["Conversion amount", "₹7.2 L"],
    ]);
  });
  test("— for zero or missing values (and while loading)", () => {
    const zero = { total: 0, pending: 0, interested: 0, not_interested: 0, quoted_count: 0, quoted_total: 0, converted: 0, converted_pct: null, conversion_count: 0, conversion_total: 0 };
    expect(kpiCards(zero).map((c) => c.value)).toEqual(["—", "—", "—", "—", "—", "—", "—"]);
    expect(kpiCards(undefined).map((c) => c.value)).toEqual(["—", "—", "—", "—", "—", "—", "—"]);
  });
  test("one quote; % hidden when null", () => {
    expect(values({ total: 3, quoted_count: 1, quoted_total: 45000, converted: 1, converted_pct: null })).toEqual([
      ["Total leads", "3"],
      ["Pending", "—"],
      ["Interested", "—"],
      ["Not interested", "—"],
      ["Quoted amount", "₹45,000"],
      ["Converted", "1"],
      ["Conversion amount", "—"],
    ]);
  });
  test("cards contain no subtitle field", () => {
    expect(kpiCards({}).every((card) => !Object.hasOwn(card, "subtitle"))).toBe(true);
  });
});

describe("Pending card filters the list", () => {
  const pendingCard = (filters, update) => kpiCards({ pending: 4 }, pendingCardFilter(filters, update))[1];

  test("without a filter it is a plain card; only Pending is clickable", () => {
    expect(pendingCard({}, null).onClick).toBeUndefined();
    const cards = kpiCards({}, pendingCardFilter({}, () => {}));
    expect(cards.filter((c) => c.onClick).map((c) => c.label)).toEqual(["Pending"]);
  });
  test("click sets update_status=pending (other filters are kept by update)", () => {
    const calls = [];
    const card = pendingCard({ update_status: ["interested"], city: "Pune" }, (u) => calls.push(u));
    expect(card.active).toBe(false);
    card.onClick();
    expect(calls).toEqual([{ update_status: ["pending"] }]);
  });
  test("active when the list shows only pending leads; clicking again removes it", () => {
    const calls = [];
    const card = pendingCard({ update_status: ["pending"] }, (u) => calls.push(u));
    expect(card.active).toBe(true);
    expect(card.tone).toBe("amber");
    card.onClick();
    expect(calls).toEqual([{ update_status: [] }]);
  });
});
