import { AlertTriangle, CheckCircle2, CircleOff } from "lucide-react";
import { goLiveRows, schemaProblems, templateRows, vendorAssignmentAlertsOff } from "./whatsappUtils.js";

// The settings check (GET /whatsapp-alerts/status, docs sections 20, 25 and 29): the master switch,
// the API key, contact counts, each template on / off, warnings (contacts not moved yet, tables in an
// older shape) and when alerts went live. Templates are edited in the Templates card below.
const STATE = {
  ready: { text: "On", cls: "text-emerald-700" },
  no_id: { text: "On, no template id", cls: "text-amber-800" },
  off: { text: "Off", cls: "text-gray-400" },
};

export default function StatusCard({ status, error }) {
  if (error) {
    return <p role="alert" className="mt-6 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200">Couldn’t load the alert status: {error}</p>;
  }
  if (!status) {
    return <div className="mt-6 h-28 animate-pulse rounded-2xl bg-gray-100" aria-label="Loading the alert status" />;
  }
  const templates = templateRows(status);
  const problems = schemaProblems(status);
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
          {num(status.active_koc_contacts)} KOC contacts on · {num(status.active_dhruva_contacts)} Dhruva contacts on
          {" · "}{num(status.active_vendor_contacts)} vendor contacts on
          {status.vendors_paused ? ` · ${num(status.vendors_paused)} vendors paused` : ""}
          {status.dhruva_paused ? " · Dhruva paused" : ""}
          {" · "}{num(status.pending_messages)} queued · {num(status.failed_messages)} failed
        </span>
      </div>

      {status.contacts_not_moved && (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">
          The old number lists have rows but there are no contacts, so nobody gets any alert: run migrations/2026-12-08_whatsapp_contacts_templates.sql.
        </p>
      )}
      {problems.length > 0 && (
        <div role="alert" className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
          {problems.map((p) => (
            <p key={p.table}>
              <b>{p.table}</b>{p.missing ? ` lacks ${p.missing}` : ""}{p.fix ? `: ${p.fix}` : ""}
            </p>
          ))}
        </div>
      )}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400">Templates</h3>
          <ul className="mt-2 space-y-1.5">
            {templates.map((t) => (
              <li key={t.key} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="text-gray-700">{t.label}</span>
                <span className={`text-xs font-medium ${STATE[t.state].cls}`}>
                  {STATE[t.state].text}
                  {t.id != null && t.state !== "no_id" ? <span className="ml-1 font-mono font-normal text-gray-500">({String(t.id)})</span> : null}
                </span>
              </li>
            ))}
          </ul>
          {vendorAssignmentAlertsOff(status) && <p className="mt-1.5 text-sm text-gray-400">Vendor new-lead alerts: off</p>}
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
