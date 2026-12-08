import { useEffect, useMemo, useState } from "react";
import { useLoaded } from "../components/leads/usePagedList.js";
import { useSearchParams } from "react-router";
import { AlertTriangle, Camera, ClipboardList, Globe, Handshake, RefreshCw, Star, Target, Upload, UserCheck, UserPlus, X, Zap } from "lucide-react";
import DashboardLayout from "../components/layout/DashboardLayout.jsx";
import PeriodFilter from "../components/dashboard/PeriodFilter.jsx";
import { Kpi } from "../components/dashboard/DashboardParts.jsx";
import MultiSelect from "../components/leads/MultiSelect.jsx";
import ExportMenu from "../components/shared/ExportMenu.jsx";
import { Pagination } from "../components/leads/LeadKit.jsx";
import { SkeletonRows } from "../components/shared/Skeleton.jsx";
import { exportAlreadyWithKoc, getAlreadyWithKocStats, listAlreadyWithKoc } from "../api/alreadyWithKoc.js";
import { listKocVendors } from "../api/vendorToKoc.js";
import { apiErrorText } from "../api/errors.js";
import { displayPhone } from "../components/shared/contact.js";
import { formatDateTime } from "../components/shared/dates.js";
import { kpiGridCols } from "../components/shared/kpiGrid.js";
import { todayIst } from "./dashboardPeriod.js";
import {
  FLOWS,
  KPI_GRADIENTS,
  MATCHED_SOURCES,
  apiFilters,
  checkedFromText,
  filtersFromSearch,
  filtersToSearch,
  kpiCardsOf,
  KPI_NOTE,
  kwikSyncText,
  matchedSourceLabel,
  matchedVendorText,
  tileActive,
  tileFilter,
} from "./alreadyWithKocUtils.js";

// Already known (/already-with-koc, docs/API_REFERENCE.md section 21), a sidebar page: the new
// Vendor → KOC and Dhruva → KOC leads that were not saved because KOC already had the phone. Admins
// and view-only logins (vendor and Dhruva logins never get here: permissions.js). Read-only.
// Filters live in the URL; times are India time; the period defaults to Today.

const selectCls =
  "min-h-10 rounded-full border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20";
const pct = (n) => `${Number(n ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 1 })}%`;
const num = (n) => Number(n ?? 0).toLocaleString("en-IN");

// Each KPI card's icon, by card key (the source cards use their top bar tab's icon)
const KPI_ICONS = {
  uploaded: Upload,
  new_saved: UserPlus,
  already_known: UserCheck,
  kwik: Zap,
  spin: Target,
  whatsapp: Globe,
  wedding: Camera,
  wedding_planner: ClipboardList,
  dhruva: Star,
  vendor_to_koc: Handshake,
};

const asList = (v) => (Array.isArray(v) ? v : []);

function ErrorLine({ text, className = "" }) {
  return <p role="alert" className={`rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200 ${className}`}>{text}</p>;
}

