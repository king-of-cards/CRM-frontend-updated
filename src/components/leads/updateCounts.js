// The 9 Update counts next to Total leads, on every list and dashboard (docs/API_REFERENCE.md,
// "KPIs: the same everywhere, adding up to total"). Pure, no React.
// pending + interested + will_call_back + did_not_pick_call + not_interested + purchased_elsewhere + purchased_with_us
// + converted + not_converted = total, in every `kpis` and `by_status` block; the strip shows
// "= Total ✓", or a warning when an answer doesn't add up.

export const UPDATE_COUNTS = [
  { key: "pending", label: "Pending", tone: "amber" },
  { key: "interested", label: "Interested", tone: "emerald" },
  { key: "will_call_back", label: "Will call back", tone: "sky" },
  { key: "did_not_pick_call", label: "Did not pick call", tone: "yellow" },
  { key: "not_interested", label: "Not interested", tone: "rose" },
  { key: "purchased_elsewhere", label: "Already purchased elsewhere", tone: "orange" },
  { key: "purchased_with_us", label: "Already purchased with us", tone: "violet" },
  { key: "converted", label: "Converted", tone: "emerald" },
  { key: "not_converted", label: "Not converted", tone: "gray" },
];
export const UPDATE_KEYS = UPDATE_COUNTS.map((u) => u.key);

const number = (v) => (v == null || v === "" || Number.isNaN(Number(v)) ? null : Number(v));

// block: a kpis or by_status object; its total is `total` (or `received` / `shared`, as some
// dashboards name it), or totalOverride.
// -> { items: [{ key, label, tone, count }], total, sum, check: "ok" | "mismatch" | null }
// check is null while there is nothing to check (loading, no total).
export function updateCountsOf(block, totalOverride) {
  const b = block ?? null;
  const items = UPDATE_COUNTS.map((u) => ({ ...u, count: b ? number(b[u.key]) : null }));
  const total = number(totalOverride ?? b?.total ?? b?.received ?? b?.shared);
  const sum = items.reduce((s, i) => s + (i.count ?? 0), 0);
  const check = !b || total == null ? null : sum === total ? "ok" : "mismatch";
  return { items, total, sum, check };
}

const fmt = (n) => Number(n).toLocaleString("en-IN");

// "= Total ✓" or the warning, with a longer title for the tooltip
export function checkText({ total, sum, check }) {
  if (check === "ok") return { short: "= Total ✓", title: `The 9 Update counts add up to the ${fmt(total)} total leads` };
  if (check === "mismatch") {
    return {
      short: `≠ Total: ${fmt(sum)} of ${fmt(total)}`,
      title: `The 9 Update counts add up to ${fmt(sum)}, but Total leads is ${fmt(total)}. Refresh; if it stays, tell the backend team.`,
    };
  }
  return null;
}

// A list's Update filter for the counts: clicking a count shows only those leads (other filters
// kept); clicking it again removes the filter. -> { activeKey, pick(key) } or null (no filters)
export function updateCountFilter(filters, update) {
  if (!update) return null;
  const statuses = filters?.update_status ?? [];
  const list = Array.isArray(statuses) ? statuses : [statuses];
  const activeKey = list.length === 1 ? list[0] : null;
  return { activeKey, pick: (key) => update({ update_status: activeKey === key ? [] : [key] }) };
}
