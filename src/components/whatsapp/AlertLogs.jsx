import { useCallback, useEffect, useState } from "react";
import { History, Store } from "lucide-react";
import { apiErrorText } from "../../api/errors.js";
import { listChangeLog, listStoreVisitAlerts } from "../../api/whatsappAlerts.js";
import { formatDateTime } from "../shared/dates.js";
import { emptyBox, LogFilter, LogPager, LogSection } from "./LogParts.jsx";
import { actionLabel, changeLines, LOG_KIND_FILTERS, logKindLabel, vendorNameOf, vendorOptions, VISIT_FLOWS, VISIT_STATES } from "./whatsappUtils.js";

// The change log (who changed which recipient, template or vendor pause, before → after) and the store visits ledger
// (docs section 20), newest first, times in India time.

const PAGE_SIZE = 25;

// fetchPage({ page, pageSize, ...filters }) -> { items, total, pages }
function usePagedLog(fetchPage, initialFilters) {
  const [filters, setFilters] = useState(initialFilters);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const load = useCallback(() => {
    setLoading(true);
    fetchPage({ page, pageSize: PAGE_SIZE, ...filters })
      .then((res) => { setData(res); setError(""); })
      .catch((err) => setError(apiErrorText(err)))
      .finally(() => setLoading(false));
  }, [fetchPage, page, filters]);
  useEffect(() => load(), [load]);
  const set = (key) => (value) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };
  return { filters, set, page, setPage, data, error, loading, load, items: data?.items ?? [] };
}

export function ChangeLog({ vendors = [] }) {
  const log = usePagedLog(listChangeLog, { kind: "", vendorId: "" });
  return (
    <LogSection
      icon={History}
      title="Change log"
      subtitle="Who changed the recipients, templates and vendor pauses, newest first (India time)."
      onRefresh={log.load}
      loading={log.loading}
      filters={
        <>
          <LogFilter label="Vendor" value={log.filters.vendorId} onChange={log.set("vendorId")} options={vendorOptions(vendors)} />
          <LogFilter label="What" value={log.filters.kind} onChange={log.set("kind")} options={LOG_KIND_FILTERS} />
        </>
      }
    >
      {log.error && <p className="mb-3 text-sm text-red-600" role="alert">{log.error}</p>}
      {log.data === null && !log.error && <p className="text-sm text-gray-500">Loading…</p>}
      {log.data && log.items.length === 0 && <p className={emptyBox}>No changes yet.</p>}
      {log.items.length > 0 && (
        <ul className="divide-y divide-gray-100 rounded-xl ring-1 ring-gray-100">
          {log.items.map((e) => {
            const vendor = vendorNameOf(vendors, e.vendor_id ?? e.after?.vendor_id ?? e.before?.vendor_id);
            return (
              <li key={e.id} className="flex flex-col gap-1 px-4 py-3 text-sm sm:flex-row sm:items-start sm:gap-4">
                <span className="shrink-0 text-xs text-gray-500 sm:w-40">{formatDateTime(e.created_at)}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-gray-900">
                    <span className="font-medium">{e.actor_name || "System"}</span>
                    {" · "}
                    {actionLabel(e.action)}
                    <span className="text-gray-500"> · {logKindLabel(e.kind)}{vendor ? `: ${vendor}` : ""}</span>
                  </p>
                  {changeLines(e, (id) => vendorNameOf(vendors, id)).filter(Boolean).map((line) => (
                    <p key={line} className="text-xs text-gray-600">{line}</p>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <LogPager data={log.data} page={log.page} setPage={log.setPage} pageSize={PAGE_SIZE} />
    </LogSection>
  );
}

const stateOptions = Object.entries(VISIT_STATES).map(([value, label]) => ({ value, label }));
const flowOptions = Object.entries(VISIT_FLOWS).map(([value, label]) => ({ value, label }));

export function StoreVisitLog({ vendors = [] }) {
  const log = usePagedLog(listStoreVisitAlerts, { flow: "", vendorId: "", state: "" });
  return (
    <LogSection
      icon={Store}
      title="Store visits"
      subtitle="Shared leads that visited a store, and whether an alert went out, newest first."
      onRefresh={log.load}
      loading={log.loading}
      filters={
        <>
          <LogFilter label="From" value={log.filters.flow} onChange={log.set("flow")} options={flowOptions} />
          <LogFilter label="Vendor" value={log.filters.vendorId} onChange={log.set("vendorId")} options={vendorOptions(vendors)} />
          <LogFilter label="State" value={log.filters.state} onChange={log.set("state")} options={stateOptions} />
        </>
      }
    >
      {log.error && <p className="mb-3 text-sm text-red-600" role="alert">{log.error}</p>}
      {log.data === null && !log.error && <p className="text-sm text-gray-500">Loading…</p>}
      {log.data && log.items.length === 0 && <p className={emptyBox}>No store visits yet.</p>}
      {log.items.length > 0 && (
        <div className="overflow-x-auto rounded-xl ring-1 ring-gray-100">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="bg-gray-50 text-xs text-gray-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">Visited</th>
                <th className="px-4 py-2.5 font-medium">Store</th>
                <th className="px-4 py-2.5 font-medium">Phone</th>
                <th className="px-4 py-2.5 font-medium">Shared by</th>
                <th className="px-4 py-2.5 font-medium">Alert</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {log.items.map((v) => (
                <tr key={v.id}>
                  <td className="whitespace-nowrap px-4 py-2.5 text-gray-600">{formatDateTime(v.visited_at)}</td>
                  <td className="px-4 py-2.5 text-gray-900">{v.branch || "—"}</td>
                  <td className="px-4 py-2.5 tabular-nums text-gray-700">{v.phone || "—"}</td>
                  <td className="px-4 py-2.5">
                    <p className="text-gray-900">{v.flow === "dhruva" ? "Dhruva" : (vendorNameOf(vendors, v.vendor_id) ?? "—")}</p>
                    <p className="text-[11px] text-gray-400">{VISIT_FLOWS[v.flow] ?? v.flow}</p>
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${v.state === "alerted" ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-gray-50 text-gray-600 ring-gray-200"}`}>
                      {VISIT_STATES[v.state] ?? v.state}
                    </span>
                    {v.message_count > 0 && <span className="ml-2 text-xs text-gray-500">{v.message_count} {v.message_count === 1 ? "message" : "messages"}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <LogPager data={log.data} page={log.page} setPage={log.setPage} pageSize={PAGE_SIZE} />
    </LogSection>
  );
}
