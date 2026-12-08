import { useState } from "react";
import { Pencil, Send } from "lucide-react";
import { apiErrorText } from "../../api/errors.js";
import { formatDateTime } from "../shared/dates.js";
import { Card, ErrorText, inputClass, smallBtn, Switch } from "./Controls.jsx";
import { alertLabel, ownerLabel, testContactsFor, parameterLines, templateChanges, templateReady, testResultText } from "./whatsappUtils.js";

// Templates (docs section 29): one row per alert type with its KwikEngage template id and language
// (editable), on / off, the parameters the code fills (read-only, as returned) and a test send to a
// chosen contact. Errors as returned (422: can't be on without an id; 400: API key or id missing).
//   templates: GET /templates; contacts: for the test send; canEdit: admins
//   onUpdate(alertType, changes) -> the template; onTest(alertType, contactId) -> the message
export default function TemplatesCard({ templates, error, contacts = [], canEdit, onUpdate, onTest }) {
  return (
    <Card
      title="Templates"
      subtitle="One KwikEngage template per alert. An alert goes out only while its template is on and has an id."
    >
      {error && <p role="alert" className="text-sm text-red-600">Couldn’t load the templates: {error}</p>}
      {templates === null && !error && <p className="text-sm text-gray-500">Loading…</p>}
      {templates && (
        <ul className="divide-y divide-gray-100 rounded-xl ring-1 ring-gray-100">
          {templates.map((t) => (
            <TemplateRow key={t.alert_type} template={t} contacts={contacts} canEdit={canEdit} onUpdate={onUpdate} onTest={onTest} />
          ))}
        </ul>
      )}
    </Card>
  );
}

function TemplateRow({ template: t, contacts, canEdit, onUpdate, onTest }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ template_id: "", language: "" });
  const [busy, setBusy] = useState(false);
  const [rowError, setRowError] = useState("");
  const [testing, setTesting] = useState(false);
  const label = t.label || alertLabel(t.alert_type);
  const ready = templateReady(t);
  const params = parameterLines(t.parameters);

  async function save(changes, after) {
    setBusy(true);
    setRowError("");
    try {
      if (Object.keys(changes).length) await onUpdate(t.alert_type, changes);
      after?.();
    } catch (err) {
      setRowError(apiErrorText(err));
    } finally {
      setBusy(false);
    }
  }
  const startEdit = () => {
    setForm({ template_id: t.template_id == null ? "" : String(t.template_id), language: t.language ?? "" });
    setRowError("");
    setEditing(true);
  };

  return (
    <li className="px-3 py-3 sm:px-4" aria-label={`Template ${label}`}>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-gray-900">
            {label}
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${ready ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : t.enabled ? "bg-amber-50 text-amber-800 ring-amber-200" : "bg-gray-50 text-gray-500 ring-gray-200"}`}>
              {ready ? "Ready" : t.enabled ? "On, no id" : "Off"}
            </span>
            {t.source === "env" && <span className="text-[11px] font-normal text-gray-400" title="No row yet: these values come from the backend's .env">from .env</span>}
          </p>
          {editing ? (
            <form
              className="mt-2 flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                save(templateChanges(t, form), () => setEditing(false));
              }}
            >
              <label className="min-w-40 flex-1 text-xs font-medium text-gray-700">
                KwikEngage template id
                <input className={`${inputClass} mt-1 font-mono`} value={form.template_id} onChange={(e) => setForm((f) => ({ ...f, template_id: e.target.value }))} placeholder="e.g. 123456" />
              </label>
              <label className="w-28 text-xs font-medium text-gray-700">
                Language
                <input className={`${inputClass} mt-1`} value={form.language} onChange={(e) => setForm((f) => ({ ...f, language: e.target.value }))} placeholder="en" />
              </label>
              <button type="button" onClick={() => setEditing(false)} className="min-h-10 rounded-xl px-3 text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
              <button type="submit" disabled={busy} className="min-h-10 rounded-xl bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">
                {busy ? "Saving…" : "Save"}
              </button>
            </form>
          ) : (
            <p className="mt-0.5 text-xs text-gray-500">
              Template id <span className="font-mono text-gray-700">{t.template_id == null || t.template_id === "" ? "none" : String(t.template_id)}</span>
              {" · "}Language <span className="text-gray-700">{t.language || "—"}</span>
              {t.updated_at && <> · Changed {formatDateTime(t.updated_at)}{t.updated_by == null ? " (seeded)" : ""}</>}
            </p>
          )}
          {params.length > 0 && (
            <p className="mt-1 text-[11px] text-gray-500" title="Filled in by the app; not editable">
              {params.join(" · ")}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Switch
            checked={Boolean(t.enabled)}
            disabled={!canEdit || busy}
            onChange={() => save({ enabled: !t.enabled })}
            label={`${label} alerts on`}
          />
          {canEdit && !editing && (
            <button type="button" onClick={startEdit} aria-label={`Edit template ${label}`} className={`${smallBtn} text-gray-700 ring-gray-200 hover:bg-gray-50`}>
              <Pencil size={13} /> Edit
            </button>
          )}
          {canEdit && (
            <button type="button" onClick={() => setTesting((v) => !v)} aria-label={`Test template ${label}`} className={`${smallBtn} text-sky-700 ring-sky-200 hover:bg-sky-50`}>
              <Send size={13} /> Test
            </button>
          )}
        </div>
      </div>
      <ErrorText className="mt-1.5">{rowError}</ErrorText>
      {testing && <TemplateTest alertType={t.alert_type} contacts={contacts} onTest={onTest} onClose={() => setTesting(false)} />}
    </li>
  );
}

// Test send of one template to a chosen contact. Dhruva contacts can't get the two vendor
// templates (422), so they're left out of those lists.
function TemplateTest({ alertType, contacts: all, onTest, onClose }) {
  const contacts = testContactsFor(alertType, all);
  const [contactId, setContactId] = useState(contacts[0] ? String(contacts[0].id) : "");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  async function send() {
    setBusy(true);
    setResult(null);
    try {
      setResult(testResultText(await onTest(alertType, Number(contactId) || contactId)));
    } catch (err) {
      setResult({ ok: false, text: apiErrorText(err) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-sky-50/70 p-2.5 text-sm ring-1 ring-sky-100">
      {contacts.length === 0 ? (
        <p className="text-xs text-gray-600">
          {all.length ? "Only Dhruva recipients so far: they can’t get the vendor templates. Add a KOC or vendor recipient." : "Add a recipient first; the test goes to one of them."}
        </p>
      ) : (
        <>
          <label className="flex items-center gap-2 text-xs font-medium text-gray-700">
            Send to
            <select value={contactId} onChange={(e) => setContactId(e.target.value)} className="min-h-9 max-w-[16rem] rounded-lg border border-gray-200 bg-white px-2 text-sm">
              {contacts.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name} · {c.phone} ({ownerLabel(c)})
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={send} disabled={busy || !contactId} className={`${smallBtn} bg-brand-600 text-white ring-brand-600 hover:bg-brand-700`}>
            <Send size={13} /> {busy ? "Sending…" : "Send test"}
          </button>
        </>
      )}
      <button type="button" onClick={onClose} className="min-h-9 rounded-lg px-2 text-xs text-gray-600 hover:bg-white">Close</button>
      <p className="w-full text-xs text-gray-500">Sends sample values now, even while the template is off or the contact paused.</p>
      {result && <p role={result.ok ? "status" : "alert"} className={`w-full text-xs ${result.ok ? "text-emerald-700" : "text-red-600"}`}>{result.text}</p>}
    </div>
  );
}