export default function AlreadyWithKoc() {
  const [params, setParams] = useSearchParams();
  const today = todayIst();
  const f = useMemo(() => filtersFromSearch(params, today), [params, today]);
  const filters = useMemo(() => apiFilters(f), [f]);
  const key = filtersToSearch(f, today).toString();

  const [vendors, setVendors] = useState(() => asList(listKocVendors.peek()));
  const [exportError, setExportError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    listKocVendors().then((v) => setVendors(asList(v))).catch(() => {});
  }, []);

  // Two separate requests, each with its own loading state and error (as the API returned it):
  // the KPI cards (GET /stats) and the table (GET /uploads). One failing doesn't hide the other.
  const statsKey = JSON.stringify(filters); // the filters without paging
  const listQuery = { ...filters, page: f.page, page_size: f.page_size };
  const statsAnswer = useLoaded({
    key: statsKey,
    load: () => getAlreadyWithKocStats(filters),
    peek: () => getAlreadyWithKocStats.peek(filters),
    reloadKey: reload,
  });
  const listAnswer = useLoaded({
    key,
    load: () => listAlreadyWithKoc(listQuery),
    peek: () => listAlreadyWithKoc.peek(listQuery),
    reloadKey: reload,
  });
  const stats = statsAnswer.data;
  const list = listAnswer.data;
  const loading = statsAnswer.loading || listAnswer.loading;

  // Change filters (back to page 1 unless the page itself changes)
  function update(changes) {
    const next = { ...f, page: 1, ...changes };
    setParams(filtersToSearch(next, today), { replace: true });
  }

  async function doExport(format) {
    setExporting(true);
    setExportError("");
    try {
      await exportAlreadyWithKoc(format, filters);
    } catch (err) {
      setExportError(apiErrorText(err));
    } finally {
      setExporting(false);
    }
  }

  const kwik = kwikSyncText(stats?.kwik_sync);
  const cards = kpiCardsOf(stats);
  const tiles = asList(stats?.by_vendor);
  const items = asList(list?.items);
  const vendorOptions = vendors.map((v) => ({ value: String(v.id), label: v.name }));
  // Anything other than the defaults (Today, no other filter): Clear goes back to them
  const anyFilter = key !== "";

  return (
    <DashboardLayout title="Already known" description="New Vendor → KOC and Dhruva → KOC leads that were not added because KOC already had the phone.">
      <div className="space-y-5">
        {kwik && (
          <div
            role={kwik.stale ? "alert" : "status"}
            className={`flex flex-wrap items-center gap-2 rounded-xl px-4 py-2.5 text-sm ring-1 ${kwik.stale ? "bg-amber-50 text-amber-900 ring-amber-200" : "bg-white text-gray-600 ring-gray-100"}`}
          >
            {kwik.stale && <AlertTriangle size={16} className="shrink-0" />}
            <span>{kwik.text}</span>
            {kwik.warning && <span className="font-medium">{kwik.warning}</span>}
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <PeriodFilter
            alignStart
            period={{ all: !f.date_from && !f.date_to, from: f.date_from || f.date_to, to: f.date_to || f.date_from }}
            today={today}
            onChange={(p) => update(p.all ? { date_from: "", date_to: "" } : { date_from: p.from, date_to: p.to })}
          />
          <select aria-label="Flow" value={f.flow} onChange={(e) => update({ flow: e.target.value })} className={selectCls}>
            <option value="">All flows</option>
            {FLOWS.map((x) => (
              <option key={x.value} value={x.value}>{x.label}</option>
            ))}
          </select>
          <MultiSelect label="Vendor" options={vendorOptions} value={f.vendor_id} onChange={(v) => update({ vendor_id: v })} anyLabel="All vendors" />
          <MultiSelect label="Matched source" options={MATCHED_SOURCES} value={f.matched_source} onChange={(v) => update({ matched_source: v })} anyLabel="Any source" />
          {anyFilter && (
            <button type="button" onClick={() => setParams(new URLSearchParams(), { replace: true })} className="inline-flex min-h-10 items-center gap-1 rounded-full px-3 text-sm text-gray-600 hover:bg-gray-100">
              <X size={14} /> Clear
            </button>
          )}
          <div className="ml-auto flex items-center gap-2">
            <button type="button" onClick={() => setReload((n) => n + 1)} disabled={loading} aria-label="Refresh" className="flex h-10 w-10 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 disabled:opacity-60">
              <RefreshCw size={16} />
            </button>
            <ExportMenu onExport={doExport} busy={exporting} />
          </div>
        </div>

        {exportError && <ErrorLine text={exportError} />}

        {/* KPIs: always shown (zeros as 0); "—" until the stats answer, or when it failed */}
        <div aria-label="Key numbers" aria-busy={statsAnswer.loading}>
          {statsAnswer.error && <ErrorLine text={`Key numbers: ${apiErrorText(statsAnswer.error)}`} className="mb-3" />}
          <div className={`grid gap-3 ${kpiGridCols(cards.length)}`}>
            {cards.map((c) => (
              <Kpi
                key={c.key}
                icon={KPI_ICONS[c.key]}
                label={c.label}
                value={stats ? c.value : "—"}
                hint={stats ? c.hint : ""}
                gradient={KPI_GRADIENTS[c.key]}
                loading={statsAnswer.loading && !stats}
              />
            ))}
          </div>
          {stats && (
            <p className="mt-2 text-xs text-gray-500">
              {stats.checked_from ? `${checkedFromText(stats.checked_from)}. ` : ""}{KPI_NOTE}
            </p>
          )}
        </div>

        {/* Per vendor, Dhruva included */}
        {tiles.length > 0 && (
          <section aria-label="By vendor">
            <h2 className="mb-2 text-sm font-semibold text-gray-900">By vendor</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {tiles.map((t) => {
                const active = tileActive(t, f);
                return (
                  <button
                    key={`${t.flow}-${t.vendor_id ?? "dhruva"}`}
                    type="button"
                    aria-pressed={active}
                    onClick={() => update(active ? { flow: "", vendor_id: [] } : tileFilter(t))}
                    className={`rounded-2xl bg-white p-4 text-left shadow-sm ring-1 transition hover:ring-brand-300 ${active ? "ring-2 ring-brand-600" : "ring-gray-100"}`}
                  >
                    <p className="font-semibold text-gray-900">{t.vendor_name}</p>
                    <p className="mt-1 text-sm text-gray-600">
                      {num(t.uploaded_rows)} uploaded · {num(t.new_saved)} new · <b>{num(t.already_known)} already known</b> ({pct(t.already_known_pct)})
                    </p>
                    {Array.isArray(t.by_source) && t.by_source.some((b) => b?.count) && (
                      <p className="mt-1 text-xs text-gray-500">
                        {t.by_source.filter((b) => b?.count).map((b) => `${matchedSourceLabel(b.source)} ${num(b.count)}`).join(" · ")}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* The refused leads */}
        <section className="min-w-0 rounded-2xl bg-white shadow-md shadow-gray-200/70 ring-1 ring-gray-100">
          <div className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-6">
            <h2 className="text-sm font-semibold text-gray-900">Leads not added</h2>
            {list && <span className="text-xs text-gray-500">{num(list.total)} in all</span>}
          </div>
          {listAnswer.error && <ErrorLine text={`Leads: ${apiErrorText(listAnswer.error)}`} className="mx-4 mt-3 sm:mx-6" />}
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="border-y border-gray-100 bg-gray-50/60 text-xs text-gray-500">
                <tr>
                  {["Vendor", "Uploaded at", "Name", "Phone", "Matched source", "Campaign", "KOC first seen"].map((h) => (
                    <th key={h} className="whitespace-nowrap px-4 py-3 font-medium sm:px-6">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list === null && listAnswer.loading && <SkeletonRows rows={5} cols={7} label="Loading leads" />}
                {items.map((r) => (
                  <tr key={r.id} className="border-b border-gray-100 last:border-0 align-top">
                    <td className="px-4 py-2.5 sm:px-6">
                      <span className="font-medium text-gray-900">{r.vendor_name ?? "—"}</span>
                      <span className="block text-[11px] text-gray-500">{r.flow === "dhruva" ? "Dhruva → KOC" : "Vendor → KOC"} · {r.entry === "manual" ? "Single add" : "Bulk upload"}{r.uploaded_by_name ? ` · ${r.uploaded_by_name}` : ""}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-gray-700 sm:px-6">{formatDateTime(r.uploaded_at, "—")}</td>
                    <td className="px-4 py-2.5 text-gray-900 sm:px-6">{r.name || "—"}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-gray-700 sm:px-6">{displayPhone(r.phone) || "—"}</td>
                    <td className="px-4 py-2.5 sm:px-6">
                      <span className="whitespace-nowrap rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-700">{matchedSourceLabel(r.matched_source)}</span>
                      {matchedVendorText(r) && <span className="mt-1 block text-[11px] text-gray-500">Vendor: {matchedVendorText(r)}</span>}
                    </td>
                    <td className="px-4 py-2.5 text-gray-700 sm:px-6">{r.campaign || "—"}</td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-gray-700 sm:px-6">{formatDateTime(r.koc_first_seen_at, "—")}</td>
                  </tr>
                ))}
                {/* From the uploads answer only (the stats don't decide it) */}
                {!listAnswer.loading && !listAnswer.error && items.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-6 py-10 text-center text-gray-500">No leads were refused for these filters.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="px-4 pb-4 sm:px-6">
            <Pagination
              page={f.page}
              pageSize={f.page_size}
              total={list?.total ?? 0}
              onPage={(page) => update({ page })}
              onPageSize={(page_size) => update({ page_size, page: 1 })}
              disabled={listAnswer.loading}
            />
          </div>
        </section>
      </div>
    </DashboardLayout>
  );
}
