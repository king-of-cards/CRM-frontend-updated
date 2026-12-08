import { useCallback, useEffect, useRef, useState } from "react";
import { isMultiVendor } from "./leadVendors.js";
import ContactActions from "../shared/ContactActions.jsx";
import { useSearchParams } from "react-router";
import {
  ChevronLeft,
  ChevronRight,
  PanelRightOpen,
  RefreshCw,
  Search,
} from "lucide-react";
import { listSheetSources, syncSheet } from "../../api/sheets.js";
import { saveLeadCrm } from "../../api/leadCrm.js";
import { AmountCell, CrmHeaderCells, InlineCrmCells, UpdateCell, VendorCell } from "./InlineCrm.jsx";
import LeadPanel from "./LeadPanel.jsx";
import { PAGE_SIZES } from "./leadFilters.js";
import { useAuth } from "../../auth/useAuth.js";
import { setSourceLeadHot } from "../../api/hotLeads.js";
import HotLeadStar from "./HotLeadStar.jsx";
import { toggleHotOptimistically } from "./hotLeadToggle.js";
import AlsoInBadges from "./AlsoInBadges.jsx";
import { formatDateTime, formatDay } from "../shared/dates.js";
import { kpiGridCols } from "../shared/kpiGrid.js";
import UpdateCounts from "./UpdateCounts.jsx";

// One design for every lead section (Spin, International, Wedding, Wedding planner):
// the section frame, stat chips, toolbar, the table with contact buttons + CRM columns,
// expandable details and pagination. Each section only says WHAT to show.

// Phone cards: amount cells sit left under their label (in the table they are right-aligned)
export const CARD_AMOUNTS = "[&_.justify-end]:justify-start [&_.justify-end]:px-0";

// ── Small helpers ────────────────────────────────────────────────────────
export const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
export const fmt = (n) => (n == null ? "—" : Number(n).toLocaleString("en-IN"));

export function shortMoney(amount) {
  if (amount == null) return null;
  if (amount >= 1e7) return `₹${+(amount / 1e7).toFixed(2)} Cr`;
  if (amount >= 1e5) return `₹${+(amount / 1e5).toFixed(1)} L`;
  return inr.format(amount);
}

export function timeAgo(iso) {
  if (!iso) return "never";
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return formatDay(iso);
}

// "19 Nov 2026, 10:30 am" (India time); null when empty
export function dateTime(iso) {
  if (!iso) return null;
  return formatDateTime(iso);
}

// "19 Nov 2026"; null when empty
export function dayDate(isoDate) {
  if (!isoDate) return null;
  return formatDay(isoDate);
}

// "in 12 days" / "Passed" for an event date
export function countdown(isoDate) {
  if (!isoDate) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = new Date(
    String(isoDate).length === 10 ? `${isoDate}T00:00:00` : isoDate,
  );
  if (Number.isNaN(d.getTime())) return null;
  const days = Math.round((d - today) / 86400000);
  if (days < 0) return { text: "Passed", tone: "text-gray-400" };
  if (days === 0) return { text: "Today", tone: "text-rose-600" };
  if (days <= 30)
    return {
      text: `in ${days} d`,
      tone: days <= 14 ? "text-rose-600" : "text-amber-600",
    };
  const months = Math.round(days / 30.4);
  return {
    text: months < 12 ? `in ${months} mo` : `in ${+(days / 365).toFixed(1)} yr`,
    tone: "text-gray-400",
  };
}

// Phone digits with country code: 10-digit numbers are Indian (+91)
export function phoneDigits(value) {
  let d = String(value ?? "").replace(/\D/g, "");
  if (!d) return null;
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length === 10) d = `91${d}`;
  return d.length >= 8 ? d : null;
}

const AVATARS = [
  "from-brand-500 to-brand-700",
  "from-violet-500 to-violet-700",
  "from-rose-500 to-rose-700",
  "from-amber-500 to-amber-600",
  "from-sky-500 to-sky-700",
  "from-emerald-500 to-emerald-700",
];
const initials = (name) =>
  String(name || "?")
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "#";
const avatarTone = (name) =>
  AVATARS[
    [...String(name || "")].reduce((t, c) => t + c.charCodeAt(0), 0) %
      AVATARS.length
  ];

