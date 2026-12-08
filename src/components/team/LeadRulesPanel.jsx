import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, X } from "lucide-react";
import Drawer, { Alert, fieldCls, primaryBtn, secondaryBtn } from "../crmLeads/Drawer.jsx";
import Modal, { modalCancelBtn, modalDangerBtn, modalPrimaryBtn } from "../shared/Modal.jsx";
import {
  createBranchVendorRule,
  createPartnerRule,
  endBranchVendorRule,
  endPartnerRule,
  getAssignmentRulesLog,
  getVendorAssignmentRules,
  removeServiceCondition,
  setServiceCondition,
  updateBranchVendorRule,
  updatePartnerRule,
} from "../../api/assignmentRules.js";
import { listBranches } from "../../api/branches.js";
import { getSpinFilterOptions } from "../../api/spinLeads.js";
import { apiErrorText } from "../../api/errors.js";
import {
  ALL_TEXT,
  PAUSED_TEXT,
  STATUS_CLASSES,
  activeVendors,
  addKeyword,
  branchRuleChanges,
  branchRuleForm,
  conditionSave,
  conditionState,
  conditionText,
  fromText,
  keywordSuggestions,
  logEntryText,
  newBranchRuleBody,
  newRuleBody,
  nowInputValue,
  ruleChanges,
  ruleForm,
  sameKeywords,
  sortBranchRules,
  sortRules,
  statusLabel,
  timeText,
  toText,
} from "./leadRules.js";

// One vendor's lead rules (docs/API_REFERENCE.md section 22), opened from the Vendors section of
// the Team page: the services it takes (branch / area spin leads), its partner rules, its branches
// (branch vendor rules: which branches' spin leads it gets, by received date) and the change
// history. Admins edit; view-only logins read (canEdit false). Inactive vendors can't get new rules
// or conditions (the API answers 422), so those controls are off. API errors (409 overlap, 422
// validation) are shown as returned. Every time is India time.

const LOG_PAGE_SIZE = 10;
const chipBtn = "inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium ring-1 transition disabled:opacity-60";

function Section({ title, description, children, actions }) {
  return (
    <section className="rounded-2xl bg-white p-4 ring-1 ring-gray-100 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
          {description && <p className="mt-0.5 text-xs text-gray-500">{description}</p>}
        </div>
        {actions}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Confirm({ title, children, confirmLabel, danger, busy, error, onConfirm, onCancel }) {
  return (
    <Modal
      title={title}
      role="alertdialog"
      size="sm:max-w-sm"
      onClose={onCancel}
      footer={
        <>
          <button type="button" onClick={onCancel} className={modalCancelBtn}>Cancel</button>
          <button type="button" onClick={onConfirm} disabled={busy} className={danger ? modalDangerBtn : modalPrimaryBtn}>
            {busy ? "Saving…" : confirmLabel}
          </button>
        </>
      }
    >
      <div className="text-sm text-gray-600">{children}</div>
      {error && <div className="mt-3"><Alert>{error}</Alert></div>}
    </Modal>
  );
}

// Keyword input with the Spin "Other wedding services" values as suggestions
function KeywordInput({ id, value, onChange, onEnter, suggestions, disabled, placeholder, label }) {
  return (
    <>
      <input
        id={id}
        list={`${id}-suggestions`}
        value={value}
        disabled={disabled}
        maxLength={200}
        placeholder={placeholder}
        aria-label={label}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && onEnter) {
            e.preventDefault();
            onEnter();
          }
        }}
        className={fieldCls}
      />
      <datalist id={`${id}-suggestions`}>
        {suggestions.map((s) => <option key={s} value={s} />)}
      </datalist>
    </>
  );
}

