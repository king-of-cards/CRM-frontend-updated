// Dhruva dashboard helpers (GET /analytics/dhruva, docs section 13). Pure, no React.
// Every KPI card links to the Dhruva list with matching filters and the period;
// 0 / null still open the matching filtered list.
import { PENDING, STATUSES, dhruvaListLink, shortRupees } from "./dhruvaUtils.js";
import { AOV_FILTERS, aovOf } from "./aov.js";

export const num = (n) => (n == null || n === 0 ? "—" : Number(n).toLocaleString("en-IN"));

// Link to the list for a count (null when it shows "—")
export const linkFor = (count, filters, period) =>
  count ? dhruvaListLink(filters, period) : null;

// Update breakdown rows: Pending first, then the 7 statuses
export function statusRows(byStatus) {
  const b = byStatus ?? {};
  return [
    { key: PENDING, label: "Pending", count: b.pending ?? 0, filters: { update_status: [PENDING] } },
    ...STATUSES.map((s) => ({
      key: s.value,
      label: s.label,
      count: b[s.value] ?? 0,
      filters: { update_status: [s.value] },
    })),
  ];
}

// KPI cards link to matching Dhruva lead filters and preserve the received-date period. The 8
// Update counts are a strip below the cards (UpdateCounts), so they aren't cards here.
export function dashboardKpiCards(kpis, period) {
  const k = kpis ?? {};
  const link = (filters) => dhruvaListLink(filters, period);
  return [
    { key: "total", label: "Total leads", value: num(k.total), to: link({}) },
    {
      key: "quoted_amount",
      label: "Quoted amount",
      value: k.quoted_count ? shortRupees(k.quoted_total) : "—",
      to: link({ quote: "has" }),
    },
    {
      key: "quotes_sent",
      label: "Quotes sent",
      value: num(k.quotes_count),
      to: link({ quote: "has" }),
    },
    {
      key: "conversion_amount",
      label: "Conversion amount",
      value: k.conversion_count ? shortRupees(k.conversion_total) : "—",
      to: link({ update_status: ["converted"] }),
    },
    {
      key: "upcoming",
      label: "Upcoming events (30 days)",
      value: num(k.upcoming_30_days),
      to: link({ upcoming_days: "30" }),
    },
    {
      key: "hot",
      label: "Hot leads",
      value: num(k.hot_count),
      to: link({ hot: "yes" }),
    },
    {
      // Average of the converted leads with an amount; the link opens exactly those leads
      key: "aov",
      label: "AOV",
      value: aovText(k),
      to: link(AOV_FILTERS),
    },
  ];
}

// AOV in short rupees, or "—" when no converted lead has an amount
export function aovText(kpis) {
  const { value } = aovOf(kpis);
  return value == null ? "—" : shortRupees(Math.round(value));
}

export const pctText = (p) => (p == null ? "—" : `${p}%`);
