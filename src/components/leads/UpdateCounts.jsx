import { Link } from "react-router";
import { AlertTriangle, Check } from "lucide-react";
import { checkText } from "./updateCounts.js";

// The 9 Update counts as a compact strip (two per row on phones, three on wider screens), then
// "= Total ✓" (or a warning when they don't add up). Each count opens the filtered list.
//   counts: updateCountsOf(...)
//   actionFor(key) -> { to } (a link), { onClick, active } (a list's filter, or a chooser) or {}
export default function UpdateCounts({ counts, actionFor = () => ({}), loading = false, className = "" }) {
  const check = loading ? null : checkText(counts);
  return (
    <div className={`rounded-2xl bg-white p-2.5 ring-1 ring-gray-100 ${className}`} aria-label="Update counts">
      <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Updates</p>
        {check && (
          <span
            title={check.title}
            role={counts.check === "mismatch" ? "alert" : undefined}
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${
              counts.check === "ok" ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-amber-50 text-amber-800 ring-amber-300"
            }`}
          >
            {counts.check === "ok" ? <Check size={12} aria-hidden="true" /> : <AlertTriangle size={12} aria-hidden="true" />}
            {check.short}
          </span>
        )}
      </div>
      <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {counts.items.map((item) => (
          <li key={item.key} className="min-w-0">
            <CountChip item={item} action={actionFor(item.key) ?? {}} loading={loading} />
          </li>
        ))}
      </ul>
    </div>
  );
}

const TONES = {
  amber: "bg-amber-50 text-amber-800 ring-amber-100",
  emerald: "bg-emerald-50 text-emerald-800 ring-emerald-100",
  sky: "bg-sky-50 text-sky-800 ring-sky-100",
  yellow: "bg-yellow-50 text-yellow-800 ring-yellow-100",
  rose: "bg-rose-50 text-rose-800 ring-rose-100",
  orange: "bg-orange-50 text-orange-800 ring-orange-100",
  violet: "bg-violet-50 text-violet-800 ring-violet-100",
  gray: "bg-gray-50 text-gray-700 ring-gray-100",
};

function CountChip({ item, action, loading }) {
  const value = loading || item.count == null ? "—" : item.count.toLocaleString("en-IN");
  const tone = item.count ? TONES[item.tone] : "bg-gray-50/60 text-gray-500 ring-gray-100";
  const cls = `flex min-h-9 w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs ring-1 ${tone}`;
  const body = (
    <>
      <span className="min-w-0 truncate" title={item.label}>{item.label}</span>
      <span className="shrink-0 font-bold tabular-nums">{value}</span>
    </>
  );
  const hint = `Show ${item.label.toLowerCase()} leads`;
  if (action.to) {
    return <Link to={action.to} title={hint} className={`${cls} transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-brand-600`}>{body}</Link>;
  }
  if (action.onClick) {
    return (
      <button
        type="button"
        onClick={action.onClick}
        aria-pressed={action.active === undefined ? undefined : Boolean(action.active)}
        title={action.active ? `Showing ${item.label.toLowerCase()} leads; click to show all` : hint}
        className={`${cls} transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-brand-600 ${action.active ? "ring-2 ring-brand-500" : ""}`}
      >
        {body}
      </button>
    );
  }
  return <div className={cls}>{body}</div>;
}