// ── Services it takes (service condition) ──
function ServicesBlock({ vendor, condition, editable, suggestions, onSaved }) {
  const state = conditionState(condition);
  const saved = state === "keywords" ? condition.keywords : [];
  const [chips, setChips] = useState(saved);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(null); // "remove" | "pause" | "resume"
  // (The parent keys this block by the saved keywords, so a fresh answer starts it over.)

  const paused = state === "paused";
  const plan = conditionSave(chips);
  const unchanged = plan.action === "remove" ? state === "all" : state === "keywords" && sameKeywords(chips, saved);

  async function run(action) {
    setBusy(true);
    setError("");
    try {
      if (action === "set") await setServiceCondition(vendor.id, plan.keywords);
      else if (action === "pause") await setServiceCondition(vendor.id, []);
      else await removeServiceCondition(vendor.id);
      setConfirm(null);
      await onSaved();
    } catch (err) {
      setError(apiErrorText(err));
    } finally {
      setBusy(false);
    }
  }

  function save() {
    if (plan.action === "set") return run("set");
    setConfirm("remove"); // no chips: the condition goes, the vendor takes every Spin lead
  }

  function add() {
    setChips((l) => addKeyword(l, text));
    setText("");
  }

  return (
    <Section
      title="Services it takes"
      description="Branch and area Spin leads go to this vendor only when one of the lead's services names a keyword. No keywords: it takes every Spin lead."
    >
      <p className={`rounded-xl px-3 py-2 text-sm ring-1 ${paused ? "bg-amber-50 text-amber-900 ring-amber-200" : "bg-gray-50 text-gray-700 ring-gray-100"}`}>
        {conditionText(condition)}
        {condition?.source === "settings" && <span className="ml-1 text-xs text-gray-500">(from the old settings)</span>}
      </p>

      {editable && (
        <label className="mt-3 flex items-start gap-2 text-sm text-gray-800">
          <input
            type="checkbox"
            checked={paused}
            disabled={busy}
            onChange={() => setConfirm(paused ? "resume" : "pause")}
            className="mt-0.5 h-4 w-4 rounded border-gray-300 text-brand-700"
          />
          <span>
            <span className="font-medium">Pause automatic Spin leads</span>
            <span className="block text-xs text-gray-500">Partner rules and leads assigned by hand still reach it.</span>
          </span>
        </label>
      )}

      {!paused && (
        <div className="mt-3">
          <div className="flex flex-wrap gap-1.5">
            {chips.length === 0 && <span className="text-xs text-gray-500">No keywords · {ALL_TEXT.toLowerCase()}</span>}
            {chips.map((c) => (
              <span key={c.toLowerCase()} className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-1 pl-3 pr-1 text-xs font-medium text-brand-800 ring-1 ring-brand-100">
                {c}
                {editable && (
                  <button type="button" onClick={() => setChips((l) => l.filter((x) => x !== c))} aria-label={`Remove ${c}`} className="rounded-full p-0.5 hover:bg-brand-100">
                    <X size={12} />
                  </button>
                )}
              </span>
            ))}
          </div>
          {editable && (
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <div className="flex-1">
                <KeywordInput id={`svc-${vendor.id}`} label="Add a service keyword" value={text} onChange={setText} onEnter={add} suggestions={suggestions} placeholder="e.g. photography" />
              </div>
              <button type="button" onClick={add} disabled={!text.trim()} className={`${chipBtn} text-gray-700 ring-gray-200 hover:bg-gray-50`}>
                <Plus size={13} /> Add
              </button>
            </div>
          )}
          {editable && (
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              {state === "keywords" && (
                <button type="button" onClick={() => setConfirm("remove")} disabled={busy} className={`${chipBtn} text-red-700 ring-red-200 hover:bg-red-50`}>
                  Remove condition
                </button>
              )}
              <button type="button" onClick={save} disabled={busy || unchanged} className={primaryBtn}>
                {busy && !confirm ? "Saving…" : "Save services"}
              </button>
            </div>
          )}
        </div>
      )}
      {error && !confirm && <div className="mt-3"><Alert>{error}</Alert></div>}

      {confirm === "remove" && (
        <Confirm
          title={`Remove ${vendor.name}'s condition?`}
          confirmLabel="Remove condition"
          danger
          busy={busy}
          error={error}
          onConfirm={() => run("remove")}
          onCancel={() => { setConfirm(null); setError(""); }}
        >
          {ALL_TEXT}: every Spin lead its branch and area rules give it, whatever the services.
        </Confirm>
      )}
      {confirm === "pause" && (
        <Confirm
          title={`Pause automatic Spin leads for ${vendor.name}?`}
          confirmLabel="Pause"
          danger
          busy={busy}
          error={error}
          onConfirm={() => run("pause")}
          onCancel={() => { setConfirm(null); setError(""); }}
        >
          {PAUSED_TEXT}. Branch and area rules stop giving it Spin leads (no other vendor takes them instead) until you resume. Partner rules and manual choices still apply.
        </Confirm>
      )}
      {confirm === "resume" && (
        <Confirm
          title={`Resume automatic Spin leads for ${vendor.name}?`}
          confirmLabel="Resume"
          busy={busy}
          error={error}
          onConfirm={() => run("remove")}
          onCancel={() => { setConfirm(null); setError(""); }}
        >
          It takes every Spin lead its branch and area rules give it. Add keywords afterwards to limit it.
        </Confirm>
      )}
    </Section>
  );
}

