import { useState } from "react";
import { Pencil, Plus, Send, Trash2 } from "lucide-react";
import { apiErrorText } from "../../api/errors.js";
import { TEST_TEMPLATES, testResultText } from "./whatsappUtils.js";

// A list of WhatsApp numbers (the admin numbers, or one vendor's): Add, Edit (name, number), On/Off,
// Remove (with a confirm) and Test send (Upload summary or Store visit). Errors are shown as the
// API returns them (422 bad number, 409 already on the list, 400 key or template missing).
//   numbers: [{ id, name, phone, is_active }]
//   canEdit: false for view-only logins (they read the list)
//   onAdd({ name, phone }), onUpdate(number, changes), onRemove(number): return the API's promise;
//   the parent updates its list. onTest(number, template) -> the message sent.
//   owner: whose numbers, for the confirm ("the admin" / the vendor's name)

export const inputClass =
  "w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20";
const smallBtn =
  "inline-flex min-h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-medium ring-1 transition disabled:opacity-50";

export function Switch({ checked, disabled, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600/40 disabled:opacity-50 ${checked ? "bg-brand-600" : "bg-gray-300"}`}
    >
      <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-5" : "translate-x-0.5"}`} />
    </button>
  );
}

function NumberForm({ initial = { name: "", phone: "" }, submitLabel, busyLabel, onSubmit, onCancel }) {
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onSubmit({ name: form.name.trim(), phone: form.phone.trim() });
      if (!onCancel) setForm({ name: "", phone: "" });
    } catch (err) {
      setError(apiErrorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2 rounded-xl bg-gray-50 p-3">
      <label className="min-w-36 flex-1 text-xs font-medium text-gray-700">
        Name
        <input className={`${inputClass} mt-1`} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Sales manager" maxLength={100} required />
      </label>
      <label className="min-w-36 flex-1 text-xs font-medium text-gray-700">
        WhatsApp number
        <input className={`${inputClass} mt-1`} value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="98450 12345" inputMode="tel" required />
      </label>
      <div className="flex gap-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className="min-h-10 rounded-xl px-3 text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
        )}
        <button type="submit" disabled={busy} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">
          {!onCancel && <Plus size={16} />} {busy ? busyLabel : submitLabel}
        </button>
      </div>
      {error && <p className="w-full text-sm text-red-600" role="alert">{error}</p>}
    </form>
  );
}

function TestPanel({ number, onTest, onClose }) {
  const [template, setTemplate] = useState(TEST_TEMPLATES[0].value);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { ok, text }
  async function send() {
    setBusy(true);
    setResult(null);
    try {
      setResult(testResultText(await onTest(number, template)));
    } catch (err) {
      setResult({ ok: false, text: apiErrorText(err) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-sky-50/70 p-2.5 text-sm ring-1 ring-sky-100">
      <label className="flex items-center gap-2 text-xs font-medium text-gray-700">
        Template
        <select value={template} onChange={(e) => setTemplate(e.target.value)} className="min-h-9 rounded-lg border border-gray-200 bg-white px-2 text-sm">
          {TEST_TEMPLATES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </label>
      <button type="button" onClick={send} disabled={busy} className={`${smallBtn} bg-brand-600 text-white ring-brand-600 hover:bg-brand-700`}>
        <Send size={13} /> {busy ? "Sending…" : "Send test"}
      </button>
      <button type="button" onClick={onClose} className="min-h-9 rounded-lg px-2 text-xs text-gray-600 hover:bg-white">Close</button>
      <p className="w-full text-xs text-gray-500">Sends sample values now, even while alerts are off or the number is paused.</p>
      {result && <p role={result.ok ? "status" : "alert"} className={`w-full text-xs ${result.ok ? "text-emerald-700" : "text-red-600"}`}>{result.text}</p>}
    </div>
  );
}

export default function NumberList({ numbers, canEdit, onAdd, onUpdate, onRemove, onTest, owner, emptyText }) {
  const [editing, setEditing] = useState(null); // number id
  const [testing, setTesting] = useState(null); // number id
  const [busy, setBusy] = useState({});
  const [rowError, setRowError] = useState(null); // { id, text }

  async function run(n, action) {
    setBusy((b) => ({ ...b, [n.id]: true }));
    setRowError(null);
    try {
      await action();
    } catch (err) {
      setRowError({ id: n.id, text: apiErrorText(err) });
    } finally {
      setBusy((b) => ({ ...b, [n.id]: false }));
    }
  }
  const toggle = (n) => run(n, () => onUpdate(n, { is_active: !n.is_active }));
  const remove = (n) => {
    if (!window.confirm(`Remove ${n.name} (${n.phone}) from ${owner}'s WhatsApp alerts?`)) return;
    run(n, () => onRemove(n));
  };

  return (
    <div>
      {canEdit && <NumberForm submitLabel="Add number" busyLabel="Adding…" onSubmit={onAdd} />}
      {numbers.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-gray-200 px-4 py-5 text-center text-sm text-gray-500">{emptyText}</p>
      ) : (
        <ul className="mt-3 divide-y divide-gray-100 rounded-xl ring-1 ring-gray-100">
          {numbers.map((n) => (
            <li key={n.id} className="px-3 py-2.5 sm:px-4">
              {editing === n.id ? (
                <NumberForm
                  initial={{ name: n.name ?? "", phone: n.phone ?? "" }}
                  submitLabel="Save"
                  busyLabel="Saving…"
                  onCancel={() => setEditing(null)}
                  onSubmit={async (form) => {
                    const changes = {};
                    if (form.name !== n.name) changes.name = form.name;
                    if (form.phone !== n.phone) changes.phone = form.phone;
                    if (Object.keys(changes).length) await onUpdate(n, changes);
                    setEditing(null);
                  }}
                />
              ) : (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-sm font-medium ${n.is_active ? "text-gray-900" : "text-gray-400"}`}>{n.name}</p>
                    <p className="text-xs tabular-nums text-gray-500">{n.phone}</p>
                  </div>
                  <span className={`text-xs ${n.is_active ? "text-emerald-700" : "text-gray-500"}`}>{n.is_active ? "On" : "Off"}</span>
                  <Switch checked={Boolean(n.is_active)} disabled={!canEdit || busy[n.id]} onChange={() => toggle(n)} label={`WhatsApp alerts for ${n.name}`} />
                  {canEdit && (
                    <span className="flex items-center gap-1.5">
                      <button type="button" onClick={() => setTesting(testing === n.id ? null : n.id)} className={`${smallBtn} text-sky-700 ring-sky-200 hover:bg-sky-50`}>
                        <Send size={13} /> Test
                      </button>
                      <button type="button" onClick={() => setEditing(n.id)} disabled={busy[n.id]} aria-label={`Edit ${n.name}`} className={`${smallBtn} text-gray-700 ring-gray-200 hover:bg-gray-50`}>
                        <Pencil size={13} /> Edit
                      </button>
                      <button type="button" onClick={() => remove(n)} disabled={busy[n.id]} aria-label={`Remove ${n.name}`} className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50">
                        <Trash2 size={15} />
                      </button>
                    </span>
                  )}
                </div>
              )}
              {testing === n.id && editing !== n.id && <TestPanel number={n} onTest={onTest} onClose={() => setTesting(null)} />}
              {rowError?.id === n.id && <p className="mt-1.5 text-xs text-red-600" role="alert">{rowError.text}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
