import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { ListChecks, Pencil, Plus, X } from "lucide-react";
import Modal, { modalCancelBtn, modalDangerBtn, modalPrimaryBtn } from "../shared/Modal.jsx";
import { SkeletonRows } from "../shared/Skeleton.jsx";
import { createVendor, listVendors, updateVendor } from "../../api/vendors.js";
import { apiErrorText } from "../../api/errors.js";
import { listOrNull } from "../../pages/teamUtils.js";
import { getAssignmentRules } from "../../api/assignmentRules.js";
import { STATUS_CLASSES, branchRuleSummary, currentRules, fromText, statusLabel, timeText } from "./leadRules.js";

// The lead rules drawer loads when first opened
const LeadRulesPanel = lazy(() => import("./LeadRulesPanel.jsx"));

// Vendors (admin only; docs/API_REFERENCE.md sections 5 and 12), the second section of the Team
// page (it used to be its own page, /vendors, which now opens Team): every vendor, active and
// inactive, with lead_count (KOC → Vendors leads assigned to it now) and vtk_lead_count (its
// Vendor → KOC leads). Add, rename, activate / deactivate. API errors (409, 400, 422) as returned.
// onChanged: after any change, so the members table's vendor pickers stay current.
// Lead rules (docs section 22): "All lead rules" (active and upcoming partner rules, and the branch
// rules: each branch's vendor now and its next scheduled change) at the top and a "Lead rules"
// drawer per vendor. canEdit false (view-only logins): everything read-only.

const inputClass =
  "w-full min-h-11 rounded-full border border-gray-200 bg-white px-4 py-2.5 text-sm outline-none transition placeholder:text-gray-400 focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20";
const count = (n) => Number(n ?? 0).toLocaleString("en-IN");
const rowBtn = "inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-xs font-medium ring-1 transition";
const ALL = { includeInactive: true };

function ErrorText({ children }) {
  if (!children) return null;
  return (
    <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700 ring-1 ring-red-200">
      {children}
    </p>
  );
}

function RenameDialog({ vendor, onSaved, onCancel }) {
  const [name, setName] = useState(vendor.name ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return setError("Enter a name.");
    if (clean === vendor.name) return onCancel();
    setBusy(true);
    setError("");
    try {
      await updateVendor(vendor.id, { name: clean });
      await onSaved();
    } catch (err) {
      setError(apiErrorText(err));
      setBusy(false);
    }
  }

  return (
    <Modal
      title={`Rename ${vendor.name}`}
      onClose={onCancel}
      footer={
        <>
          <button type="button" onClick={onCancel} className={modalCancelBtn}>Cancel</button>
          <button type="submit" form="rename-vendor" disabled={busy} className={modalPrimaryBtn}>{busy ? "Saving…" : "Save"}</button>
        </>
      }
    >
      <form id="rename-vendor" onSubmit={submit} noValidate>
        <label className="block">
          <span className="mb-1 block px-1 text-xs font-medium text-gray-600">Vendor name</span>
          <input value={name} onChange={(e) => { setName(e.target.value); setError(""); }} autoComplete="off" className={inputClass} />
        </label>
        <ErrorText>{error}</ErrorText>
      </form>
    </Modal>
  );
}

function StatusDialog({ vendor, onSaved, onCancel }) {
  const deactivate = vendor.is_active !== false;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      await updateVendor(vendor.id, { is_active: !deactivate });
      await onSaved();
    } catch (err) {
      setError(apiErrorText(err));
      setBusy(false);
    }
  }

  return (
    <Modal
      title={`${deactivate ? "Deactivate" : "Activate"} ${vendor.name}?`}
      role="alertdialog"
      size="sm:max-w-sm"
      onClose={onCancel}
      footer={
        <>
          <button type="button" onClick={onCancel} className={modalCancelBtn}>Cancel</button>
          <button type="button" onClick={confirm} disabled={busy} className={deactivate ? modalDangerBtn : modalPrimaryBtn}>
            {busy ? "Saving…" : deactivate ? "Deactivate" : "Activate"}
          </button>
        </>
      }
    >
      <p className="text-sm text-gray-600">
        {deactivate
          ? "Leads already assigned to it by hand keep showing it. Automatic rules stop choosing it, and it can't be picked again until you activate it."
          : "It can be picked again for leads and logins, and automatic rules may choose it."}
      </p>
      <ErrorText>{error}</ErrorText>
    </Modal>
  );
}

