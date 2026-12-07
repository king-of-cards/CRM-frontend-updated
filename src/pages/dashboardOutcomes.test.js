import { describe, expect, test } from "bun:test";
import { outcomeCells, outcomeLink, shortRupees, singleSourceKpiLinks, sourceKpiDestinations } from "./dashboardOutcomes.js";

const texts = (o) => outcomeCells(o).map((c) => c.text);

describe("outcome values", () => {
  test("normal values", () => {
    expect(
      texts({
        leads: 60,
        pending: 40,
        interested: 12,
        converted: 5,
        converted_pct: 8.3,
        quoted_count: 6,
        quoted_total: 240000,
        conversion_count: 4,
        conversion_total: 180000,
      }),
    ).toEqual(["₹2.4 L · 6 quotes", "₹1.8 L · 4"]);
  });
  test("one quote; % hidden when null", () => {
    expect(texts({ interested: 1, converted: 1, converted_pct: null, quoted_count: 1, quoted_total: 45000 })).toEqual([
      "₹45,000 · 1 quote",
      "—",
    ]);
  });
  test("zeros and a missing source show — and aren't links", () => {
    const zero = outcomeCells({ leads: 3, pending: 0, interested: 0, converted: 0, converted_pct: 0, quoted_count: 0, quoted_total: 0, conversion_count: 0, conversion_total: 0 });
    expect(zero.map((c) => c.text)).toEqual(["—", "—"]);
    expect(zero.every((c) => c.filter === null)).toBe(true);
    expect(texts(null)).toEqual(["—", "—"]);
  });
  test("labels: the two amounts only (Pending / Interested / Converted are the Update cards)", () => {
    expect(outcomeCells({}).map((c) => c.label)).toEqual(["QUOTATION AMOUNT", "CONVERSION AMOUNT"]);
    expect(outcomeCells({}).filter((c) => c.wide).map((c) => c.key)).toEqual(["quoted", "conversion"]);
  });
  test("short Indian amounts", () => {
    expect(shortRupees(45000)).toBe("₹45,000");
    expect(shortRupees(150000)).toBe("₹1.5 L");
    expect(shortRupees(12000000)).toBe("₹1.2 Cr");
  });
});

describe("links", () => {
  const cells = outcomeCells({ pending: 4, interested: 2, converted: 1, quoted_count: 1, quoted_total: 5000, conversion_count: 1, conversion_total: 4000 });
  test("filter + the Dashboard's dates", () => {
    const period = { from: "2026-10-18", to: "2026-11-16" };
    expect(cells.map((c) => outcomeLink("/leads/wedding", c.filter, period))).toEqual([
      "/leads/wedding?quote=has&date_from=2026-10-18&date_to=2026-11-16",
      "/leads/wedding?conversion=has&date_from=2026-10-18&date_to=2026-11-16",
    ]);
  });
  test("All time: no dates", () => {
    expect(outcomeLink("/leads/spin", cells[1].filter, { all: true })).toBe("/leads/spin?conversion=has");
  });
  test("Pending: the single-source link and the source chooser", () => {
    expect(singleSourceKpiLinks("wedding", { all: true }).pending).toBe("/leads/wedding?update_status=pending");
    const outcomes = { spin: { pending: 5 }, wedding: { pending: 0 }, wedding_planner: { pending: 2 } };
    expect(sourceKpiDestinations(outcomes, "pending", { from: "2026-11-01", to: "2026-11-05" }).map((c) => [c.source, c.count, c.to])).toEqual([
      ["spin", 5, "/leads/spin?update_status=pending&date_from=2026-11-01&date_to=2026-11-05"],
      ["wedding_planner", 2, "/leads/wedding-planner?update_status=pending&date_from=2026-11-01&date_to=2026-11-05"],
    ]);
  });
});

describe("Others: its four Update values", () => {
  const four = "update_status=will_call_back&update_status=did_not_pick_call&update_status=purchased_elsewhere&update_status=purchased_with_us";
  test("the link repeats update_status; the count is the sum of the four", () => {
    expect(singleSourceKpiLinks("spin", { all: true }).others).toBe(`/leads/spin?${four}`);
    const outcomes = { spin: { will_call_back: 2, did_not_pick_call: 1 }, wedding: { purchased_with_us: 0 }, whatsapp: { purchased_elsewhere: 3 } };
    expect(sourceKpiDestinations(outcomes, "others", { all: true }).map((c) => [c.source, c.count, c.to])).toEqual([
      ["spin", 3, `/leads/spin?${four}`],
      ["whatsapp", 3, `/leads/international?${four}`],
    ]);
  });
});

describe("aggregate KPI source destinations", () => {
  test("single source opens directly and carries the date period", () => {
    expect(sourceKpiDestinations({ wedding: { quotes_count: 2 } }, "quotes", { from: "2026-11-01", to: "2026-11-05" })).toEqual([
      { source: "wedding", label: "Wedding", count: 2, to: "/leads/wedding?quote=has&date_from=2026-11-01&date_to=2026-11-05" },
    ]);
  });
  test("several sources produce chooser links with their supported filters", () => {
    expect(sourceKpiDestinations({ spin: { hot_count: 1 }, wedding_planner: { hot_count: 3 } }, "hot", { all: true }).map((choice) => choice.to)).toEqual([
      "/leads/spin?hot=yes",
      "/leads/wedding-planner?hot=yes",
    ]);
  });
  test("AOV links open exactly the converted leads with an amount, with the period", () => {
    const outcomes = { spin: { conversion_amount_count: 0 }, wedding: { conversion_amount_count: 2, conversion_count: 5 }, wedding_planner: { conversion_amount_count: 1 } };
    expect(sourceKpiDestinations(outcomes, "aov", { from: "2026-11-01", to: "2026-11-05" })).toEqual([
      { source: "wedding", label: "Wedding", count: 2, to: "/leads/wedding?update_status=converted&conversion=has&date_from=2026-11-01&date_to=2026-11-05" },
      { source: "wedding_planner", label: "Wedding planner", count: 1, to: "/leads/wedding-planner?update_status=converted&conversion=has&date_from=2026-11-01&date_to=2026-11-05" },
    ]);
  });
});

describe("KPI choosers: the four KOC → Vendors sources (gift leads are in Spin)", () => {
  test("Hot leads, Quotes sent and AOV choosers list Spin and the sheet sources only", () => {
    const outcomes = {
      spin: { hot_count: 1, quotes_count: 1, conversion_amount_count: 1 },
      wedding_gifts: { hot_count: 2, quotes_count: 3, conversion_amount_count: 4 }, // an old API's extra key is ignored
      wedding: { hot_count: 5, quotes_count: 0, conversion_amount_count: 0 },
    };
    expect(sourceKpiDestinations(outcomes, "hot", { all: true }).map((c) => [c.label, c.count, c.to])).toEqual([
      ["Spin leads", 1, "/leads/spin?hot=yes"],
      ["Wedding", 5, "/leads/wedding?hot=yes"],
    ]);
    expect(sourceKpiDestinations(outcomes, "aov", { all: true })[0].to).toBe("/leads/spin?update_status=converted&conversion=has");
  });
  test("no choice when the workflow database can't be read (outcome null)", () => {
    expect(sourceKpiDestinations({ spin: null, wedding: { hot_count: 1 } }, "hot", { all: true }).map((c) => c.source)).toEqual(["wedding"]);
  });
});