// ── Section look per source ──────────────────────────────────────────────
export const THEMES = {
  spin: {
    tag: "Spin",
    chip: "from-sky-500 to-sky-700",
    tagCls: "bg-sky-50 text-sky-700 ring-sky-200",
  },
  whatsapp: {
    tag: "International",
    chip: "from-violet-500 to-violet-700",
    tagCls: "bg-violet-50 text-violet-700 ring-violet-200",
  },
  wedding: {
    tag: "Wedding",
    chip: "from-rose-500 to-rose-700",
    tagCls: "bg-rose-50 text-rose-700 ring-rose-200",
  },
  wedding_planner: {
    tag: "Wedding planner",
    chip: "from-amber-500 to-amber-600",
    tagCls: "bg-amber-50 text-amber-700 ring-amber-200",
  },
  // KOC → Dhruva (docs section 18)
  koc_to_dhruva: {
    tag: "KOC → Dhruva",
    chip: "from-indigo-500 to-indigo-700",
    tagCls: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  },
};

// ── Hooks ────────────────────────────────────────────────────────────────
// Search box that waits until typing pauses
export function useDebounced(value, ms = 400) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

// Last sync of a Google Sheet source + "Sync now"
export function useSheetSync(source, onSynced) {
  const [lastSync, setLastSync] = useState(
    () =>
      listSheetSources.peek()?.sources.find((s) => s.source === source) ?? null,
  );
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState(null);

  const loadLastSync = useCallback(() => {
    listSheetSources()
      .then((res) =>
        setLastSync(res.sources.find((s) => s.source === source) ?? null),
      )
      .catch(() => {});
  }, [source]);

  useEffect(() => {
    if (source) loadLastSync();
  }, [source, loadLastSync]);

  const sync = useCallback(async () => {
    setSyncing(true);
    setMessage(null);
    try {
      const run = await syncSheet(source);
      const changes = [
        run.inserted && `${run.inserted} new`,
        run.updated && `${run.updated} updated`,
        run.removed && `${run.removed} removed`,
      ].filter(Boolean);
      setMessage({
        kind: "ok",
        text: changes.length
          ? `Synced: ${changes.join(", ")}.`
          : "Synced. No changes in the sheet.",
      });
      loadLastSync();
      onSynced?.();
    } catch (err) {
      setMessage({
        kind: "error",
        text:
          err.status === 409
            ? "A sync is already running. Try again in a moment."
            : err.message,
      });
    } finally {
      setSyncing(false);
    }
  }, [source, loadLastSync, onSynced]);

  return { lastSync, syncing, message, setMessage, sync };
}

