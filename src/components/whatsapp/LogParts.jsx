import { RefreshCw } from "lucide-react";

// Shared parts of the WhatsApp settings logs (messages, changes, store visits): the card, a
// filter dropdown and the pager.

export function LogSection({ icon: Icon, title, subtitle, onRefresh, loading, filters, children }) {
  return (
    <section className="mt-4 rounded-2xl bg-white ring-1 ring-gray-100 shadow-sm shadow-gray-200/60">
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 pt-5 sm:px-6">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gray-100 text-gray-600" aria-hidden="true">
            <Icon size={17} />
          </span>
          <div>
            <h2 className="text-base font-semibold text-gray-900">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-gray-500">{subtitle}</p>}
          </div>
        </div>
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50 disabled:opacity-60"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
        )}
      </div>
      {filters && <div className="flex flex-wrap gap-2 px-4 pt-4 sm:px-6">{filters}</div>}
      <div className="px-4 pb-6 pt-4 sm:px-6">{children}</div>
    </section>
  );
}

// A filter: "" = all
export function LogFilter({ label, value, onChange, options, allLabel = "All" }) {
  return (
    <label className="flex min-w-0 items-center gap-2 text-xs font-medium text-gray-600">
      <span className="shrink-0">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-9 min-w-0 max-w-[14rem] rounded-lg border border-gray-200 bg-white px-2 text-sm text-gray-800"
      >
        <option value="">{allLabel}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  );
}

// Page n of pages (the API's { page, pages } or total / page_size)
export function LogPager({ data, page, setPage, pageSize }) {
  const pages = data?.pages ?? (data?.total != null ? Math.max(1, Math.ceil(data.total / pageSize)) : 1);
  if (!data || pages <= 1) return null;
  return (
    <div className="mt-3 flex items-center justify-end gap-2 text-sm text-gray-600">
      <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="min-h-9 rounded-lg px-3 ring-1 ring-gray-200 hover:bg-gray-50 disabled:opacity-40">
        Previous
      </button>
      <span>Page {page} of {pages}</span>
      <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)} className="min-h-9 rounded-lg px-3 ring-1 ring-gray-200 hover:bg-gray-50 disabled:opacity-40">
        Next
      </button>
    </div>
  );
}

export const emptyBox = "rounded-xl border border-dashed border-gray-200 px-4 py-6 text-center text-sm text-gray-500";
