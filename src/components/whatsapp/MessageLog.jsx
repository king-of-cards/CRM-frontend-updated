import { useCallback, useEffect, useState } from "react";
import { RefreshCw, RotateCcw, ScrollText } from "lucide-react";
import { apiErrorText } from "../../api/errors.js";
import { listMessages, retryMessage } from "../../api/whatsappAlerts.js";
import { formatDateTime } from "../shared/dates.js";

// Message log (WhatsApp settings): every alert the CRM sent and what happened to it.
// Delivered / Read come from KwikEngage's delivery webhook; without it, sent messages stay "Accepted".

const PAGE_SIZE = 25;
const REFRESH_MS = 30000;

const STATUS = {
  pending: { label: "Sending", className: "bg-amber-50 text-amber-700 ring-amber-200", hint: "Queued; goes out within seconds" },
  accepted: { label: "Accepted", className: "bg-sky-50 text-sky-700 ring-sky-200", hint: "KwikEngage took it; no delivery report yet" },
  sent: { label: "Sent", className: "bg-sky-50 text-sky-700 ring-sky-200", hint: "WhatsApp has it; not on the phone yet" },
  delivered: { label: "Delivered", className: "bg-emerald-50 text-emerald-700 ring-emerald-200", hint: "Reached the phone" },
  read: { label: "Read", className: "bg-emerald-100 text-emerald-800 ring-emerald-300", hint: "Opened on the phone" },
  failed: { label: "Failed", className: "bg-red-50 text-red-700 ring-red-200", hint: "Not delivered" },
};

const KIND = { vendor_lead: "New lead", vendor_bulk: "Bulk upload", test: "Test" };

function summary(m) {
  const p = m.parameters ?? [];
  if (m.kind === "vendor_lead") return `${p[0] ?? ""} · ${p[2] ?? ""}`;
  if (m.kind === "vendor_bulk") return `${p[1] ?? ""} · ${p[2] ?? "?"} leads`;
  return p.join(", ");
}

function detail(m) {
  if (m.display_status === "failed") return m.delivery_error || m.last_error || "";
  if (m.display_status === "read" && m.read_at) return `Read ${formatDateTime(m.read_at)}`;
  if (m.display_status === "delivered" && m.delivered_at) return `Delivered ${formatDateTime(m.delivered_at)}`;
  if (m.display_status === "pending" && m.attempts > 0) return `Retrying (attempt ${m.attempts + 1})`;
  return "";
}

export default function MessageLog() {
  const [data, setData] = useState(null); // { items, total, pages }
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [retrying, setRetrying] = useState({});

  const load = useCallback(() => {
    setLoading(true);
    listMessages({ page, pageSize: PAGE_SIZE })
      .then((res) => { setData(res); setError(""); })
      .catch((err) => setError(apiErrorText(err)))
      .finally(() => setLoading(false));
  }, [page]);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS); // statuses change after sending
    return () => clearInterval(timer);
  }, [load]);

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
    <section className="mt-6 rounded-2xl bg-white ring-1 ring-gray-100 shadow-sm shadow-gray-200/60">
      <div className="flex flex-wrap items-start justify-between gap-4 px-6 pt-5">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gray-100 text-gray-600" aria-hidden="true">
            <ScrollText size={17} />
          </span>
          <div>
            <h2 className="text-base font-semibold text-gray-900">Message log</h2>
            <p className="mt-0.5 text-sm text-gray-500">Every alert sent, newest first. Updates every 30 seconds.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50 disabled:opacity-60"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      <div className="px-6 pb-6 pt-4">
        {error && <p className="mb-3 text-sm text-red-600" role="alert">{error}</p>}
        {data === null && !error && <p className="text-sm text-gray-500">Loading…</p>}
        {data && items.length === 0 && (
          <p className="rounded-xl border border-dashed border-gray-200 px-4 py-6 text-center text-sm text-gray-500">
            No messages yet. They appear here when a vendor adds leads.
          </p>
        )}
        {items.length > 0 && (
          <div className="overflow-x-auto rounded-xl ring-1 ring-gray-100">
            <table className="w-full min-w-[720px] text-left text-sm">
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
                  const s = STATUS[m.display_status] ?? STATUS.accepted;
                  return (
                    <tr key={m.id}>
                      <td className="whitespace-nowrap px-4 py-2.5 text-gray-600">{formatDateTime(m.created_at)}</td>
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-gray-900">{m.recipient_name}</p>
                        <p className="text-xs tabular-nums text-gray-500">{m.to_phone}</p>
                      </td>
                      <td className="px-4 py-2.5">
                        <p className="text-gray-900">{KIND[m.kind] ?? m.kind}</p>
                        <p className="text-xs text-gray-500">{summary(m)}</p>
                      </td>
                      <td className="px-4 py-2.5">
                        <span title={s.hint} className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${s.className}`}>
                          {s.label}
                        </span>
                      </td>
                      <td className="max-w-64 px-4 py-2.5 text-xs text-gray-500">
                        <span className={m.display_status === "failed" ? "text-red-600" : ""}>{detail(m)}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {m.display_status === "failed" && (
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
        {data && data.pages > 1 && (
          <div className="mt-3 flex items-center justify-end gap-2 text-sm text-gray-600">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg px-3 py-1.5 ring-1 ring-gray-200 hover:bg-gray-50 disabled:opacity-40">
              Previous
            </button>
            <span>Page {page} of {data.pages}</span>
            <button type="button" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)} className="rounded-lg px-3 py-1.5 ring-1 ring-gray-200 hover:bg-gray-50 disabled:opacity-40">
              Next
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
