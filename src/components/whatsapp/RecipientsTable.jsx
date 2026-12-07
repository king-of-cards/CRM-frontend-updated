import { useState } from "react";
import { Pencil, Plus, Send, Trash2 } from "lucide-react";
import { apiErrorText } from "../../api/errors.js";
import MultiSelect from "../leads/MultiSelect.jsx";
import { ErrorText, inputClass, primaryBtn, smallBtn, Switch } from "./Controls.jsx";
import {
  ALERT_TYPES, alertTypesFor, branchText, contactChanges, contactForm, contactMatches, defaultAlerts, isVendorAlert,
  movesToDhruva, newContactBody, ownerKeyOf, ownerLabel, testResultText, toggleBlock,
} from "./whatsappUtils.js";

// Recipients (docs section 29: contacts), as a matrix: who (name, phone), the owner (KOC, Dhruva or
// a vendor), branches, Active / Paused, one toggle per alert type (disabled while its template is
// off; "—" for the vendor ones of a Dhruva contact), Test, Edit, Delete. "Add recipient" on top;
// filters: KOC / Dhruva / a vendor / all, active only. Errors as returned (409: its owner already
// has the number; 422: bad number, unknown vendor or branch, no branch, a vendor toggle for Dhruva).
//   contacts: GET /contacts; vendors: GET /vendors (names, paused); dhruvaPaused: GET /dhruva's paused
//   branches: GET /branches (may be [])
//   templates: { alert_type: template }; canEdit: admins
//   onAdd(body), onUpdate(contact, changes), onRemove(contact): the API's promise (the parent updates
//   its list); onTest(contact, template) -> the message

const th = "whitespace-nowrap px-3 py-2.5 text-left text-xs font-medium text-gray-500";
const td = "px-3 py-2.5 align-top";

