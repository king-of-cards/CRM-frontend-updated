import { updateCountFilter, updateCountsOf } from "./updateCounts.js";

// The KPI cards on every list page: Total leads, the six Update cards (Pending, Interested, Not
// interested, Converted, Not converted, Others; adding up to Total) and the amounts (docs/API_REFERENCE.md, "KPIs: the same everywhere, adding up to total"),
// from the list's stats.kpis, so they follow the current filters. Pure, no React.
// "—" when a value is zero or missing.

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const count = (n) => Number(n ?? 0).toLocaleString("en-IN");

// ₹45,000 · ₹1.5 L · ₹1.2 Cr
export function shortRupees(amount) {
  if (amount == null) return "—";
  if (amount >= 1e7) return `₹${+(amount / 1e7).toFixed(2)} Cr`;
  if (amount >= 1e5) return `₹${+(amount / 1e5).toFixed(1)} L`;
  return inr.format(amount);
}

const n = (v) => (v ? count(v) : "—");

// The list's Update filter for the counts (see updateCountFilter); kept under its old name
export const pendingCardFilter = updateCountFilter;

// -> [{ kind: "total", label, value }, { kind: "updates", counts, filter }, { label, value, ... }...]
// for SectionShell's stats. filter: updateCountFilter(...) makes each Update card filter the list.
export function kpiCards(kpis, filter = null) {
  const k = kpis ?? {};
  return [
    { kind: "total", label: "Total leads", value: n(k.total) },
    { kind: "updates", label: "Updates", counts: updateCountsOf(kpis), filter },
    {
      label: "Quoted amount",
      value: k.quoted_count ? shortRupees(k.quoted_total ?? 0) : "—",
    },
    {
      label: "Conversion amount",
      value: k.conversion_count ? shortRupees(k.conversion_total ?? 0) : "—",
    },
  ];
}
