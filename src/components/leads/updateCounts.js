// The Update cards next to Total leads, on every list and dashboard (docs/API_REFERENCE.md,
// "KPIs: the same everywhere, adding up to total"). Pure, no React.
// Six cards: Pending, Interested, Not interested, Converted, Not converted and Others, where Others =
// Will call back + Did not pick call + Already purchased elsewhere + Already purchased with us (its
// dropdown lists the four). The six add up to Total: "= Total ✓", or a warning when they don't.

export const MAIN_UPDATES = [
  { key: "pending", label: "Pending", tone: "amber" },
  { key: "interested", label: "Interested", tone: "emerald" },
  { key: "not_interested", label: "Not interested", tone: "rose" },
  { key: "converted", label: "Converted", tone: "emerald" },
  { key: "not_converted", label: "Not converted", tone: "gray" },
];
export const OTHER_UPDATES = [
  { key: "will_call_back", label: "Will call back" },
  { key: "did_not_pick_call", label: "Did not pick call" },
  { key: "purchased_elsewhere", label: "Already purchased elsewhere" },
  { key: "purchased_with_us", label: "Already purchased with us" },
];
export const OTHERS = "others";
export const OTHER_KEYS = OTHER_UPDATES.map((u) => u.key);

// Every Update value (the 9), with its label
export const UPDATE_COUNTS = [...MAIN_UPDATES, ...OTHER_UPDATES];
export const UPDATE_KEYS = UPDATE_COUNTS.map((u) => u.key);
export const updateLabel = (key) => (key === OTHERS ? "Others" : (UPDATE_COUNTS.find((u) => u.key === key)?.label ?? key));

// The update_status filter behind a card: Others = its four values
export const updateStatusesOf = (key) => (key === OTHERS ? [...OTHER_KEYS] : [key]);

const number = (v) => (v == null || v === "" || Number.isNaN(Number(v)) ? null : Number(v));

// block: a kpis or by_status object; its total is `total` (or `received` / `shared`, as some
// dashboards name it), or totalOverride.
// -> { items: [{ key, label, tone, count, parts? }], total, sum, check: "ok" | "mismatch" | null }
// items: the five main values, then Others ({ parts: the four, each with its count }).
// check is null while there is nothing to check (loading, no total).
export function updateCountsOf(block, totalOverride) {
  const b = block ?? null;
  const countOf = (key) => (b ? number(b[key]) : null);
  const parts = OTHER_UPDATES.map((u) => ({ ...u, count: countOf(u.key) }));
  const othersCount = parts.every((p) => p.count == null) ? null : parts.reduce((s, p) => s + (p.count ?? 0), 0);
  const items = [
    ...MAIN_UPDATES.map((u) => ({ ...u, count: countOf(u.key) })),
    { key: OTHERS, label: "Others", tone: "sky", count: othersCount, parts },
  ];
  const total = number(totalOverride ?? b?.total ?? b?.received ?? b?.shared);
  // A value the answer leaves out counts as missing, so it doesn't add up either
  const missing = b ? UPDATE_KEYS.some((k) => countOf(k) == null) : false;
  const sum = items.reduce((s, i) => s + (i.count ?? 0), 0);
  const check = !b || total == null ? null : sum === total && !missing ? "ok" : "mismatch";
  return { items, total, sum, check };
}

const fmt = (n) => Number(n).toLocaleString("en-IN");

// "= Total ✓" or the warning, with a longer title for the tooltip
export function checkText({ total, sum, check }) {
  if (check === "ok") return { short: "= Total ✓", title: `Pending, Interested, Not interested, Converted, Not converted and Others add up to the ${fmt(total)} total leads` };
  if (check === "mismatch") {
    return {
      short: `≠ Total: ${fmt(sum)} of ${fmt(total)}`,
      title: `The Update cards add up to ${fmt(sum)}, but Total leads is ${fmt(total)}. Refresh; if it stays, tell the backend team.`,
    };
  }
  return null;
}

// A list's Update filter for the cards: clicking a card (or an Others entry) shows only those leads
// (other filters kept); clicking the active one again removes the filter.
// -> { activeKey, pick(key) } or null (no filters). activeKey: a value, "others" (its four) or null.
export function updateCountFilter(filters, update) {
  if (!update) return null;
  const statuses = filters?.update_status ?? [];
  const list = Array.isArray(statuses) ? statuses : [statuses];
  const isOthers = list.length === OTHER_KEYS.length && OTHER_KEYS.every((k) => list.includes(k));
  const activeKey = isOthers ? OTHERS : list.length === 1 ? list[0] : null;
  return { activeKey, pick: (key) => update({ update_status: activeKey === key ? [] : updateStatusesOf(key) }) };
}