// "All lead rules": active and upcoming partner rules, keyword → vendor, from, to
export function AllLeadRules({ rules, fallback, error }) {
  const list = currentRules(rules);
  return (
    <div className="mx-4 mt-5 rounded-2xl bg-gray-50 p-4 ring-1 ring-gray-100 sm:mx-6">
      <h3 className="text-sm font-semibold text-gray-900">All lead rules</h3>
      <p className="mt-0.5 text-xs text-gray-500">
        Partner rules now in force or starting later. Spin leads whose Other wedding services contain the keyword also go to the vendor. India time.
      </p>
      {fallback && <p className="mt-2 text-xs text-gray-500">No partner rules have been saved yet, so the old settings apply.</p>}
      {error ? (
        <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>
      ) : rules === null ? (
        <p className="mt-2 text-sm text-gray-500">Loading…</p>
      ) : list.length === 0 ? (
        <p className="mt-2 text-sm text-gray-500">No active or upcoming partner rules.</p>
      ) : (
        <ul className="mt-3 space-y-1.5">
          {list.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <span className="font-medium text-gray-900">{r.keyword}</span>
              <span className="text-gray-400">→</span>
              <span className="font-medium text-gray-900">{r.vendor_name}</span>
              <span className="text-xs text-gray-500">
                {timeText(r.active_from)} – {r.active_to ? timeText(r.active_to) : "no end"}
              </span>
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${STATUS_CLASSES[r.status]}`}>{statusLabel(r.status)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// "Branch rules": each branch with a rule in force or scheduled: its vendor now (since when) and
// the next scheduled change. Branches with no rule use their Branches page vendor, else the area rules.
export function BranchRulesSummary({ rules, fallback, error }) {
  const rows = branchRuleSummary(rules);
  return (
    <div className="mx-4 mt-3 rounded-2xl bg-gray-50 p-4 ring-1 ring-gray-100 sm:mx-6">
      <h3 className="text-sm font-semibold text-gray-900">Branch rules</h3>
      <p className="mt-0.5 text-xs text-gray-500">
        Which vendor gets each branch’s spin leads now, and the next scheduled change. Branches without a rule use their Branches page vendor, else the area rules. India time.
      </p>
      {fallback && <p className="mt-2 text-xs text-gray-500">No branch rules have been saved yet, so each branch’s Branches page vendor applies.</p>}
      {error ? (
        <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>
      ) : rules === null ? (
        <p className="mt-2 text-sm text-gray-500">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="mt-2 text-sm text-gray-500">No active or upcoming branch rules.</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="text-xs text-gray-500">
              <tr>
                <th className="py-1.5 pr-3 font-medium">Branch</th>
                <th className="py-1.5 pr-3 font-medium">Vendor now</th>
                <th className="py-1.5 font-medium">Next change</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.branch_id} className="border-t border-gray-200/70 align-top">
                  <td className="py-1.5 pr-3 font-medium text-gray-900">{r.branch_name ?? `Branch #${r.branch_id}`}</td>
                  <td className="py-1.5 pr-3">
                    {r.now ? (
                      <>
                        <span className="font-medium text-gray-900">{r.now.vendor_name}</span>
                        <span className="block text-xs text-gray-500">{r.now.active_from ? `Since ${timeText(r.now.active_from)}` : fromText(null)}</span>
                      </>
                    ) : (
                      <span className="text-xs text-gray-500">No rule now (Branches page vendor)</span>
                    )}
                  </td>
                  <td className="py-1.5">
                    {r.next ? (
                      <>
                        <span className="font-medium text-gray-900">{r.next.vendor_name}</span>
                        <span className="block text-xs text-gray-500">{`From ${timeText(r.next.active_from)}`}</span>
                      </>
                    ) : (
                      <span className="text-xs text-gray-400">None scheduled</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function VendorsSection({ onChanged, canEdit = true }) {
  // The last answer shows at once; a fresh one replaces it
  const [vendors, setVendors] = useState(() => listOrNull(listVendors.peek(ALL)));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [renaming, setRenaming] = useState(null);
  const [toggling, setToggling] = useState(null);
  const [rulesFor, setRulesFor] = useState(null); // vendor whose lead rules are open
  const [rules, setRules] = useState({ list: null, fallback: false, error: "", branch: null, branchFallback: false });

  const loadRules = useCallback(async () => {
    try {
      const all = await getAssignmentRules();
      setRules({
        list: all?.partner_rules ?? [],
        fallback: Boolean(all?.fallback?.partner_rules),
        error: "",
        branch: all?.branch_vendor_rules ?? [],
        branchFallback: Boolean(all?.fallback?.branch_vendor_rules),
      });
    } catch (err) {
      setRules({ list: [], fallback: false, error: apiErrorText(err), branch: [], branchFallback: false });
    }
  }, []);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const list = await listVendors(ALL);
      setVendors(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(apiErrorText(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const changed = async () => {
    await load();
    onChanged?.();
  };

  async function add(e) {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return setFormError("Enter a name.");
    setSaving(true);
    setFormError("");
    try {
      await createVendor({ name: clean });
      setName("");
      setShowForm(false);
      await changed();
    } catch (err) {
      setFormError(apiErrorText(err));
    } finally {
      setSaving(false);
    }
  }

  const done = async () => {
    setRenaming(null);
    setToggling(null);
    await changed();
  };
  const rows = listOrNull(vendors) ?? [];

  return (
    <section aria-labelledby="vendors-title" className="mt-6 min-w-0 rounded-2xl bg-white shadow-md shadow-gray-200/70 ring-1 ring-gray-100">
      <div className="flex flex-wrap items-center justify-between gap-4 px-4 pt-5 sm:px-6 sm:pt-6">
        <div className="min-w-0">
          <h2 id="vendors-title" className="text-lg font-semibold text-gray-900">Vendors</h2>
          <p className="mt-1 text-sm text-gray-500">
            Partners leads are assigned to. Inactive vendors keep their leads but can't be picked.
          </p>
        </div>
        {canEdit && (
        <button
          type="button"
          onClick={() => {
            setShowForm((v) => !v);
            setFormError("");
          }}
          className="flex min-h-11 items-center gap-1.5 rounded-full bg-gray-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-gray-700"
        >
          {showForm ? <X size={16} /> : <Plus size={16} />}
          {showForm ? "Cancel" : "Add vendor"}
        </button>
        )}
      </div>

      <AllLeadRules rules={rules.list} fallback={rules.fallback} error={rules.error} />
      <BranchRulesSummary rules={rules.branch} fallback={rules.branchFallback} error={rules.error} />

      {canEdit && showForm && (
        <form onSubmit={add} noValidate className="mx-4 mt-5 rounded-2xl bg-gray-50 p-4 ring-1 ring-gray-100 sm:mx-6 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="block flex-1">
              <span className="mb-1 block px-1 text-xs font-medium text-gray-600">Vendor name</span>
              <input value={name} onChange={(e) => { setName(e.target.value); setFormError(""); }} autoComplete="off" className={inputClass} />
            </label>
            <button type="submit" disabled={saving} className="min-h-11 rounded-full bg-brand-700 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-800 disabled:opacity-60">
              {saving ? "Adding…" : "Add vendor"}
            </button>
          </div>
          {formError && (
            <p role="alert" className="mt-3 px-1 text-sm text-red-600">{formError}</p>
          )}
        </form>
      )}

      <div className="mt-5 overflow-x-auto">
        {error ? (
          <p role="alert" className="mx-4 mb-6 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-red-200 sm:mx-6">
            {error}
          </p>
        ) : (
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-y border-gray-100 bg-gray-50/60 text-xs text-gray-500">
              <tr>
                <th className="px-4 py-3 font-medium sm:px-6">Vendor</th>
                <th className="px-4 py-3 font-medium sm:px-6">Status</th>
                <th className="px-4 py-3 text-right font-medium sm:px-6">KOC → Vendor leads</th>
                <th className="px-4 py-3 text-right font-medium sm:px-6">Vendor → KOC leads</th>
                <th className="px-4 py-3 font-medium sm:px-6" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {vendors === null && <SkeletonRows rows={4} cols={5} label="Loading vendors" />}
              {rows.map((v) => {
                const active = v.is_active !== false;
                return (
                  <tr key={v.id} className="border-b border-gray-100 last:border-0">
                    <td className="px-4 py-2.5 font-semibold text-gray-900 sm:px-6">{v.name}</td>
                    <td className="px-4 py-2.5 sm:px-6">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${active ? "bg-emerald-50 text-emerald-700 ring-emerald-200" : "bg-gray-100 text-gray-600 ring-gray-200"}`}>
                        {active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-gray-800 sm:px-6">{count(v.lead_count)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-gray-800 sm:px-6">{count(v.vtk_lead_count)}</td>
                    <td className="px-4 py-1 sm:px-6">
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setRulesFor(v)} aria-label={`Lead rules for ${v.name}`} className={`${rowBtn} text-brand-800 ring-brand-200 hover:bg-brand-50`}>
                          <ListChecks size={13} /> Lead rules
                        </button>
                        {canEdit && (
                        <>
                        <button type="button" onClick={() => setRenaming(v)} aria-label={`Rename ${v.name}`} className={`${rowBtn} text-gray-700 ring-gray-200 hover:bg-gray-50`}>
                          <Pencil size={13} /> Rename
                        </button>
                        <button
                          type="button"
                          onClick={() => setToggling(v)}
                          className={`${rowBtn} ${active ? "text-red-700 ring-red-200 hover:bg-red-50" : "text-emerald-700 ring-emerald-200 hover:bg-emerald-50"}`}
                        >
                          {active ? "Deactivate" : "Activate"}
                        </button>
                        </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!loading && vendors !== null && rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-gray-500">No vendors yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {renaming && <RenameDialog vendor={renaming} onSaved={done} onCancel={() => setRenaming(null)} />}
      {toggling && <StatusDialog vendor={toggling} onSaved={done} onCancel={() => setToggling(null)} />}
      {rulesFor && (
        <Suspense fallback={null}>
          <LeadRulesPanel vendor={rulesFor} vendors={rows} canEdit={canEdit} onClose={() => setRulesFor(null)} onChanged={loadRules} />
        </Suspense>
      )}
    </section>
  );
}