// ── Frame ────────────────────────────────────────────────────────────────
export function SectionShell({
  theme,
  icon: Icon,
  title,
  subtitle,
  action,
  message,
  stats,
  toolbar,
  children,
  footer,
}) {
  const t = THEMES[theme];
  // stats: Total leads ({ kind: "total" }) and the six Update cards ({ kind: "updates" }, from
  // kpiCards) in one row, then the other cards (amounts, ...)
  const updates = (stats ?? []).find((s) => s.kind === "updates");
  const total = updates ? (stats ?? []).find((s) => s.kind === "total") : null;
  const cards = (stats ?? []).filter((s) => s.kind !== "updates" && s !== total);
  return (
    <section className="mt-6 overflow-hidden rounded-3xl bg-white ring-1 ring-gray-100 shadow-lg shadow-gray-200/50">
      {/* Coloured strip */}
      <div className={`h-1 bg-linear-to-r ${t.chip}`} />

      <div className="flex flex-wrap items-start justify-between gap-3 px-4 pt-5 sm:gap-4 sm:px-6">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={`flex h-11 w-11 items-center justify-center rounded-2xl bg-linear-to-br text-white shadow-md ${t.chip}`}
            aria-hidden="true"
          >
            <Icon size={20} />
          </span>
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-gray-900">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-sm text-gray-500">{subtitle}</p>
            )}
          </div>
        </div>
        {action}
      </div>

      {message && (
        <p
          role={message.kind === "error" ? "alert" : "status"}
          className={`mx-6 mt-4 rounded-xl px-4 py-2.5 text-sm ring-1 ${
            message.kind === "error"
              ? "bg-red-50 text-red-700 ring-red-200"
              : "bg-emerald-50 text-emerald-700 ring-emerald-200"
          }`}
        >
          {message.text}
        </p>
      )}

      {updates && (
        <div className="mt-4 px-4 sm:mt-5 sm:px-6">
          <UpdateCounts
            counts={updates.counts}
            total={total ? { label: total.label, value: total.value } : null}
            actionFor={(key) =>
              updates.filter ? { onClick: () => updates.filter.pick(key), active: updates.filter.activeKey === key } : {}
            }
          />
        </div>
      )}

      {cards.length > 0 && (
        <div
          className={`${updates ? "mt-3" : "mt-4 sm:mt-5"} grid gap-3 px-4 sm:px-6 ${kpiGridCols(cards.length)}`}
          aria-label="Key numbers"
        >
          {/* Phones: two per row, every number visible (as on the Dashboard) */}
          {cards.map((s) => {
            const tone =
              {
                rose: "bg-rose-50 text-rose-700 ring-rose-100",
                amber: "bg-amber-50 text-amber-700 ring-amber-100",
                emerald: "bg-emerald-50 text-emerald-700 ring-emerald-100",
              }[s.tone] ?? "bg-gray-50 text-gray-500 ring-gray-100";
            const box = `flex min-h-[5.5rem] flex-col justify-between rounded-2xl px-3.5 py-3 ring-1 sm:min-h-0 sm:px-4 sm:py-3 ${tone}`;
            const body = (
              <>
                <p className="text-xs font-medium leading-snug sm:font-normal">{s.label}</p>
                <p
                  className={`mt-2 text-xl font-bold tabular-nums sm:mt-1 ${s.tone ? "" : "text-gray-900"}`}
                >
                  {s.value ?? "—"}
                </p>
              </>
            );
            // A card with onClick filters the list (e.g. Pending); active = that filter is on
            return s.onClick ? (
              <button
                key={s.label}
                type="button"
                onClick={s.onClick}
                aria-pressed={Boolean(s.active)}
                title={s.active ? `Showing ${s.label.toLowerCase()} leads; click to show all` : `Show ${s.label.toLowerCase()} leads`}
                className={`${box} text-left transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-brand-600 ${s.active ? "ring-2 ring-brand-500" : ""}`}
              >
                {body}
              </button>
            ) : (
              <div key={s.label} className={box}>
                {body}
              </div>
            );
          })}
        </div>
      )}

      {toolbar && (
        <div className="mt-5 flex flex-wrap items-center gap-3 px-4 sm:px-6">
          {toolbar}
        </div>
      )}

      <div className="mt-4">{children}</div>
      {footer}
    </section>
  );
}

export function SyncButton({ syncing, onClick, label = "Sync now" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={syncing}
      className="flex items-center gap-2 rounded-full bg-gray-900 px-4 py-2 text-sm font-medium text-white shadow-md shadow-gray-900/10 transition hover:bg-gray-700 disabled:opacity-60"
    >
      <RefreshCw size={15} className={syncing ? "animate-spin" : ""} />
      {syncing ? "Syncing…" : label}
    </button>
  );
}

export function SearchBox({ value, onChange, placeholder }) {
  return (
    <label className="relative w-full sm:w-72">
      <span className="sr-only">{placeholder}</span>
      <Search
        size={16}
        className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-full border border-gray-200 bg-white py-2 pl-10 pr-4 text-sm outline-none transition placeholder:text-gray-400 focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20"
      />
    </label>
  );
}