export default function RecipientsTable({
  contacts, error, vendors = [], dhruvaPaused = false, branches = [], templates = {}, canEdit, onAdd, onUpdate, onRemove, onTest,
}) {
  const [filter, setFilter] = useState({ owner: "", activeOnly: false });
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null); // contact id
  const [testing, setTesting] = useState(null); // contact id
  const [busy, setBusy] = useState({});
  const [rowError, setRowError] = useState(null); // { id, text }

  const pausedVendor = new Set(vendors.filter((v) => v.paused).map((v) => String(v.vendor_id)));
  const vendorName = (id) => vendors.find((v) => String(v.vendor_id) === String(id))?.vendor_name;
  const shown = (contacts ?? []).filter((c) => contactMatches(c, filter));
  const colCount = 5 + ALERT_TYPES.length + (canEdit ? 1 : 0);

  async function run(c, action) {
    setBusy((b) => ({ ...b, [c.id]: true }));
    setRowError(null);
    try {
      await action();
    } catch (err) {
      setRowError({ id: c.id, text: apiErrorText(err) });
    } finally {
      setBusy((b) => ({ ...b, [c.id]: false }));
    }
  }
  const remove = (c) => {
    if (!window.confirm(`Delete ${c.name} (${c.phone})? They stop getting WhatsApp alerts. Messages already queued are still sent.`)) return;
    run(c, () => onRemove(c));
  };

  return (
    <section className="mt-4 rounded-2xl bg-white ring-1 ring-gray-100 shadow-sm shadow-gray-200/60" aria-label="Recipients">
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-5">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-gray-900">Recipients</h2>
          <p className="mt-0.5 text-sm text-gray-500">
            KOC contacts get alerts about every vendor and Dhruva; Dhruva’s contacts only Dhruva’s upload summaries and store visits; a vendor’s contacts only about their vendor. Store visits and Spin leads go only to the contacts of that branch.
          </p>
        </div>
        {canEdit && !adding && (
          <button type="button" onClick={() => setAdding(true)} className={primaryBtn}>
            <Plus size={16} /> Add recipient
          </button>
        )}
      </div>

      <div className="px-4 pb-5 pt-3 sm:px-6">
        {canEdit && adding && (
          <ContactForm
            vendors={vendors}
            branches={branches}
            templates={templates}
            submitLabel="Add recipient"
            busyLabel="Adding…"
            onCancel={() => setAdding(false)}
            onSubmit={async (form) => {
              await onAdd(newContactBody(form));
              setAdding(false);
            }}
          />
        )}

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-medium text-gray-600">
            Show
            <select
              aria-label="Whose recipients"
              value={filter.owner}
              onChange={(e) => setFilter((f) => ({ ...f, owner: e.target.value }))}
              className="min-h-9 max-w-[14rem] rounded-lg border border-gray-200 bg-white px-2 text-sm text-gray-800"
            >
              <option value="">All</option>
              <OwnerOptions vendors={vendors} />
            </select>
          </label>
          <label className="flex items-center gap-2 text-xs font-medium text-gray-600">
            <input type="checkbox" checked={filter.activeOnly} onChange={(e) => setFilter((f) => ({ ...f, activeOnly: e.target.checked }))} className="h-4 w-4 rounded border-gray-300" />
            Active only
          </label>
          {contacts && <span className="text-xs text-gray-400">{shown.length} of {contacts.length}</span>}
        </div>

        {error && <p role="alert" className="mt-3 text-sm text-red-600">Couldn’t load the recipients: {error}</p>}
        {contacts === null && !error && <p className="mt-3 text-sm text-gray-500">Loading…</p>}
        {contacts && shown.length === 0 && (
          <p className="mt-3 rounded-xl border border-dashed border-gray-200 px-4 py-5 text-center text-sm text-gray-500">
            {contacts.length === 0 ? "No recipients yet: nobody gets WhatsApp alerts." : "No recipients match these filters."}
          </p>
        )}
        {shown.length > 0 && (
          <div className="mt-3 overflow-x-auto rounded-xl ring-1 ring-gray-100">
            <table className="w-full min-w-[980px] text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className={`${th} sticky left-0 z-10 bg-gray-50`}>Recipient</th>
                  <th className={th}>Vendor</th>
                  <th className={th}>Branches</th>
                  <th className={th}>Status</th>
                  {ALERT_TYPES.map((a) => (
                    <th key={a.key} className={`${th} text-center`}>{a.label}</th>
                  ))}
                  <th className={th}>Test</th>
                  {canEdit && <th className={th} aria-label="Actions" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {shown.map((c) => {
                  const ownerKey = ownerKeyOf(c);
                  const ownerPaused =
                    ownerKey === "dhruva" ? (dhruvaPaused ? "Dhruva" : null)
                    : ownerKey !== "koc" && pausedVendor.has(String(c.vendor_id)) ? "Vendor" : null;
                  const off = !c.is_active || Boolean(ownerPaused);
                  if (editing === c.id) {
                    return (
                      <tr key={c.id}>
                        <td colSpan={colCount} className="p-3">
                          <ContactForm
                            initial={contactForm(c)}
                            vendors={vendors}
                            branches={branches}
                            templates={templates}
                            submitLabel="Save"
                            busyLabel="Saving…"
                            onCancel={() => setEditing(null)}
                            onSubmit={async (form) => {
                              if (
                                movesToDhruva(c, form) &&
                                !window.confirm(`Move ${c.name} to Dhruva? Its “Vendor: new lead” and “Vendor: several new leads” alerts are turned off; Dhruva contacts get only Dhruva’s upload summaries and store visits.`)
                              ) return;
                              const changes = contactChanges(c, form);
                              if (Object.keys(changes).length) await onUpdate(c, changes);
                              setEditing(null);
                            }}
                          />
                        </td>
                      </tr>
                    );
                  }
                  return (
                    <ContactRow
                      key={c.id}
                      contact={c}
                      off={off}
                      ownerKey={ownerKey}
                      ownerPaused={ownerPaused}
                      vendorLabel={ownerLabel(c, vendorName)}
                      branchLabel={branchText(c, branches)}
                      templates={templates}
                      canEdit={canEdit}
                      busy={busy[c.id]}
                      error={rowError?.id === c.id ? rowError.text : ""}
                      testing={testing === c.id}
                      colCount={colCount}
                      onToggleActive={() => run(c, () => onUpdate(c, { is_active: !c.is_active }))}
                      onToggleAlert={(key) => run(c, () => onUpdate(c, { alerts: { [key]: !c.alerts?.[key] } }))}
                      onTestOpen={() => setTesting(testing === c.id ? null : c.id)}
                      onTest={(template) => onTest(c, template)}
                      onEdit={() => {
                        setEditing(c.id);
                        setTesting(null);
                      }}
                      onRemove={() => remove(c)}
                    />
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

function ContactRow({
  contact: c, off, ownerKey, ownerPaused, vendorLabel, branchLabel, templates, canEdit, busy, error, testing, colCount,
  onToggleActive, onToggleAlert, onTestOpen, onTest, onEdit, onRemove,
}) {
  const dhruva = ownerKey === "dhruva";
  return (
    <>
      <tr className={off ? "bg-gray-50/50" : ""}>
        <td className={`${td} sticky left-0 z-10 ${off ? "bg-gray-50" : "bg-white"}`}>
          <p className={`font-medium ${off ? "text-gray-500" : "text-gray-900"}`}>{c.name}</p>
          <p className="text-xs tabular-nums text-gray-500">{c.phone}</p>
        </td>
        <td className={td}>
          <p className="text-gray-800">{vendorLabel}</p>
          {ownerPaused && (
            <span
              className="mt-0.5 inline-block rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200"
              title={`${ownerPaused === "Dhruva" ? "Dhruva" : "This vendor"} is paused: its contacts get no alerts until it is unpaused`}
            >
              {`${ownerPaused} paused`}
            </span>
          )}
        </td>
        <td className={`${td} max-w-48 text-xs text-gray-600`}>{branchLabel}</td>
        <td className={td}>
          <span className="flex items-center gap-2">
            <Switch checked={Boolean(c.is_active)} disabled={!canEdit || busy} onChange={onToggleActive} label={`${c.name} active`} small />
            <span className={`text-xs ${c.is_active ? "text-emerald-700" : "text-gray-500"}`}>{c.is_active ? "Active" : "Paused"}</span>
          </span>
        </td>
        {ALERT_TYPES.map((a) => {
          if (dhruva && isVendorAlert(a.key)) {
            return (
              <td key={a.key} className={`${td} text-center text-gray-300`} title="Dhruva contacts never get vendor alerts">—</td>
            );
          }
          const block = toggleBlock(templates[a.key]);
          return (
            <td key={a.key} className={`${td} text-center`}>
              <Switch
                small
                checked={Boolean(c.alerts?.[a.key])}
                disabled={!canEdit || busy || Boolean(block)}
                onChange={() => onToggleAlert(a.key)}
                label={`${a.label} alerts for ${c.name}`}
                title={block ?? undefined}
              />
            </td>
          );
        })}
        <td className={td}>
          <button type="button" onClick={onTestOpen} disabled={!canEdit} aria-label={`Test ${c.name}`} className={`${smallBtn} text-sky-700 ring-sky-200 hover:bg-sky-50`}>
            <Send size={13} /> Test
          </button>
        </td>
        {canEdit && (
          <td className={`${td} whitespace-nowrap`}>
            <span className="flex items-center gap-1.5">
              <button type="button" onClick={onEdit} disabled={busy} aria-label={`Edit ${c.name}`} className={`${smallBtn} text-gray-700 ring-gray-200 hover:bg-gray-50`}>
                <Pencil size={13} /> Edit
              </button>
              <button type="button" onClick={onRemove} disabled={busy} aria-label={`Delete ${c.name}`} className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50">
                <Trash2 size={15} />
              </button>
            </span>
          </td>
        )}
      </tr>
      {(error || testing) && (
        <tr>
          <td colSpan={colCount} className="px-3 pb-2.5">
            <ErrorText>{error}</ErrorText>
            {testing && <ContactTest types={alertTypesFor(ownerKey)} onTest={onTest} />}
          </td>
        </tr>
      )}
    </>
  );
}

// types: the templates this contact can get (Dhruva: upload summary and store visit only)
function ContactTest({ types = ALERT_TYPES, onTest }) {
  const [template, setTemplate] = useState(types[0].key);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  async function send() {
    setBusy(true);
    setResult(null);
    try {
      setResult(testResultText(await onTest(template)));
    } catch (err) {
      setResult({ ok: false, text: apiErrorText(err) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2 rounded-xl bg-sky-50/70 p-2.5 text-sm ring-1 ring-sky-100">
      <label className="flex items-center gap-2 text-xs font-medium text-gray-700">
        Template
        <select value={template} onChange={(e) => setTemplate(e.target.value)} className="min-h-9 rounded-lg border border-gray-200 bg-white px-2 text-sm">
          {types.map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}
        </select>
      </label>
      <button type="button" onClick={send} disabled={busy} className={`${smallBtn} bg-brand-600 text-white ring-brand-600 hover:bg-brand-700`}>
        <Send size={13} /> {busy ? "Sending…" : "Send test"}
      </button>
      <span className="text-xs text-gray-500">Sample values, sent now (also while paused or the template is off).</span>
      {result && <p role={result.ok ? "status" : "alert"} className={`w-full text-xs ${result.ok ? "text-emerald-700" : "text-red-600"}`}>{result.text}</p>}
    </div>
  );
}

// The owner choices (values as ownerKeyOf): KOC, Dhruva, each vendor
function OwnerOptions({ vendors }) {
  return (
    <>
      <option value="koc">KOC</option>
      <option value="dhruva">Dhruva</option>
      {vendors.map((v) => (
        <option key={v.vendor_id} value={`vendor:${v.vendor_id}`}>{v.vendor_name}</option>
      ))}
    </>
  );
}

// Add / edit a recipient: name, phone, owner (KOC, Dhruva or a vendor), branches (all or chosen),
// alert toggles (Dhruva: the vendor ones hidden). A new recipient's toggles follow the owner (the
// API's defaults) until one is changed by hand.
export function ContactForm({ initial, vendors, branches, templates, submitLabel, busyLabel, onSubmit, onCancel }) {
  const [form, setForm] = useState(() => initial ?? contactForm(null));
  const [alertsTouched, setAlertsTouched] = useState(Boolean(initial));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (changes) => setForm((f) => ({ ...f, ...changes }));
  const branchOptions = branches.map((b) => ({ value: String(b.id), label: b.name ?? `Branch #${b.id}` }));
  // Branches chosen before that aren't in the list (e.g. the list couldn't be read) stay choosable
  for (const id of form.branch_ids) if (!branchOptions.some((o) => o.value === id)) branchOptions.push({ value: id, label: `Branch #${id}` });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onSubmit(form);
    } catch (err) {
      setError(apiErrorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-xl bg-gray-50 p-3" aria-label={submitLabel}>
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-36 flex-1 text-xs font-medium text-gray-700">
          Name
          <input className={`${inputClass} mt-1`} value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Sales manager" maxLength={100} required />
        </label>
        <label className="min-w-36 flex-1 text-xs font-medium text-gray-700">
          WhatsApp number
          <input className={`${inputClass} mt-1`} value={form.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="98450 12345" inputMode="tel" required />
        </label>
        <label className="min-w-36 text-xs font-medium text-gray-700">
          Owner
          <select
            className={`${inputClass} mt-1`}
            value={form.owner}
            onChange={(e) => set({ owner: e.target.value, ...(alertsTouched ? {} : { alerts: defaultAlerts(e.target.value) }) })}
          >
            <OwnerOptions vendors={vendors} />
            {/* An owner not in the vendors list (e.g. it couldn't be read) stays choosable */}
            {form.owner.startsWith("vendor:") && !vendors.some((v) => `vendor:${v.vendor_id}` === form.owner) && (
              <option value={form.owner}>Vendor #{form.owner.slice(7)}</option>
            )}
          </select>
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <span className="text-xs font-medium text-gray-700">Branches</span>
        <label className="flex items-center gap-1.5 text-sm text-gray-700">
          <input type="radio" name="branches" checked={form.all_branches} onChange={() => set({ all_branches: true })} /> All
        </label>
        <label className="flex items-center gap-1.5 text-sm text-gray-700">
          <input type="radio" name="branches" checked={!form.all_branches} onChange={() => set({ all_branches: false })} /> Chosen
        </label>
        {!form.all_branches && (
          <MultiSelect label="Branches" options={branchOptions} value={form.branch_ids} onChange={(v) => set({ branch_ids: v })} anyLabel="Choose branches" />
        )}
        <label className="ml-auto flex items-center gap-1.5 text-sm text-gray-700">
          <input type="checkbox" checked={form.is_active} onChange={(e) => set({ is_active: e.target.checked })} className="h-4 w-4 rounded border-gray-300" /> Active
        </label>
      </div>

      <fieldset className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
        <legend className="mb-1 text-xs font-medium text-gray-700">Alerts</legend>
        {alertTypesFor(form.owner).map((a) => {
          const block = toggleBlock(templates[a.key]);
          return (
            <label key={a.key} className="flex items-center gap-1.5 text-sm text-gray-700" title={block ?? undefined}>
              <input
                type="checkbox"
                checked={Boolean(form.alerts[a.key])}
                onChange={(e) => {
                  setAlertsTouched(true);
                  set({ alerts: { ...form.alerts, [a.key]: e.target.checked } });
                }}
                className="h-4 w-4 rounded border-gray-300"
              />
              {a.label}
              {block && <span className="text-[11px] text-gray-400">(template off)</span>}
            </label>
          );
        })}
      </fieldset>

      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        {error && <p role="alert" className="mr-auto text-sm text-red-600">{error}</p>}
        {onCancel && <button type="button" onClick={onCancel} className="min-h-10 rounded-xl px-3 text-sm text-gray-600 hover:bg-gray-100">Cancel</button>}
        <button type="submit" disabled={busy} className={primaryBtn}>{busy ? busyLabel : submitLabel}</button>
      </div>
    </form>
  );
}

// Vendors and Dhruva: "Pause Dhruva" and "Pause vendor" per vendor (with a confirm). Paused: none of
// its contacts gets any alert; their toggles are kept; KOC contacts still get its alerts.
//   vendors: GET /vendors; dhruva: GET /dhruva ({ paused, contacts, active_contacts }, null while loading)
//   onPause(vendor, paused), onPauseDhruva(paused): the API's promise
export function VendorPauses({ vendors, error, dhruva = null, dhruvaError = "", canEdit, onPause, onPauseDhruva }) {
  const [busy, setBusy] = useState({});
  const [rowError, setRowError] = useState(null); // { id, text }
  async function toggle(row) {
    const next = !row.paused;
    const question = next
      ? `Pause ${row.name}? None of its contacts will get any WhatsApp alert (their toggles are kept); KOC contacts still get ${row.name}’s alerts. Alerts missed meanwhile are not sent later.`
      : `Unpause ${row.name}? Its contacts get alerts again, with their toggles as they are.`;
    if (!window.confirm(question)) return;
    setBusy((b) => ({ ...b, [row.id]: true }));
    setRowError(null);
    try {
      await row.pause(next);
    } catch (err) {
      setRowError({ id: row.id, text: apiErrorText(err) });
    } finally {
      setBusy((b) => ({ ...b, [row.id]: false }));
    }
  }
  const rows = [
    ...(dhruva
      ? [{ id: "dhruva", name: "Dhruva", switchText: "Pause Dhruva", ...dhruva, pause: (paused) => onPauseDhruva(paused) }]
      : []),
    ...(vendors ?? []).map((v) => ({
      id: `vendor:${v.vendor_id}`,
      name: v.vendor_name,
      switchText: "Pause vendor",
      inactive: v.vendor_active === false,
      paused: v.paused,
      contacts: v.contacts,
      active_contacts: v.active_contacts,
      pause: (paused) => onPause(v, paused),
    })),
  ];
  return (
    <section className="mt-4 rounded-2xl bg-white ring-1 ring-gray-100 shadow-sm shadow-gray-200/60" aria-label="Vendors">
      <div className="px-4 pt-4 sm:px-6 sm:pt-5">
        <h2 className="text-base font-semibold text-gray-900">Vendors and Dhruva</h2>
        <p className="mt-0.5 text-sm text-gray-500">Pause Dhruva or a vendor to stop every alert to its contacts at once.</p>
      </div>
      <div className="px-4 pb-5 pt-3 sm:px-6">
        {dhruvaError && <p role="alert" className="text-sm text-red-600">Couldn’t load Dhruva’s settings: {dhruvaError}</p>}
        {error && <p role="alert" className="text-sm text-red-600">Couldn’t load the vendors: {error}</p>}
        {vendors === null && !error && <p className="text-sm text-gray-500">Loading…</p>}
        {vendors && vendors.length === 0 && <p className="text-sm text-gray-500">No vendors.</p>}
        {rows.length > 0 && (
          <ul className={`divide-y divide-gray-100 rounded-xl ring-1 ring-gray-100 ${error || dhruvaError || vendors === null || vendors?.length === 0 ? "mt-2" : ""}`}>
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 sm:px-4">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-gray-900">
                    {r.name}
                    {r.inactive && <span className="ml-2 text-[11px] font-normal text-gray-400">inactive</span>}
                  </p>
                  <p className="text-xs text-gray-500">
                    {r.paused ? "Paused: its contacts get no alerts" : `${Number(r.active_contacts ?? 0)} of ${Number(r.contacts ?? 0)} contacts active`}
                  </p>
                </div>
                <span className="flex items-center gap-2 text-xs font-medium text-gray-600">
                  {r.switchText}
                  <Switch checked={Boolean(r.paused)} disabled={!canEdit || busy[r.id]} onChange={() => toggle(r)} label={`Pause ${r.name}`} />
                </span>
                {rowError?.id === r.id && <ErrorText className="w-full">{rowError.text}</ErrorText>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
