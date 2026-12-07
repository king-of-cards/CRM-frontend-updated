import { AlertTriangle, CheckCircle2, CircleOff } from "lucide-react";
import { goLiveRows, templateRows, vendorAssignmentAlertsOff } from "./whatsappUtils.js";

// The settings check (GET /whatsapp-alerts/status, docs sections 20 and 25): alerts on or off,
// each template id set or missing (a warning naming the setting), and when alerts went live.
export default function StatusCard({ status, error }) {
  if (error) {
    return <p role="alert" className="mt-6 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">Couldn’t load the alert status: {error}</p>;
  }
  if (!status) {
    return <div className="mt-6 h-28 animate-pulse rounded-2xl bg-gray-100" aria-label="Loading the alert status" />;
  }
  const templates = templateRows(status);
  const missing = templates.filter((t) => t.missing);
  const num = (n) => (n == null ? "—" : Number(n).toLocaleString("en-IN"));
  return (
    <section className="mt-6 rounded-2xl bg-white p-4 ring-1 ring-gray-100 shadow-sm shadow-gray-200/60 sm:p-5" aria-label="Alert status">
      <div className="flex flex-wrap items-center gap-2">
        {status.enabled ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200">
            <CheckCircle2 size={15} aria-hidden="true" /> Alerts on
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-3 py-1 text-sm font-semibold text-gray-700 ring-1 ring-gray-200">
            <CircleOff size={15} aria-hidden="true" /> Alerts off: nothing is queued (WHATSAPP_ALERTS_ENABLED)
          </span>
        )}
        {!status.api_key_set && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-sm font-medium text-amber-800 ring-1 ring-amber-300">
            <AlertTriangle size={14} aria-hidden="true" /> API key missing
          </span>
        )}
        <span className="text-xs text-gray-500">
          {num(status.active_recipients)} admin numbers on · {num(status.active_vendor_numbers)} vendor numbers on
          {status.vendors_alerts_off ? ` · ${num(status.vendors_alerts_off)} vendors switched off` : ""}
          {" · "}{num(status.pending_messages)} queued · {num(status.failed_messages)} failed
        </span>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400">Templates</h3>
          <ul className="mt-2 space-y-1.5">
            {templates.map((t) => (
              <li key={t.key} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="text-gray-700">{t.label}</span>
                {t.missing ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-800" title={`Set ${t.setting} in the backend's .env`}>
                    <AlertTriangle size={13} aria-hidden="true" /> Missing ({t.setting})
                  </span>
                ) : (
                  <span className="font-mono text-xs text-gray-600">{String(t.id)}</span>
                )}
              </li>
            ))}
          </ul>
          {vendorAssignmentAlertsOff(status) && <p className="mt-1.5 text-sm text-gray-400">Vendor new-lead alerts: off</p>}
          {missing.length > 0 && (
            <p role="alert" className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
              {missing.map((t) => t.label).join(", ")}: no template id, so {missing.length === 1 ? "this alert isn’t" : "these alerts aren’t"} sent (and a test answers 400).
            </p>
          )}
        </div>
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400">Live since (India time)</h3>
          <ul className="mt-2 space-y-1.5">
            {goLiveRows(status).map((r) => (
              <li key={r.key} className="text-sm">
                <span className="text-gray-700">{r.label}</span>
                <span className="block text-xs text-gray-500">{r.text}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