export function Tabs({ options, value, onChange, label }) {
  return (
    <div
      className="flex gap-1 overflow-x-auto rounded-full bg-gray-100 p-1"
      role="tablist"
      aria-label={label}
    >
      {options.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
              active
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-500 hover:text-gray-900"
            }`}
          >
            {o.label}
            {o.count != null && (
              <span className="ml-1.5 text-xs text-gray-400">{o.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// ── Contact buttons: the shared component (call, email, WhatsApp) ──
export { default as ContactActions } from "../shared/ContactActions.jsx";

// ── Table ────────────────────────────────────────────────────────────────
function LeadIdentity({ theme, name, subtitle, badge }) {
  const t = THEMES[theme];
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-linear-to-br text-xs font-semibold text-white ${avatarTone(name)}`}
      >
        {initials(name)}
      </span>
      <div className="min-w-0">
        <p className="flex items-center gap-1.5">
          <span
            className="max-w-[170px] truncate font-semibold leading-tight text-gray-900"
            title={name}
          >
            {name}
          </span>
          {badge}
        </p>
        <p className="mt-0.5 flex items-center gap-1.5">
          <span
            className={`rounded-full px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide ring-1 ${t.tagCls}`}
          >
            {t.tag}
          </span>
          {subtitle && (
            <span
              className="max-w-[160px] truncate text-xs text-gray-500"
              title={subtitle}
            >
              {subtitle}
            </span>
          )}
        </p>
      </div>
    </div>
  );
}

// Blank CRM details for a lead that has none yet (so the cells can still be edited)
export function emptyCrm(leadKey) {
  return {
    lead_key: String(leadKey),
    vendor: null,
    vendor_source: null,
    suggested_vendor: null,
    update_status: null, // Pending
    quoted_date: null,
    quoted_amount: null,
    conversion_amount: null,
    notes: null,
    updated_at: null,
  };
}

/**
 * columns: [{ id, header, align?: "right", render: (row) => node }]
 * identity(row) -> { name, subtitle, badge? }   contact(row) -> { phone, email }
 * source: "spin" | "whatsapp" | "wedding" | "wedding_planner"
 * crm(row) -> crm object | null                 context(row) -> { location, pincode, sheet_vendor }
 * crmKey(row) -> the lead's key, used when crm(row) is missing (backend not sending "crm" yet)
 * onCrmSaved(leadKey, crm)                      update the row in the page's data
 * panel(row) -> { sourceLabel, title, subtitle, sections: [{ title, rows: [[label, value]] }], extra? }
 * Each row's also_in (from the API) shows as "Also in …" badges under the name and in the panel.
 * Clicking a row opens the side panel. The CRM cells are edited right in the table.
 */