// ── Partner rule form (add or edit) ──
function RuleForm({ vendor, vendors, rule, suggestions, onSaved, onCancel }) {
  const editing = Boolean(rule);
  const [form, setForm] = useState(() =>
    editing ? ruleForm(rule) : { keyword: "", vendor_id: String(vendor.id), active_from: nowInputValue(), active_to: "" },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setError("");
  };
  // Active vendors only, by id; an edited rule's own (now inactive) vendor stays visible
  const choices = activeVendors(vendors);
  const own = vendors.find((v) => String(v.id) === form.vendor_id);
  const options = own && !choices.includes(own) ? [own, ...choices] : choices;

  async function submit(e) {
    e.preventDefault();
    if (!form.keyword.trim()) return setError("Enter a keyword.");
    setBusy(true);
    setError("");
    try {
      if (editing) {
        const changes = ruleChanges(rule, form);
        if (Object.keys(changes).length) await updatePartnerRule(rule.id, changes);
      } else {
        await createPartnerRule(newRuleBody(form, vendor.id));
      }
      await onSaved();
    } catch (err) {
      setError(apiErrorText(err));
      setBusy(false);
    }
  }

  const id = editing ? `rule-${rule.id}` : `new-rule-${vendor.id}`;
  return (
    <Modal
      title={editing ? `Edit rule · ${rule.keyword}` : `Add partner rule · ${vendor.name}`}
      onClose={onCancel}
      footer={
        <>
          <button type="button" onClick={onCancel} className={modalCancelBtn}>Cancel</button>
          <button type="submit" form={id} disabled={busy} className={modalPrimaryBtn}>{busy ? "Saving…" : editing ? "Save" : "Add rule"}</button>
        </>
      }
    >
      <form id={id} onSubmit={submit} noValidate className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-gray-600">Keyword (in the lead's Other wedding services)</span>
          <KeywordInput id={`${id}-keyword`} label="Keyword" value={form.keyword} onChange={(v) => set("keyword", v)} suggestions={suggestions} placeholder="e.g. Wedding Gifts & Return Gifts" />
        </label>
        {editing && (
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-gray-600">Vendor</span>
            <select value={form.vendor_id} onChange={(e) => set("vendor_id", e.target.value)} className={fieldCls}>
              {options.map((v) => (
                <option key={v.id} value={String(v.id)} disabled={v.is_active === false}>
                  {v.name}{v.is_active === false ? " (inactive)" : ""}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-gray-600">From (India time)</span>
            <input type="datetime-local" value={form.active_from} onChange={(e) => set("active_from", e.target.value)} className={fieldCls} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-gray-600">To (optional, India time)</span>
            <input type="datetime-local" value={form.active_to} onChange={(e) => set("active_to", e.target.value)} className={fieldCls} />
            <span className="mt-1 block text-[11px] text-gray-500">{form.active_to ? "Leads received from this moment are not matched." : "No end."}</span>
          </label>
        </div>
        <p className="text-xs text-gray-500">
          A spin lead received in these dates whose Other wedding services contains the keyword (any case) also goes to this vendor, next to its main vendor.
        </p>
        {error && <Alert>{error}</Alert>}
      </form>
    </Modal>
  );
}

// ── Branch rule form (add or edit) ──
function BranchRuleForm({ vendor, vendors, branches, rule, onSaved, onCancel }) {
  const editing = Boolean(rule);
  const [form, setForm] = useState(() => branchRuleForm(rule, vendor.id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    setError("");
  };
  const choices = activeVendors(vendors);
  const own = vendors.find((v) => String(v.id) === form.vendor_id);
  const vendorOptions = own && !choices.includes(own) ? [own, ...choices] : choices;
  const branchOptions = [...branches].sort((a, b) => String(a.name).localeCompare(String(b.name)));

  async function submit(e) {
    e.preventDefault();
    if (!editing && !form.branch_id) return setError("Choose a branch.");
    setBusy(true);
    setError("");
    try {
      if (editing) {
        const changes = branchRuleChanges(rule, form);
        if (Object.keys(changes).length) await updateBranchVendorRule(rule.id, changes);
      } else {
        await createBranchVendorRule(newBranchRuleBody(form));
      }
      await onSaved();
    } catch (err) {
      setError(apiErrorText(err));
      setBusy(false);
    }
  }

  const id = editing ? `branch-rule-${rule.id}` : `new-branch-rule-${vendor.id}`;
  return (
    <Modal
      title={editing ? `Edit branch rule · ${rule.branch_name}` : `Add branch · ${vendor.name}`}
      onClose={onCancel}
      footer={
        <>
          <button type="button" onClick={onCancel} className={modalCancelBtn}>Cancel</button>
          <button type="submit" form={id} disabled={busy} className={modalPrimaryBtn}>{busy ? "Saving…" : editing ? "Save" : "Add rule"}</button>
        </>
      }
    >
      <form id={id} onSubmit={submit} noValidate className="space-y-4">
        {editing ? (
          <p className="text-sm text-gray-700">
            Branch: <span className="font-medium text-gray-900">{rule.branch_name}</span>
            <span className="block text-[11px] text-gray-500">The branch can’t change: end this rule and add another.</span>
          </p>
        ) : (
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-gray-600">Branch</span>
            <select value={form.branch_id} onChange={(e) => set("branch_id", e.target.value)} className={fieldCls}>
              <option value="">Choose a branch…</option>
              {branchOptions.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.name}{b.city ? ` · ${b.city}` : ""}{b.is_active === false ? " (inactive)" : ""}
                </option>
              ))}
            </select>
          </label>
        )}
        {editing && (
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-gray-600">Vendor</span>
            <select value={form.vendor_id} onChange={(e) => set("vendor_id", e.target.value)} className={fieldCls}>
              {vendorOptions.map((v) => (
                <option key={v.id} value={String(v.id)} disabled={v.is_active === false}>
                  {v.name}{v.is_active === false ? " (inactive)" : ""}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-gray-600">From (India time)</span>
              <input type="datetime-local" value={form.from_beginning ? "" : form.active_from} disabled={form.from_beginning} onChange={(e) => set("active_from", e.target.value)} className={fieldCls} />
            </label>
            <label className="mt-1.5 flex items-center gap-2 text-xs text-gray-600">
              <input type="checkbox" checked={form.from_beginning} onChange={(e) => set("from_beginning", e.target.checked)} />
              From the beginning
            </label>
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-gray-600">To (optional, India time)</span>
            <input type="datetime-local" value={form.active_to} onChange={(e) => set("active_to", e.target.value)} className={fieldCls} />
            <span className="mt-1 block text-[11px] text-gray-500">{form.active_to ? "Leads received from this moment are not covered." : "No end."}</span>
          </label>
        </div>
        <p className="text-xs text-gray-500">
          Spin leads from this branch received in these dates go to this vendor. One rule per branch at any time: to change a branch’s vendor from a date, end or shorten its current rule first (or change it on the Branches page, from now).
        </p>
        {error && <Alert>{error}</Alert>}
      </form>
    </Modal>
  );
}

// ── Branches (this vendor's branch vendor rules) ──
export function BranchRulesBlock({ rules, editable, canEdit, active, onAdd, onEdit, onEnd }) {
  return (
    <Section
      title="Branches"
      description="Spin leads from these branches, received in the rule’s dates, go to this vendor (India time)."
      actions={
        editable && (
          <button type="button" onClick={onAdd} className={`${chipBtn} bg-gray-900 text-white ring-gray-900 hover:bg-gray-700`}>
            <Plus size={13} /> Add branch
          </button>
        )
      }
    >
      {rules.length === 0 ? (
        <p className="text-sm text-gray-500">No branch rules.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-xs text-gray-500">
              <tr>
                <th className="py-2 pr-3 font-medium">Branch</th>
                <th className="py-2 pr-3 font-medium">From</th>
                <th className="py-2 pr-3 font-medium">To</th>
                <th className="py-2 pr-3 font-medium">Status</th>
                {canEdit && <th className="py-2 font-medium" aria-label="Actions" />}
              </tr>
            </thead>
            <tbody>
              {rules.map((r) => (
                <tr key={r.id} className="border-t border-gray-100 align-top">
                  <td className="py-2 pr-3 font-medium text-gray-900">{r.branch_name ?? `Branch #${r.branch_id}`}</td>
                  <td className="whitespace-nowrap py-2 pr-3 text-gray-700">{fromText(r.active_from)}</td>
                  <td className="whitespace-nowrap py-2 pr-3 text-gray-700">{toText(r.active_to)}</td>
                  <td className="py-2 pr-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${STATUS_CLASSES[r.status] ?? STATUS_CLASSES.ended}`}>{statusLabel(r.status)}</span>
                  </td>
                  {canEdit && (
                    <td className="py-1">
                      <div className="flex justify-end gap-2">
                        {active && (
                          <button type="button" onClick={() => onEdit(r)} aria-label={`Edit branch rule ${r.branch_name}`} className={`${chipBtn} text-gray-700 ring-gray-200 hover:bg-gray-50`}>
                            <Pencil size={12} /> Edit
                          </button>
                        )}
                        {r.status !== "ended" && (
                          <button type="button" onClick={() => onEnd(r)} aria-label={`End branch rule ${r.branch_name}`} className={`${chipBtn} text-red-700 ring-red-200 hover:bg-red-50`}>
                            End
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

// ── Change history ──
function History({ vendorId, reloadKey, vendorName }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    setError("");
    getAssignmentRulesLog({ vendorId, page, pageSize: LOG_PAGE_SIZE })
      .then((d) => live && setData(d))
      .catch((err) => live && setError(apiErrorText(err)));
    return () => {
      live = false;
    };
  }, [vendorId, page, reloadKey]);
  const items = data?.items ?? [];
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / LOG_PAGE_SIZE));
  return (
    <Section title="Change history" description="Every change to this vendor's rules, newest first.">
      {error && <Alert>{error}</Alert>}
      {!error && data === null && <p className="text-sm text-gray-500">Loading…</p>}
      {data !== null && items.length === 0 && <p className="text-sm text-gray-500">No changes yet.</p>}
      <ol className="space-y-2">
        {items.map((e) => {
          const t = logEntryText(e, vendorName);
          return (
            <li key={e.id} className="rounded-xl bg-gray-50 px-3 py-2 text-sm ring-1 ring-gray-100">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-medium text-gray-900">{t.title}</span>
                <span className="text-xs text-gray-500">{e.actor_name || "—"} · {timeText(e.created_at)}</span>
              </div>
              {(t.before || t.after) && (
                <p className="mt-0.5 text-xs text-gray-600">
                  {t.before && <span className="line-through decoration-gray-400">{t.before}</span>}
                  {t.before && t.after && " → "}
                  {t.after}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      {pages > 1 && (
        <div className="mt-3 flex items-center justify-end gap-2 text-xs text-gray-600">
          <button type="button" onClick={() => setPage((p) => p - 1)} disabled={page <= 1} className={secondaryBtn}>Newer</button>
          <span>Page {page} of {pages}</span>
          <button type="button" onClick={() => setPage((p) => p + 1)} disabled={page >= pages} className={secondaryBtn}>Older</button>
        </div>
      )}
    </Section>
  );
}

export default function LeadRulesPanel({ vendor, vendors, canEdit, onClose, onChanged }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [form, setForm] = useState(null); // { rule } | { rule: null } (add)
  const [ending, setEnding] = useState(null); // { kind: "partner" | "branch", rule }
  const [branchForm, setBranchForm] = useState(null); // { rule } | { rule: null } (add)
  const [branches, setBranches] = useState(() => listBranches.peek()?.branches ?? []);
  const [endBusy, setEndBusy] = useState(false);
  const [endError, setEndError] = useState("");
  const [logKey, setLogKey] = useState(0);
  const active = vendor.is_active !== false;
  const editable = canEdit && active;

  const load = useCallback(async () => {
    setError("");
    try {
      setData(await getVendorAssignmentRules(vendor.id));
    } catch (err) {
      setError(apiErrorText(err));
    }
  }, [vendor.id]);

  useEffect(() => {
    load();
  }, [load]);

  // Branch names for the Add branch form
  useEffect(() => {
    if (!canEdit) return;
    listBranches()
      .then((d) => setBranches(d?.branches ?? []))
      .catch(() => {});
  }, [canEdit]);

  useEffect(() => {
    if (!canEdit) return;
    getSpinFilterOptions()
      .then((o) => setSuggestions(keywordSuggestions(o?.other_services)))
      .catch(() => {});
  }, [canEdit]);

  const saved = async () => {
    setForm(null);
    setBranchForm(null);
    await load();
    setLogKey((k) => k + 1);
    onChanged?.();
  };

  async function end() {
    setEndBusy(true);
    setEndError("");
    try {
      await (ending.kind === "branch" ? endBranchVendorRule(ending.rule.id) : endPartnerRule(ending.rule.id));
      setEnding(null);
      await saved();
    } catch (err) {
      setEndError(apiErrorText(err));
    } finally {
      setEndBusy(false);
    }
  }

  const sc = data?.service_conditions;
  const condition = Array.isArray(sc) ? (sc.find((c) => String(c.vendor_id) === String(vendor.id)) ?? null) : (sc ?? null);
  const rules = sortRules((data?.partner_rules ?? []).filter((r) => String(r.vendor_id) === String(vendor.id)));
  const fallback = data?.fallback ?? {};
  const branchRules = sortBranchRules((data?.branch_vendor_rules ?? []).filter((r) => String(r.vendor_id) === String(vendor.id)));
  const vendorName = (id) => vendors.find((v) => String(v.id) === String(id))?.name;

  return (
    <Drawer kicker="Lead rules" title={vendor.name} onClose={onClose} wide>
      <div className="space-y-5">
        {!active && (
          <Alert kind="warning">This vendor is inactive: it gets no automatic leads, and rules can only be ended or read until it is activated.</Alert>
        )}
        {!canEdit && <p className="text-xs text-gray-500">View only: you can read these rules but not change them.</p>}
        {(fallback.partner_rules || fallback.service_conditions) && (
          <p className="rounded-xl bg-gray-50 px-3 py-2 text-xs text-gray-600 ring-1 ring-gray-100">
            No {fallback.partner_rules && fallback.service_conditions ? "rules" : fallback.partner_rules ? "partner rules" : "service conditions"} have been saved yet, so the old settings apply. The first change copies them in.
          </p>
        )}
        {error && <Alert>{error}</Alert>}
        {data === null && !error && <p className="text-sm text-gray-500">Loading…</p>}

        {data !== null && (
          <>
            <ServicesBlock key={JSON.stringify(condition?.keywords ?? null)} vendor={vendor} condition={condition} editable={editable} suggestions={suggestions} onSaved={saved} />

            <Section
              title="Partner rules"
              description="Spin leads whose Other wedding services contain the keyword, received in the rule's dates, also go to this vendor."
              actions={
                editable && (
                  <button type="button" onClick={() => setForm({ rule: null })} className={`${chipBtn} bg-gray-900 text-white ring-gray-900 hover:bg-gray-700`}>
                    <Plus size={13} /> Add rule
                  </button>
                )
              }
            >
              {rules.length === 0 ? (
                <p className="text-sm text-gray-500">No partner rules.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead className="text-xs text-gray-500">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Keyword</th>
                        <th className="py-2 pr-3 font-medium">From</th>
                        <th className="py-2 pr-3 font-medium">To</th>
                        <th className="py-2 pr-3 font-medium">Status</th>
                        {canEdit && <th className="py-2 font-medium" aria-label="Actions" />}
                      </tr>
                    </thead>
                    <tbody>
                      {rules.map((r) => (
                        <tr key={r.id} className="border-t border-gray-100 align-top">
                          <td className="py-2 pr-3 font-medium text-gray-900">{r.keyword}</td>
                          <td className="whitespace-nowrap py-2 pr-3 text-gray-700">{timeText(r.active_from)}</td>
                          <td className="whitespace-nowrap py-2 pr-3 text-gray-700">{r.active_to ? timeText(r.active_to) : "No end"}</td>
                          <td className="py-2 pr-3">
                            <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${STATUS_CLASSES[r.status] ?? STATUS_CLASSES.ended}`}>{statusLabel(r.status)}</span>
                          </td>
                          {canEdit && (
                            <td className="py-1">
                              <div className="flex justify-end gap-2">
                                {active && (
                                  <button type="button" onClick={() => setForm({ rule: r })} aria-label={`Edit rule ${r.keyword}`} className={`${chipBtn} text-gray-700 ring-gray-200 hover:bg-gray-50`}>
                                    <Pencil size={12} /> Edit
                                  </button>
                                )}
                                {r.status !== "ended" && (
                                  <button type="button" onClick={() => { setEnding({ kind: "partner", rule: r }); setEndError(""); }} className={`${chipBtn} text-red-700 ring-red-200 hover:bg-red-50`}>
                                    End
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>

            <BranchRulesBlock
              rules={branchRules}
              editable={editable}
              canEdit={canEdit}
              active={active}
              onAdd={() => setBranchForm({ rule: null })}
              onEdit={(r) => setBranchForm({ rule: r })}
              onEnd={(r) => {
                setEnding({ kind: "branch", rule: r });
                setEndError("");
              }}
            />
          </>
        )}

        <History vendorId={vendor.id} reloadKey={logKey} vendorName={vendorName} />
      </div>

      {form && (
        <RuleForm vendor={vendor} vendors={vendors} rule={form.rule} suggestions={suggestions} onSaved={saved} onCancel={() => setForm(null)} />
      )}
      {branchForm && (
        <BranchRuleForm vendor={vendor} vendors={vendors} branches={branches} rule={branchForm.rule} onSaved={saved} onCancel={() => setBranchForm(null)} />
      )}
      {ending?.kind === "branch" && (
        <Confirm
          title={`End the ${ending.rule.branch_name} rule?`}
          confirmLabel="End rule"
          danger
          busy={endBusy}
          error={endError}
          onConfirm={end}
          onCancel={() => setEnding(null)}
        >
          {ending.rule.status === "upcoming"
            ? "It hasn’t started yet, so it will never apply."
            : `It stops now. Leads received before now keep ${vendor.name}; leads received from now on that no rule covers get the branch’s Branches page vendor, else the area rules.`}
        </Confirm>
      )}
      {ending?.kind === "partner" && (
        <Confirm
          title={`End the rule "${ending.rule.keyword}"?`}
          confirmLabel="End rule"
          danger
          busy={endBusy}
          error={endError}
          onConfirm={end}
          onCancel={() => setEnding(null)}
        >
          {ending.rule.status === "upcoming"
            ? "It hasn't started yet, so it will never apply."
            : "It stops now. Leads received before now keep this vendor; edit the dates to take it off older leads."}
        </Confirm>
      )}
    </Drawer>
  );
}
