import { useCallback, useEffect, useState } from "react";
import { RotateCcw, ScrollText } from "lucide-react";
import { apiErrorText } from "../../api/errors.js";
import { listMessages, retryMessage } from "../../api/whatsappAlerts.js";
import { formatDateTime } from "../shared/dates.js";
import { emptyBox, LogFilter, LogPager, LogSection } from "./LogParts.jsx";
import { KIND_FILTERS, kindLabel, messageSummary, RECIPIENT_TYPES, vendorNameOf, vendorOptions } from "./whatsappUtils.js";

// Message log (WhatsApp settings, docs sections 20 and 29): every alert queued and what happened to it,
// newest first; filters: recipient type, vendor, kind. Delivered / Read come from KwikEngage's
// delivery webhook; without it, sent messages stay "Accepted". Retry: admins only (canEdit).

const PAGE_SIZE = 25;
const REFRESH_MS = 30000;

const STATUS = {
  pending: { label: "Queued", className: "bg-amber-50 text-amber-700 ring-amber-200", hint: "Queued; goes out within seconds" },
  sending: { label: "Sending", className: "bg-amber-50 text-amber-700 ring-amber-200", hint: "Being sent now" },
  accepted: { label: "Accepted", className: "bg-sky-50 text-sky-700 ring-sky-200", hint: "KwikEngage took it; no delivery report yet" },
  sent: { label: "Sent", className: "bg-sky-50 text-sky-700 ring-sky-200", hint: "KwikEngage accepted it; not a delivery report" },
  delivered: { label: "Delivered", className: "bg-emerald-50 text-emerald-700 ring-emerald-200", hint: "Reached the phone" },
  read: { label: "Read", className: "bg-emerald-100 text-emerald-800 ring-emerald-300", hint: "Opened on the phone" },
  failed: { label: "Failed", className: "bg-red-50 text-red-700 ring-red-200", hint: "Not delivered" },
};

const statusOf = (m) => m.display_status ?? m.status;

function detail(m) {
  const status = statusOf(m);
  if (status === "failed") return m.delivery_error || m.last_error || "";
  if (status === "read" && m.read_at) return `Read ${formatDateTime(m.read_at)}`;
  if (status === "delivered" && m.delivered_at) return `Delivered ${formatDateTime(m.delivered_at)}`;
  if (status === "pending" && m.attempts > 0) return `Retrying (attempt ${m.attempts + 1})`;
  return "";
}

export default function MessageLog({ vendors = [], canEdit = false }) {
  const [filters, setFilters] = useState({ recipientType: "", vendorId: "", kind: "" });
  const [data, setData] = useState(null); // { items, total, pages }
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [retrying, setRetrying] = useState({});

  const load = useCallback(() => {
    setLoading(true);
    listMessages({ page, pageSize: PAGE_SIZE, ...filters })
      .then((res) => { setData(res); setError(""); })
      .catch((err) => setError(apiErrorText(err)))
      .finally(() => setLoading(false));
  }, [page, filters]);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS); // statuses change after sending
    return () => clearInterval(timer);
  }, [load]);

  const set = (key) => (value) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };

  async function retry(m) {
    setRetrying((r) => ({ ...r, [m.id]: true }));
    try {
      await retryMessage(m.id);
      load();
    } catch (err) {
      setError(apiErrorText(err));
    } finally {
      setRetrying((r) => ({ ...r, [m.id]: false }));
    }
  }

  const items = data?.items ?? [];

  return (
    <LogSection
      icon={ScrollText}
      title="Message log"
      subtitle="Every alert, newest first. Updates every 30 seconds."
      onRefresh={load}
      loading={loading}
      filters={
        <>
          <LogFilter label="Recipient" value={filters.recipientType} onChange={set("recipientType")} options={RECIPIENT_TYPES} />
          <LogFilter label="Vendor" value={filters.vendorId} onChange={set("vendorId")} options={vendorOptions(vendors)} />
          <LogFilter label="Kind" value={filters.kind} onChange={set("kind")} options={KIND_FILTERS} />
        </>
      }
    >
      {error && <p className="mb-3 text-sm text-red-600" role="alert">{error}</p>}
      {data === null && !error && <p className="text-sm text-gray-500">Loading…</p>}
      {data && items.length === 0 && <p className={emptyBox}>No messages match.</p>}
      {items.length > 0 && (
        <div className="overflow-x-auto rounded-xl ring-1 ring-gray-100">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-gray-50 text-xs text-gray-500">
              <tr>
                <th className="px-4 py-2.5 font-medium">Time</th>
                <th className="px-4 py-2.5 font-medium">To</th>
                <th className="px-4 py-2.5 font-medium">Message</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Details</th>
                <th className="px-4 py-2.5" aria-label="Actions" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {items.map((m) => {
                const status = statusOf(m);
                const s = STATUS[status] ?? STATUS.accepted;
                const vendor = m.recipient_type === "vendor" ? vendorNameOf(vendors, m.vendor_id) : null;
                return (
                  <tr key={m.id}>
                    <td className="whitespace-nowrap px-4 py-2.5 text-gray-600">{formatDateTime(m.created_at)}</td>
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-gray-900">{m.recipient_name}</p>
                      <p className="text-xs tabular-nums text-gray-500">{m.to_phone}</p>
                      <p className="text-[11px] text-gray-400">{m.recipient_type === "vendor" ? `Vendor${vendor ? `: ${vendor}` : ""}` : m.recipient_type === "dhruva" ? "Dhruva" : "KOC"}</p>
                    </td>
                    <td className="px-4 py-2.5">
                      <p className="text-gray-900">{kindLabel(m.kind)}</p>
                      <p className="text-xs text-gray-500">{messageSummary(m)}</p>
                    </td>
                    <td className="px-4 py-2.5">
                      <span title={s.hint} className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${s.className}`}>{s.label}</span>
                    </td>
                    <td className="max-w-64 px-4 py-2.5 text-xs text-gray-500">
                      <span className={status === "failed" ? "text-red-600" : ""}>{detail(m)}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {canEdit && status === "failed" && (
                        <button
                          type="button"
                          onClick={() => retry(m)}
                          disabled={retrying[m.id]}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-brand-700 ring-1 ring-brand-600/30 hover:bg-brand-600/5 disabled:opacity-50"
                        >
                          <RotateCcw size={13} /> Retry
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <LogPager data={data} page={page} setPage={setPage} pageSize={PAGE_SIZE} />
    </LogSection>
  );
}