export function LeadTable({
  theme,
  source,
  rows,
  rowKey,
  loading,
  dimmed,
  identity,
  contact,
  columns,
  crm,
  crmKey,
  context,
  onCrmSaved,
  trailing = [],
  panel,
  empty,
  openKey,
  onOpened,
}) {
  const [openRow, setOpenRow] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const { isAdmin, isVendor, seesAll, canEdit } = useAuth();
  const [hotOverrides, setHotOverrides] = useState({});
  const [hotPending, setHotPending] = useState({});

  useEffect(() => {
    const target = searchParams.get("notification_lead_key");
    if (target == null) return;
    const row = rows.find((r) => String(crm(r)?.lead_key ?? (crmKey ? crmKey(r) : null) ?? r.lead_key ?? "") === target);
    if (row) {
      setOpenRow(rowKey(row));
      const next = new URLSearchParams(searchParams);
      next.delete("notification_lead_key");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, rows, rowKey, crm, crmKey]);

  // Open a lead chosen elsewhere (e.g. a search suggestion) once it's in the rows
  useEffect(() => {
    if (openKey == null) return;
    const row = rows.find((r) => String(rowKey(r)) === String(openKey));
    if (row) {
      setOpenRow(rowKey(row));
      onOpened?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openKey, rows]);
  const [saved, setSaved] = useState({}); // lead_key -> crm saved in this view (shown even before the list reloads)

  // A row's CRM details: just saved > from the backend > blank (still editable)
  const crmOf = (row) => {
    const fromApi = crm(row);
    const key = fromApi?.lead_key ?? (crmKey ? crmKey(row) : null);
    if (key == null) return null;
    return saved[String(key)] ?? fromApi ?? emptyCrm(key);
  };
  const hotKey = (row) => String(crmOf(row)?.lead_key ?? crmKey?.(row) ?? row.lead_key ?? row.id);
  // Several vendors (docs section 19): the star is per vendor, set in the panel's cards; the row
  // shows the overall one (hot on any copy) from the crm object, which the cards keep fresh
  const severalVendors = (row) => Boolean(seesAll) && isMultiVendor(crmOf(row));
  const isHot = (row) =>
    hotOverrides[hotKey(row)] ?? Boolean(severalVendors(row) ? crmOf(row)?.is_hot : (row.is_hot ?? crmOf(row)?.is_hot));
  // Hot column: admins, viewers and vendors; only those who can edit may toggle it
  const showHot = seesAll || isVendor;
  const canToggleHot = (isAdmin || isVendor) && canEdit;
  const toggleHot = (row) => {
    const key = hotKey(row);
    if (!canToggleHot || severalVendors(row) || hotPending[key]) return;
    setHotPending((current) => ({ ...current, [key]: true }));
    toggleHotOptimistically(isHot(row), (next) => setSourceLeadHot(source, key, next), (next) => setHotOverrides((current) => ({ ...current, [key]: next })))
      .catch(() => {})
      .finally(() => setHotPending((current) => ({ ...current, [key]: false })));
  };
  const all = [...columns, ...trailing];
  // Update and "Other wedding services" swap places (Spin), so Update is near the start of the row
  const SWAP_WITH_UPDATE = "other_services";
  const swapCol = columns.find((c) => c.id === SWAP_WITH_UPDATE);
  const swapId = swapCol ? SWAP_WITH_UPDATE : null;
  const colSpan = 2 + all.length + 4 + (showHot ? 1 : 0);
  const th =
    "whitespace-nowrap px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-gray-500";

  // Save one or more CRM fields for a row, then update that row
  const saveFor = (row) => async (changes) => {
    const current = crmOf(row);
    const next = await saveLeadCrm(
      source,
      current.lead_key,
      changes,
      context?.(row) ?? {},
    );
    setSaved((s) => ({ ...s, [current.lead_key]: next }));
    onCrmSaved?.(current.lead_key, next);
    return next;
  };
  const onPanelSaved = (key, next) => {
    setSaved((s) => ({ ...s, [key]: next }));
    onCrmSaved?.(key, next);
  };

  // The side panel's data for the open row (kept fresh as the row changes)
  const openLead = (() => {
    if (openRow == null) return null;
    const row = rows.find((r) => rowKey(r) === openRow);
    if (!row) return null;
    const id = identity(row);
    const c = contact(row);
    const p = panel ? panel(row) : {};
    return {
      source,
      row,
      crm: crmOf(row),
      context: context?.(row) ?? {},
      title: p.title ?? id.name,
      subtitle: p.subtitle ?? id.subtitle,
      sourceLabel: p.sourceLabel ?? THEMES[theme].tag,
      phone: phoneDigits(c.phone),
      email: c.email || null,
      sections: p.sections ?? [],
      extra: p.extra,
      alsoIn: row.also_in,
      isHot: isHot(row),
      hotPending: Boolean(hotPending[hotKey(row)]),
      onToggleHot: canToggleHot && !severalVendors(row) ? () => toggleHot(row) : null,
      showHot,
    };
  })();

  // Phones: the same leads as cards (the wide table is for md and up). Same data, same actions:
  // tap a card to open the side panel; the controls inside a card don't open it.
  const stop = (event) => event.stopPropagation();
  const cards = (
    <ul
      aria-label="Leads"
      className={`divide-y divide-gray-100 border-t border-gray-100 transition-opacity md:hidden ${dimmed ? "opacity-50" : ""}`}
    >
      {loading &&
        Array.from({ length: 4 }).map((_, i) => (
          <li key={`s${i}`} className="px-4 py-4">
            <div className="flex items-center gap-3">
              <span className="h-9 w-9 animate-pulse rounded-full bg-gray-100" />
              <span className="h-3 w-36 animate-pulse rounded bg-gray-100" />
            </div>
            <span className="mt-3 block h-8 w-48 animate-pulse rounded-full bg-gray-100" />
          </li>
        ))}

      {!loading &&
        rows.map((row) => {
          const k = rowKey(row);
          const id = identity(row);
          const c = contact(row);
          const rowCrm = crmOf(row);
          const several = Boolean(seesAll) && isMultiVendor(rowCrm);
          // The page's own columns, as label / value pairs (the first four that have a value)
          const facts = all
            .map((col) => ({ id: col.id, header: col.header, value: col.render(row) }))
            .filter((f) => f.value != null && f.value !== "")
            .slice(0, 4);
          return (
            <li key={k}>
              <div
                onClick={() => setOpenRow(k)}
                className={`cursor-pointer px-4 py-3.5 transition-colors active:bg-brand-50/60 ${openRow === k ? "bg-brand-50/60" : ""}`}
              >
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <LeadIdentity theme={theme} {...id} />
                    <AlsoInBadges alsoIn={row.also_in} />
                  </div>
                  {showHot && (
                    <div onClick={stop}>
                      <HotLeadStar isHot={isHot(row)} pending={Boolean(hotPending[hotKey(row)])} onToggle={canToggleHot && !severalVendors(row) ? () => toggleHot(row) : null} note={severalVendors(row) && canToggleHot ? "Per vendor: set it in the lead panel" : undefined} />
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={(event) => {
                      stop(event);
                      setOpenRow(k);
                    }}
                    aria-label={`Open ${id.name || "lead"}`}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-gray-400 transition hover:bg-gray-100 hover:text-brand-700"
                  >
                    <PanelRightOpen size={18} />
                  </button>
                </div>

                {(c.phone || c.email) && (
                  <div className="mt-2.5" onClick={stop}>
                    <ContactActions phone={c.phone} email={c.email} name={id.name} />
                  </div>
                )}

                {facts.length > 0 && (
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                    {facts.map((f) => (
                      <div key={f.id} className="min-w-0">
                        <dt className="text-gray-500">{f.header}</dt>
                        <dd className="mt-0.5 truncate font-medium text-gray-800">{f.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}

                {rowCrm && (
                  <div className={`mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 rounded-2xl bg-gray-50/80 p-3 [&_select]:max-w-full ${CARD_AMOUNTS}`} onClick={stop}>
                    <div className="col-span-2 min-w-0">
                      <p className="mb-1 text-[11px] font-medium text-gray-500">Update</p>
                      <UpdateCell crm={rowCrm} save={saveFor(row)} readOnly={several} />
                    </div>
                    {seesAll && (
                      <div className="col-span-2 min-w-0">
                        <p className="mb-1 text-[11px] font-medium text-gray-500">Assigned to</p>
                        <VendorCell crm={rowCrm} save={saveFor(row)} />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-gray-500">Quoted</p>
                      <AmountCell crm={rowCrm} save={saveFor(row)} field="quoted_amount" label="Quoted amount" readOnly={several} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-gray-500">Converted</p>
                      <AmountCell crm={rowCrm} save={saveFor(row)} field="conversion_amount" label="Conversion amount" readOnly={several} />
                    </div>
                  </div>
                )}
              </div>
            </li>
          );
        })}

      {!loading && rows.length === 0 && (
        <li className="px-4 py-12 text-center text-sm text-gray-500">{empty}</li>
      )}
    </ul>
  );

  return (
    <div>
    {cards}
    <div className="hidden overflow-x-auto md:block">
      <table
        className={`w-full min-w-[1200px] text-sm transition-opacity ${dimmed ? "opacity-50" : ""}`}
      >
        <thead className="border-y border-gray-100 bg-gray-50/80">
          <tr>
            {showHot && <th className={th} aria-label="Hot lead" />}
            <th className={`${th} sticky left-0 z-10 bg-gray-50`}>Lead</th>
            <th className={th}>Contact</th>
            {columns.map((c) => (
              <th
                key={c.id}
                className={`${th} ${c.align === "right" ? "text-right" : ""}`}
              >
                {c.id === swapId ? "Update" : c.header}
              </th>
            ))}
            <CrmHeaderCells className={th} swapHeader={swapCol?.header} />
            {trailing.map((c) => (
              <th
                key={c.id}
                className={`${th} ${c.align === "right" ? "text-right" : ""}`}
              >
                {c.header}
              </th>
            ))}
            <th className="w-10 px-3 py-3" aria-label="Open" />
          </tr>
        </thead>
        <tbody>
          {loading &&
            Array.from({ length: 6 }).map((_, i) => (
              <tr key={`s${i}`} className="border-b border-gray-50">
                <td colSpan={colSpan} className="px-6 py-3.5">
                  <div className="flex items-center gap-3">
                    <span className="h-9 w-9 animate-pulse rounded-full bg-gray-100" />
                    <span className="h-3 w-40 animate-pulse rounded bg-gray-100" />
                    <span className="ml-8 h-3 w-1/3 animate-pulse rounded bg-gray-100" />
                  </div>
                </td>
              </tr>
            ))}

          {!loading &&
            rows.map((row) => {
              const k = rowKey(row);
              const id = identity(row);
              const c = contact(row);
              const isOpen = openRow === k;
              return (
                <tr
                  key={k}
                  onClick={() => setOpenRow(k)}
                  className={`group cursor-pointer border-b border-gray-50 transition-colors hover:bg-brand-50/40 ${isOpen ? "bg-brand-50/60" : ""}`}
                >
                  {showHot && <td className="px-2 py-2" onClick={(event) => event.stopPropagation()}><HotLeadStar isHot={isHot(row)} pending={Boolean(hotPending[hotKey(row)])} onToggle={canToggleHot && !severalVendors(row) ? () => toggleHot(row) : null} note={severalVendors(row) && canToggleHot ? "Per vendor: set it in the lead panel" : undefined} /></td>}
                  <td
                    className={`sticky left-0 z-10 px-4 py-3 transition-colors group-hover:bg-brand-50 ${isOpen ? "bg-brand-50" : "bg-white"}`}
                  >
                    <LeadIdentity theme={theme} {...id} />
                    <AlsoInBadges alsoIn={row.also_in} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <ContactActions
                      phone={c.phone}
                      email={c.email}
                      name={id.name}
                    />
                  </td>
                  {columns.map((col) =>
                    col.id === swapId ? (
                      // Update sits here (in place of Other wedding services), so it's seen without scrolling
                      <td key={col.id} className="whitespace-nowrap px-4 py-3" onClick={(event) => event.stopPropagation()}>
                        {crmOf(row) ? (
                          <UpdateCell crm={crmOf(row)} save={saveFor(row)} readOnly={Boolean(seesAll) && isMultiVendor(crmOf(row))} />
                        ) : (
                          <span className="text-gray-300">—</span>
                        )}
                      </td>
                    ) : (
                      <td
                        key={col.id}
                        className={`whitespace-nowrap px-4 py-3 ${col.align === "right" ? "text-right" : ""}`}
                      >
                        {col.render(row) ?? (
                          <span className="text-gray-300">—</span>
                        )}
                      </td>
                    ),
                  )}
                  <InlineCrmCells
                    crm={crmOf(row)}
                    save={saveFor(row)}
                    className="px-4 py-3"
                    {...(swapCol ? { swapCell: swapCol.render(row) } : {})}
                  />
                  {trailing.map((col) => (
                    <td
                      key={col.id}
                      className={`whitespace-nowrap px-4 py-3 ${col.align === "right" ? "text-right" : ""}`}
                    >
                      {col.render(row) ?? (
                        <span className="text-gray-300">—</span>
                      )}
                    </td>
                  ))}
                  <td className="px-3 py-3 text-right">
                    <span
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-gray-300 transition group-hover:bg-white group-hover:text-brand-700 group-hover:shadow-sm"
                      title="Open lead"
                    >
                      <PanelRightOpen size={16} />
                    </span>
                  </td>
                </tr>
              );
            })}

          {!loading && rows.length === 0 && (
            <tr>
              <td
                colSpan={colSpan}
                className="px-6 py-14 text-center text-sm text-gray-500"
              >
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>

      {/* Outside the table wrapper, so it also opens on phones (where the table is hidden) */}
      <LeadPanel
        lead={openLead}
        onClose={() => setOpenRow(null)}
        onSaved={onPanelSaved}
      />
    </div>
  );
}

// Label/value grid used inside expanded rows
export function DetailGrid({ items }) {
  const shown = items.filter(
    (i) =>
      i.value != null &&
      i.value !== "" &&
      !(Array.isArray(i.value) && !i.value.length),
  );
  if (!shown.length)
    return <p className="text-sm text-gray-500">No more details.</p>;
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
      {shown.map((i) => (
        <div
          key={i.label}
          className={i.wide ? "sm:col-span-2 lg:col-span-4" : ""}
        >
          <dt className="text-[11px] font-medium uppercase tracking-wide text-gray-400">
            {i.label}
          </dt>
          <dd className="mt-0.5 break-words text-sm text-gray-800">
            {i.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

// ── Pagination ───────────────────────────────────────────────────────────
function pageList(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = [...new Set([1, total, current - 1, current, current + 1])]
    .filter((p) => p >= 1 && p <= total)
    .sort((a, b) => a - b);
  const out = [];
  pages.forEach((p, i) => {
    if (i > 0 && p - pages[i - 1] > 1) out.push(`gap-${p}`);
    out.push(p);
  });
  return out;
}

// The lists' page sizes (the API accepts only these; default 10)
export { PAGE_SIZES };

// onPageSize (optional): show "Rows per page" (10 / 25 / 50 / 100)
// onPrefetch (optional): onPrefetch(n) when the button for page n is hovered or focused, so the
// list can load that page in the background and show it at once when clicked
export function Pagination({ page, pageSize, total, onPage: setPage, onPageSize, disabled, onPrefetch }) {
  const navRef = useRef(null);
  // Phones: after changing page, go back up to the start of the list (not stay at the bottom)
  const onPage = (n) => {
    setPage(n);
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      navRef.current?.closest("section")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };
  if (!total || total <= (onPageSize ? PAGE_SIZES[0] : pageSize)) return null;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const nav =
    "flex h-11 w-11 items-center justify-center rounded-full bg-gray-100 text-gray-700 transition hover:bg-gray-100 hover:text-gray-900 disabled:pointer-events-none disabled:opacity-40 sm:h-8 sm:w-8 sm:bg-transparent sm:text-current";
  const prefetch = (n) => onPrefetch && n !== page && n >= 1 && n <= pages ? { onMouseEnter: () => onPrefetch(n), onFocus: () => onPrefetch(n) } : {};
  return (
    <nav
      ref={navRef}
      aria-label="Pages"
      className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-4 py-3 text-sm text-gray-500 sm:px-6"
    >
      <span className="flex items-center gap-3 tabular-nums">
        {fmt(from)}–{fmt(to)} of {fmt(total)}
        {onPageSize && (
          <label className="flex items-center gap-1.5 text-xs text-gray-500">
            Rows per page
            <select
              value={pageSize}
              disabled={disabled}
              onChange={(e) => onPageSize(Number(e.target.value))}
              className="rounded-full border border-gray-200 bg-white px-2 py-1 text-xs text-gray-800 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20"
            >
              {PAGE_SIZES.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        )}
      </span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPage(page - 1)}
          {...prefetch(page - 1)}
          disabled={page <= 1 || disabled}
          aria-label="Previous page"
          className={nav}
        >
          <ChevronLeft size={18} />
        </button>
        {/* Phones: "Page 2 of 9" between big arrows instead of the number list */}
        <span className="px-2 tabular-nums text-gray-700 sm:hidden">
          Page {page} of {pages}
        </span>
        {pageList(page, pages).map((p) =>
          typeof p === "string" ? (
            <span key={p} className="hidden px-1 text-gray-400 sm:inline" aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onPage(p)}
              {...prefetch(p)}
              disabled={disabled}
              aria-current={p === page ? "page" : undefined}
              className={`hidden h-8 min-w-8 rounded-full px-2 tabular-nums transition sm:inline-block ${p === page ? "bg-gray-900 font-medium text-white" : "hover:bg-gray-100 hover:text-gray-900"}`}
            >
              {p}
            </button>
          ),
        )}
        <button
          type="button"
          onClick={() => onPage(page + 1)}
          {...prefetch(page + 1)}
          disabled={page >= pages || disabled}
          aria-label="Next page"
          className={nav}
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </nav>
  );
}
