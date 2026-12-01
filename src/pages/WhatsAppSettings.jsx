import { useEffect, useState } from "react";
import { Handshake, Plus, ScrollText, Trash2, Users } from "lucide-react";
import DashboardLayout from "../components/layout/DashboardLayout.jsx";
import MessageLog from "../components/whatsapp/MessageLog.jsx";
import { apiErrorText } from "../api/errors.js";
import { addRecipient, deleteRecipient, listRecipients, updateRecipient } from "../api/whatsappAlerts.js";

// WhatsApp settings (admins): who gets a WhatsApp message when leads arrive.
// Vendors → KOC: the numbers messaged when a vendor adds leads (backend docs section 20).

const inputClass =
  "w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20";

function Switch({ checked, disabled, onChange, label }) {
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
      <span
        className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-5" : "translate-x-0.5"}`}
      />
    </button>
  );
}

export default function WhatsAppSettings() {
  const [tab, setTab] = useState("numbers"); // "numbers" | "log"
  const [recipients, setRecipients] = useState(null); // null while loading
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState({ name: "", phone: "" });
  const [adding, setAdding] = useState(false);
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState({}); // recipient id -> true while saving
  const [rowError, setRowError] = useState("");

  useEffect(() => {
    listRecipients()
      .then(setRecipients)
      .catch((err) => setLoadError(apiErrorText(err)));
  }, []);

  async function add(event) {
    event.preventDefault();
    setAdding(true);
    setFormError("");
    try {
      const created = await addRecipient({ name: form.name.trim(), phone: form.phone.trim() });
      setRecipients((list) => [...(list ?? []), created]);
      setForm({ name: "", phone: "" });
    } catch (err) {
      setFormError(err.status === 409 ? "This number is already on the list." : apiErrorText(err));
    } finally {
      setAdding(false);
    }
  }

  async function run(recipient, action) {
    setBusy((b) => ({ ...b, [recipient.id]: true }));
    setRowError("");
    try {
      await action();
    } catch (err) {
      setRowError(`${recipient.name}: ${apiErrorText(err)}`);
    } finally {
      setBusy((b) => ({ ...b, [recipient.id]: false }));
    }
  }

  const toggle = (r) =>
    run(r, async () => {
      const updated = await updateRecipient(r.id, { is_active: !r.is_active });
      setRecipients((list) => list.map((x) => (x.id === r.id ? updated : x)));
    });

  const remove = (r) => {
    if (!window.confirm(`Remove ${r.name} (${r.phone}) from WhatsApp alerts?`)) return;
    run(r, async () => {
      await deleteRecipient(r.id);
      setRecipients((list) => list.filter((x) => x.id !== r.id));
    });
  };

  const activeCount = (recipients ?? []).filter((r) => r.is_active).length;

  return (
    <DashboardLayout title="WhatsApp settings" description="Who gets a WhatsApp message when new leads come in.">
      {/* Tabs: the numbers, or the message log */}
      <div role="tablist" aria-label="WhatsApp settings" className="mt-6 inline-flex rounded-xl bg-gray-100 p-1">
        {[
          { id: "numbers", label: "Numbers", Icon: Users },
          { id: "log", label: "Message log", Icon: ScrollText },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              tab === id ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900"
            }`}
          >
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      {tab === "numbers" && (
      <section className="mt-6 rounded-2xl bg-white ring-1 ring-gray-100 shadow-sm shadow-gray-200/60">
        <div className="flex items-start gap-3 px-6 pt-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gray-100 text-gray-600" aria-hidden="true">
            <Handshake size={17} />
          </span>
          <div>
            <h2 className="text-base font-semibold text-gray-900">Vendors → KOC</h2>
            <p className="mt-0.5 text-sm text-gray-500">
              These numbers get a WhatsApp message when a vendor adds leads.
              {recipients && ` ${activeCount} of ${recipients.length} receiving alerts.`}
            </p>
          </div>
        </div>

        <div className="px-6 pb-6 pt-4">
          {/* Add a number */}
          <form onSubmit={add} className="flex flex-wrap items-end gap-3 rounded-xl bg-gray-50 p-4">
            <label className="min-w-40 flex-1 text-sm font-medium text-gray-700">
              Name
              <input
                className={`${inputClass} mt-1`}
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="e.g. Sales manager"
                maxLength={100}
                required
              />
            </label>
            <label className="min-w-40 flex-1 text-sm font-medium text-gray-700">
              WhatsApp number
              <input
                className={`${inputClass} mt-1`}
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="98450 12345"
                inputMode="tel"
                required
              />
            </label>
            <button
              type="submit"
              disabled={adding}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
            >
              <Plus size={16} /> {adding ? "Adding…" : "Add number"}
            </button>
            {formError && <p className="w-full text-sm text-red-600" role="alert">{formError}</p>}
          </form>

          {/* The list */}
          {loadError && <p className="mt-4 text-sm text-red-600" role="alert">Couldn’t load the numbers: {loadError}</p>}
          {rowError && <p className="mt-4 text-sm text-red-600" role="alert">{rowError}</p>}
          {recipients === null && !loadError && <p className="mt-4 text-sm text-gray-500">Loading…</p>}
          {recipients?.length === 0 && (
            <p className="mt-4 rounded-xl border border-dashed border-gray-200 px-4 py-6 text-center text-sm text-gray-500">
              No numbers yet. Add one above to start sending alerts.
            </p>
          )}
          {recipients?.length > 0 && (
            <ul className="mt-4 divide-y divide-gray-100 rounded-xl ring-1 ring-gray-100">
              {recipients.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-sm font-medium ${r.is_active ? "text-gray-900" : "text-gray-400"}`}>{r.name}</p>
                    <p className="text-xs tabular-nums text-gray-500">{r.phone}</p>
                  </div>
                  <span className={`text-xs ${r.is_active ? "text-emerald-700" : "text-gray-500"}`}>
                    {r.is_active ? "Alerts on" : "Paused"}
                  </span>
                  <Switch
                    checked={r.is_active}
                    disabled={busy[r.id]}
                    onChange={() => toggle(r)}
                    label={`WhatsApp alerts for ${r.name}`}
                  />
                  <button
                    type="button"
                    onClick={() => remove(r)}
                    disabled={busy[r.id]}
                    aria-label={`Remove ${r.name}`}
                    className="rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                  >
                    <Trash2 size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      )}

      {tab === "log" && <MessageLog />}
    </DashboardLayout>
  );
}