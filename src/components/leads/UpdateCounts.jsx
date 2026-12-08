import { Link } from "react-router";
import { AlertTriangle, Check, ChevronDown } from "lucide-react";
import { checkText, OTHERS } from "./updateCounts.js";

// The Update cards, the same on every list and dashboard: Pending, Interested, Not interested,
// Converted, Not converted and Others (Will call back + Did not pick call + Already purchased
// elsewhere + Already purchased with us; its dropdown lists "All four" and each one with its count).
// They add up to Total leads: "= Total ✓" (or a warning) on the Total card, or above the cards.
//   counts: updateCountsOf(...)
//   actionFor(key) -> { to } (a link), { onClick, active } (a list's filter, or a chooser) or {};
//     key is a value or "others" (all four)
//   total: { value, label? } shows a Total leads card first (lists); without it the check is a header
//   hints: { [key]: text } a small line under a card's number (e.g. the conversion %)
export default function UpdateCounts({ counts, actionFor = () => ({}), loading = false, className = "", total = null, hints = {} }) {
  const check = loading ? null : checkText(counts);
  const badge = check && <CheckBadge check={check} ok={counts.check === "ok"} />;
  const cols = total ? "grid-cols-2 sm:grid-cols-4 xl:grid-cols-7" : "grid-cols-2 sm:grid-cols-3 xl:grid-cols-6";
  return (
    <div className={className} aria-label="Update counts">
      {!total && badge && <div className="mb-2 flex justify-end">{badge}</div>}
      <ul className={`grid gap-3 ${cols}`}>
        {total && (
          <li className="min-w-0">
            <div className={`${BOX} bg-gray-50 text-gray-500 ring-gray-100`}>
              <p className="text-xs font-medium leading-snug sm:font-normal">{total.label ?? "Total leads"}</p>
              <p className="mt-2 text-xl font-bold tabular-nums text-gray-900 sm:mt-1">{total.value ?? "—"}</p>
              {badge && <div className="mt-1">{badge}</div>}
            </div>
          </li>
        )}
        {counts.items.map((item) => (
          <li key={item.key} className="min-w-0">
            {item.key === OTHERS ? (
              <OthersCard item={item} actionFor={actionFor} loading={loading} />
            ) : (
              <UpdateCard item={item} action={actionFor(item.key) ?? {}} loading={loading} hint={hints[item.key]} />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

const BOX = "flex h-full min-h-[5.5rem] w-full flex-col justify-between rounded-2xl px-3.5 py-3 text-left ring-1 sm:min-h-0 sm:px-4";
const FOCUS = "transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-brand-600";

const TONES = {
  amber: "bg-amber-50 text-amber-800 ring-amber-100",
  emerald: "bg-emerald-50 text-emerald-800 ring-emerald-100",
  sky: "bg-sky-50 text-sky-800 ring-sky-100",
  rose: "bg-rose-50 text-rose-800 ring-rose-100",
  gray: "bg-gray-50 text-gray-700 ring-gray-100",
};
const MUTED = "bg-gray-50/60 text-gray-500 ring-gray-100";

const shown = (count, loading) => (loading || count == null ? "—" : count.toLocaleString("en-IN"));

function CheckBadge({ check, ok }) {
  return (
    <span
      title={check.title}
      role={ok ? undefined : "alert"}
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${
        ok ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-amber-50 text-amber-800 ring-amber-300"
      }`}
    >
      {ok ? <Check size={12} aria-hidden="true" /> : <AlertTriangle size={12} aria-hidden="true" />}
      {check.short}
    </span>
  );
}

function UpdateCard({ item, action, loading, hint }) {
  const tone = item.count ? TONES[item.tone] : MUTED;
  const cls = `${BOX} ${tone}`;
  const body = (
    <>
      <span className="text-xs font-medium leading-snug sm:font-normal">{item.label}</span>
      <span className="mt-2 text-xl font-bold tabular-nums sm:mt-1">{shown(item.count, loading)}</span>
      {hint && <span className="text-[11px] opacity-80">{hint}</span>}
    </>
  );
  const label = item.label.toLowerCase();
  if (action.to) return <Link to={action.to} title={`Show ${label} leads`} className={`${cls} ${FOCUS}`}>{body}</Link>;
  if (action.onClick) {
    return (
      <button
        type="button"
        onClick={action.onClick}
        aria-pressed={action.active === undefined ? undefined : Boolean(action.active)}
        title={action.active ? `Showing ${label} leads; click to show all` : `Show ${label} leads`}
        className={`${cls} ${FOCUS} ${action.active ? "ring-2 ring-brand-500" : ""}`}
      >
        {body}
      </button>
    );
  }
  return <div className={cls}>{body}</div>;
}

// Others: the combined count; the card opens a dropdown with "All four" and each of the four
function OthersCard({ item, actionFor, loading }) {
  const entries = [{ key: OTHERS, label: "All four", count: item.count }, ...item.parts];
  const anyActive = entries.some((e) => actionFor(e.key)?.active);
  const tone = item.count ? TONES[item.tone] : MUTED;
  // close the dropdown after a choice
  const close = (e) => e.currentTarget.closest("details")?.removeAttribute("open");
  return (
    <details className="group relative h-full">
      <summary
        title="Will call back, Did not pick call, Already purchased elsewhere and Already purchased with us"
        className={`${BOX} ${tone} ${FOCUS} cursor-pointer list-none [&::-webkit-details-marker]:hidden ${anyActive ? "ring-2 ring-brand-500" : ""}`}
      >
        <span className="flex items-center justify-between gap-1 text-xs font-medium leading-snug sm:font-normal">
          Others
          <ChevronDown size={14} aria-hidden="true" className="shrink-0 transition group-open:rotate-180" />
        </span>
        <span className="mt-2 text-xl font-bold tabular-nums sm:mt-1">{shown(item.count, loading)}</span>
      </summary>
      <ul className="absolute right-0 z-20 mt-1 w-64 max-w-[80vw] rounded-xl bg-white p-1 shadow-lg ring-1 ring-gray-200" aria-label="Others">
        {entries.map((e) => {
          const action = actionFor(e.key) ?? {};
          const cls = `flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm text-gray-700 ${
            action.active ? "bg-brand-50 font-semibold text-brand-700" : ""
          }`;
          const body = (
            <>
              <span className="min-w-0">{e.label}</span>
              <span className="shrink-0 font-semibold tabular-nums">{shown(e.count, loading)}</span>
            </>
          );
          const hint = e.key === OTHERS ? "Show all four" : `Show ${e.label.toLowerCase()} leads`;
          return (
            <li key={e.key}>
              {action.to ? (
                <Link to={action.to} onClick={close} title={hint} className={`${cls} hover:bg-gray-50`}>{body}</Link>
              ) : action.onClick ? (
                <button
                  type="button"
                  aria-pressed={action.active === undefined ? undefined : Boolean(action.active)}
                  onClick={(ev) => {
                    close(ev);
                    action.onClick();
                  }}
                  title={action.active ? `Showing these leads; click to show all` : hint}
                  className={`${cls} hover:bg-gray-50`}
                >
                  {body}
                </button>
              ) : (
                <div className={cls}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}
