import DateInput from "../components/shared/DateInput.jsx";
import { lazy, Suspense, useCallback, useEffect, useState, useMemo } from "react";
import { useSearchParams } from "react-router";
import { FileUp, PanelRightOpen, Plus, Star } from "lucide-react";
import ExportMenu from "../components/shared/ExportMenu.jsx";
import { useAuth } from "../auth/useAuth.js";
import DashboardLayout from "../components/layout/DashboardLayout.jsx";
import { exportDhruvaLeads, getDhruvaFilterOptions, getDhruvaStats, listDhruvaLeads, updateDhruvaLead } from "../api/dhruva.js";
import { setDhruvaLeadHot } from "../api/hotLeads.js";
import HotLeadStar from "../components/leads/HotLeadStar.jsx";
import AlsoInBadges from "../components/leads/AlsoInBadges.jsx";
import { toggleHotOptimistically } from "../components/leads/hotLeadToggle.js";
import { parseSort } from "../components/dashboard/FilterSelect.jsx";
import { CARD_AMOUNTS, Pagination, SectionShell } from "../components/leads/LeadKit.jsx";
import LeadFilterBar from "../components/leads/LeadFilterBar.jsx";
import { useLeadFilters } from "../components/leads/useLeadFilters.js";
import { useLoaded, usePagedList } from "../components/leads/usePagedList.js";
import { describeDhruva, suggestionsFrom, suggestQuery } from "../components/leads/searchMatch.js";
import { DHRUVA } from "../components/leads/leadFilters.js";
import { kpiCards, pendingCardFilter } from "../components/leads/kpiCards.js";
import { AmountCell } from "../components/leads/InlineCrm.jsx";
import { fieldCls } from "../components/crmLeads/Drawer.jsx";
import { UPDATE_OPTIONS } from "../api/leadCrm.js";
import DhruvaAddLeadDialog from "../components/vendorToKoc/DhruvaAddLeadDialog.jsx";
// The upload dialog's code loads only when it is opened (most visits never upload)
const DhruvaBulkUploadDialog = lazy(() => import("../components/vendorToKoc/DhruvaBulkUploadDialog.jsx"));
import DhruvaLeadPanel from "../components/vendorToKoc/DhruvaLeadPanel.jsx";
import { dateTimeText, dayText, dhruvaErrors, dhruvaStatCards, eventDatesOf, eventDatesText, phoneEntriesOf, phonesOf, rupeesText, statusLabel, PENDING } from "./dhruvaUtils.js";
import { SkeletonRows } from "../components/shared/Skeleton.jsx";
import { PhoneList } from "../components/vendorToKoc/PhoneNumbers.jsx";
import FollowUpPrompt from "../components/leads/FollowUpPrompt.jsx";
import { asksFollowUp, DID_NOT_PICK, followUpSave } from "../components/leads/followUp.js";

// Dhruva → KOC (docs/API_REFERENCE.md section 13). Lead fields: admins and Dhruva logins (in the
// panel). KOC fields: admins only (inline here and in the panel); read-only for everyone else.
// Sent at is set by the CRM and only shown.
const SORTS = [
  { value: "created_at:desc", label: "Newest first" }, { value: "created_at:asc", label: "Oldest first" },
  { value: "sent_at:desc", label: "Sent (newest)" }, { value: "sent_at:asc", label: "Sent (oldest)" },
  { value: "updated_at:desc", label: "Recently updated" }, { value: "event_date:asc", label: "Event date (soonest)" },
  { value: "name:asc", label: "Name A–Z" }, { value: "venue:asc", label: "Venue A–Z" }, { value: "update_status:asc", label: "Update" },
  { value: "whatsapp_status:asc", label: "WhatsApp status A–Z" }, { value: "follow_up_date:asc", label: "Follow-up date" },
];
const th = "whitespace-nowrap px-3 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-gray-500";
function InlineError({ text }) { return text ? <span role="alert" className="mt-1 block max-w-[190px] text-[11px] text-red-600">{text}</span> : null; }
function useSave(lead, onSaved) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const save = async (changes) => { setBusy(true); setError(""); try { onSaved(await updateDhruvaLead(lead.id, changes)); return true; } catch (err) { const p = dhruvaErrors(err); setError(p.message || Object.values(p.fields).join(" ") || err.message); return false; } finally { setBusy(false); } };
  return { busy, error, save };
}
// "Did not pick call" first asks for a follow-up date (tomorrow), saved with it (docs section 27)
function AdminStatus({ lead, onSaved }) {
  const { busy, error, save } = useSave(lead, onSaved);
  const [asking, setAsking] = useState(false);
  const pick = (v) => { if (asksFollowUp(v)) return setAsking(true); setAsking(false); save({ update_status: v === PENDING ? null : v }); };
  return <div><select aria-label="Update status" value={asking ? DID_NOT_PICK : (lead.update_status ?? PENDING)} disabled={busy} onChange={(e) => pick(e.target.value)} className={`${fieldCls} w-48 min-w-[11rem] py-1.5 text-xs`}><option value={PENDING}>Pending</option>{UPDATE_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select>{asking && <FollowUpPrompt busy={busy} onCancel={() => setAsking(false)} onSave={async (date) => { if (await save(followUpSave(date))) setAsking(false); }} />}<InlineError text={error} /></div>;
}
function AdminComments({ lead, onSaved }) {
  const { busy, error, save } = useSave(lead, onSaved); const [text, setText] = useState(lead.comments ?? "");
  useEffect(() => setText(lead.comments ?? ""), [lead.comments]);
  return <div><textarea aria-label="Comments" rows={1} maxLength={5000} value={text} disabled={busy} onChange={(e) => setText(e.target.value)} onBlur={() => text !== (lead.comments ?? "") && save({ comments: text.trim() || null })} className={`${fieldCls} w-48 resize-y py-1.5 text-xs`} /><InlineError text={error} /></div>;
}
function AdminFollowUp({ lead, onSaved }) {
  const { busy, error, save } = useSave(lead, onSaved);
  return <div><DateInput aria-label="Follow-up date" type="date" value={lead.follow_up_date ?? ""} disabled={busy} onChange={(e) => save({ follow_up_date: e.target.value || null })} className={`${fieldCls} w-36 py-1.5 text-xs`} /><InlineError text={error} /></div>;
}
const LongText = ({ text }) => <td className="max-w-56 whitespace-pre-line px-3 py-3 text-gray-700"><span className="line-clamp-3">{text || "—"}</span></td>;
export default function DhruvaLeads() {
  // isAdmin: admin edits; seesAll: the admin view (admins and view-only logins); canEdit false: view only
  const { isAdmin, isDhruva, seesAll, canEdit } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const { filters, query, queryKey, update, clear, apply, clearFilters, count, pageSize, setPageSize } = useLeadFilters(DHRUVA);
  const sorts = SORTS; const sortValue = sorts.some((s) => s.value === filters.sort) ? filters.sort : SORTS[0].value;
  const listParams = useCallback((p) => ({ page: p, page_size: pageSize, ...query, ...parseSort(sortValue) }), [pageSize, queryKey, sortValue]);
  const [options, setOptions] = useState(() => getDhruvaFilterOptions.peek() ?? {});
  const [message, setMessage] = useState(null);
  const [reloadKey, setReloadKey] = useState(0); const [dialog, setDialog] = useState(null);
  // One request per page (usePagedList.js); the stats over the same filters, at the same time
  const { page, setPage, data, setData, loading, error: listError } = usePagedList({
    key: `${queryKey}|${sortValue}|${pageSize}`, load: (p) => listDhruvaLeads(listParams(p)), peek: (p) => listDhruvaLeads.peek(listParams(p)), reloadKey,
  });
  const { data: stats, setData: setStats } = useLoaded({ key: queryKey, load: () => getDhruvaStats(query), peek: () => getDhruvaStats.peek(query), reloadKey, keep: false });
  const error = listError ? { kind: "error", text: dhruvaErrors(listError).message || listError.message } : null;
  const [openLead, setOpenLead] = useState(null); const [exporting, setExporting] = useState(false);
  // Search suggestions (docs section 23): the API's ranked matches under the current filters
  const suggest = {
    fetch: (q) => listDhruvaLeads(suggestQuery(query, q)).then((res) => suggestionsFrom(res, (l) => describeDhruva(l, phonesOf))),
    onPick: (item) => setOpenLead(item.row),
  };
  const reload = useCallback(() => setReloadKey((n) => n + 1), []);
  useEffect(() => { getDhruvaFilterOptions().then(setOptions).catch(() => {}); }, [reloadKey]);
  // The same array until the data changes (the notification effect below runs only then)
  const items = useMemo(() => data?.items ?? [], [data]);
  useEffect(() => {
    const target = searchParams.get("notification_lead_id");
    if (!target) return;
    const match = items.find((lead) => String(lead.id) === target);
    if (!match) return;
    setOpenLead(match);
    const next = new URLSearchParams(searchParams);
    next.delete("notification_lead_id");
    setSearchParams(next, { replace: true });
  }, [items, searchParams, setSearchParams]);
  const onSaved = (saved) => { setData((d) => d && ({ ...d, items: d.items.map((l) => l.id === saved.id ? { ...l, ...saved } : l) })); getDhruvaStats(query).then(setStats).catch(() => {}); };
  async function runExport(format) {
    setExporting(true); setMessage(null);
    try { const file = await exportDhruvaLeads(format, { ...query, ...parseSort(sortValue) }); setMessage({ kind: "ok", text: `Downloaded ${file}.` }); }
    catch (err) { setMessage({ kind: "error", text: dhruvaErrors(err).message || err.message }); }
    finally { setExporting(false); }
  }
  const done = (text) => { setDialog(null); reload(); setMessage({ kind: "ok", text }); };
  // Hot star (admins and Dhruva logins): optimistic, rolled back if the API refuses
  const [hotOverrides, setHotOverrides] = useState({});
  const [hotPending, setHotPending] = useState({});
  const showHot = seesAll || isDhruva;
  const canToggleHot = (isAdmin || isDhruva) && canEdit;
  const isHot = (lead) => hotOverrides[String(lead.id)] ?? Boolean(lead.is_hot);
  const toggleHot = (lead) => {
    const key = String(lead.id);
    if (!canToggleHot || hotPending[key]) return;
    setHotPending((current) => ({ ...current, [key]: true }));
    toggleHotOptimistically(isHot(lead), (next) => setDhruvaLeadHot(lead.id, next), (next) => setHotOverrides((current) => ({ ...current, [key]: next })))
      .catch((err) => setMessage({ kind: "error", text: dhruvaErrors(err).message || err.message }))
      .finally(() => setHotPending((current) => ({ ...current, [key]: false })));
  };
  const statsCards = dhruvaStatCards(stats, (kpis) => kpiCards(kpis, pendingCardFilter(filters, update)));
  const colCount = 14 + (showHot ? 1 : 0);
  const whatsappStatuses = (options?.whatsapp_statuses ?? []).map((o) => String(o.value)).filter(Boolean);
  // Upload: admins only (docs section 13: Dhruva and view-only logins 403)
  // Bulk upload: admins and Dhruva logins (Dhruva: lead columns only, docs section 13); not view only
  const canUpload = (isAdmin || isDhruva) && canEdit;
  const saveAmount = (lead) => async (changes) => onSaved(await updateDhruvaLead(lead.id, changes));

  return <DashboardLayout title="Dhruva → KOC" description={seesAll ? "Leads added by Dhruva team members" : "Leads you and your team have added"}><SectionShell theme="whatsapp" icon={Star} title="Dhruva → KOC" subtitle={seesAll ? "Leads added by Dhruva team members" : "Leads you and your team have added"}
    action={<div className="flex flex-wrap gap-2">{canEdit && <button type="button" onClick={() => setDialog("single")} className="flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full bg-linear-to-r from-brand-600 to-brand-800 px-4 py-2 text-sm font-medium text-white shadow-md shadow-brand-700/25 sm:min-h-0"><Plus size={15} />Add lead</button>}{canUpload && <button type="button" onClick={() => setDialog("bulk")} className="flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 sm:min-h-0"><FileUp size={15} />Bulk upload</button>}<ExportMenu onExport={runExport} busy={exporting} /></div>}
    message={message ?? error} stats={statsCards}
    toolbar={<LeadFilterBar source={DHRUVA} filters={filters} update={update} clear={clear} apply={apply} clearFilters={clearFilters} count={count} options={options} isAdmin={seesAll} sorts={sorts} sortValue={sortValue} placeholder="Search name, phone, venue, WhatsApp status, notes…" suggest={suggest} />}
    footer={<Pagination page={page} pageSize={pageSize} total={data?.total} onPage={setPage} onPageSize={setPageSize} disabled={loading} onPrefetch={(n) => listDhruvaLeads(listParams(n)).catch(() => {})} />}>
    {/* Phones: one card per lead (the wide table is for md and up); the full details are in the panel */}
    <ul aria-label="Leads" className={`divide-y divide-gray-100 border-t border-gray-100 transition-opacity md:hidden ${loading && data ? "opacity-50" : ""}`}>
      {loading && !data && Array.from({ length: 4 }).map((_, i) => <li key={`s${i}`} className="px-4 py-4"><span className="block h-3 w-40 animate-pulse rounded bg-gray-100" /><span className="mt-3 block h-8 w-48 animate-pulse rounded-full bg-gray-100" /></li>)}
      {items.map((l) => {
        const stop = (event) => event.stopPropagation();
        const meta = [l.event_type, eventDatesText(eventDatesOf(l)), l.venue].filter((v) => v && v !== "—").join(" · ");
        return <li key={l.id}><div onClick={() => setOpenLead(l)} className="cursor-pointer px-4 py-3.5 transition-colors active:bg-brand-50/60">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 font-semibold text-gray-900"><span className="truncate">{l.name || "—"}</span>{!phonesOf(l).length && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-medium text-sky-700">No phone</span>}</p>
              {meta && <p className="mt-0.5 line-clamp-2 text-xs text-gray-500">{meta}</p>}
              <AlsoInBadges alsoIn={l.also_in} />
            </div>
            {showHot && <div onClick={stop}><HotLeadStar isHot={isHot(l)} pending={Boolean(hotPending[String(l.id)])} onToggle={canToggleHot ? () => toggleHot(l) : null} /></div>}
            <button type="button" onClick={(event) => { stop(event); setOpenLead(l); }} aria-label={`Open ${l.name || "lead"}`} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-gray-400 transition hover:bg-gray-100 hover:text-brand-700"><PanelRightOpen size={18} /></button>
          </div>
          {phonesOf(l).length > 0 && <div className="mt-2.5" onClick={stop}><PhoneList entries={phoneEntriesOf(l)} limit={2} name={l.name} label={`Phone numbers of ${l.name || "lead"}`} /></div>}
          <div className="mt-3 space-y-2.5 rounded-2xl bg-gray-50/80 p-2.5 text-xs" onClick={isAdmin ? stop : undefined}>
            <div>
              <p className="mb-1 text-gray-500">Update</p>
              {isAdmin ? <AdminStatus lead={l} onSaved={onSaved} /> : <span className={`inline-flex rounded-full px-2.5 py-1 font-medium ${l.update_status ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>{statusLabel(l.update_status)}</span>}
            </div>
            <div className={`grid grid-cols-2 gap-2 ${CARD_AMOUNTS}`}>
              <div className="flex flex-col items-start"><span className="text-gray-500">Quoted</span>{isAdmin ? <AmountCell crm={l} save={saveAmount(l)} field="quoted_amount" label="Quoted amount" setQuotedDate={false} /> : <span className="mt-0.5 tabular-nums text-gray-800">{rupeesText(l.quoted_amount)}</span>}</div>
              <div className="flex flex-col items-start"><span className="text-gray-500">Converted</span>{isAdmin ? <AmountCell crm={l} save={saveAmount(l)} field="conversion_amount" label="Conversion amount" setQuotedDate={false} /> : <span className="mt-0.5 tabular-nums text-gray-800">{rupeesText(l.conversion_amount)}</span>}</div>
            </div>
            <div>
              <p className="mb-1 text-gray-500">Follow-up date</p>
              {isAdmin ? <AdminFollowUp lead={l} onSaved={onSaved} /> : <span className="text-gray-800">{dayText(l.follow_up_date)}</span>}
            </div>
          </div>
        </div></li>;
      })}
      {!loading && !items.length && <li className="px-4 py-12 text-center text-sm text-gray-500">{count || filters.search ? "No leads match these filters." : "No Dhruva leads yet."}</li>}
    </ul>
    <div className="hidden overflow-x-auto md:block"><table className={`w-full min-w-[1500px] text-sm transition-opacity ${loading && data ? "opacity-50" : ""}`}>
      <thead className="border-y border-gray-100 bg-gray-50/80"><tr>{showHot && <th className={th} aria-label="Hot lead" />}<th className={th}>Sl. No</th><th className={th}>Name</th><th className={th}>Phone numbers</th><th className={th}>Event dates</th><th className={th}>Event type</th><th className={th}>Venue</th><th className={th}>Update</th><th className={th}>Sent at</th><th className={th}>Message sent</th><th className={th}>Follow-up notes</th><th className={th}>Comments</th><th className={`${th} text-right`}>Quoted amount</th><th className={`${th} text-right`}>Conversion amount</th><th className={th}>Follow-up date</th></tr></thead>
      <tbody>
        {loading && !data && <SkeletonRows cols={colCount} label="Loading leads" />}
        {items.map((l) => <tr key={l.id} onClick={() => setOpenLead(l)} className="cursor-pointer border-b border-gray-50 align-top hover:bg-brand-50/40">
          {showHot && <td className="px-2 py-2" onClick={(event) => event.stopPropagation()}><HotLeadStar isHot={isHot(l)} pending={Boolean(hotPending[String(l.id)])} onToggle={canToggleHot ? () => toggleHot(l) : null} /></td>}
          <td className="px-3 py-3 tabular-nums text-gray-500">{l.sl_no ?? "—"}</td>
          <td className="px-3 py-3 font-medium text-gray-900">{l.name || "—"}{!phonesOf(l).length && <span className="ml-2 rounded-full bg-sky-50 px-2 py-0.5 text-[10px] text-sky-700">No phone</span>}<AlsoInBadges alsoIn={l.also_in} /></td>
          <td className="px-3 py-3"><PhoneList entries={phoneEntriesOf(l)} limit={2} name={l.name} label={`Phone numbers of ${l.name || "lead"}`} /></td>
          <td className="px-3 py-3"><span className="block max-w-48">{eventDatesText(eventDatesOf(l))}</span></td>
          <td className="px-3 py-3">{l.event_type || "—"}<span className="mt-1 block w-fit rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-medium text-violet-700">{l.source === "bulk_upload" ? "Bulk upload" : "Manual"}</span></td>
          <td className="px-3 py-3">{l.venue || "—"}</td>
          {/* Update right after Venue, so it is seen without scrolling sideways */}
          {isAdmin ? <td className="px-2 py-2" onClick={(e) => e.stopPropagation()}><AdminStatus lead={l} onSaved={onSaved} /></td> : <td className="px-3 py-3"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${l.update_status ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>{statusLabel(l.update_status)}</span></td>}
          <td className="whitespace-nowrap px-3 py-3 text-gray-600" title={`Sent ${dateTimeText(l.sent_at)} · Received ${dateTimeText(l.created_at)}`}>{dayText(l.sent_at)}</td>
          <LongText text={l.message_sent} /><LongText text={l.follow_up_notes} />
          {isAdmin ? <td className="px-2 py-2" onClick={(e) => e.stopPropagation()}><AdminComments lead={l} onSaved={onSaved} /></td> : <LongText text={l.comments} />}
          {isAdmin ? <td className="whitespace-nowrap px-2 py-2 text-right" onClick={(e) => e.stopPropagation()}><AmountCell crm={l} save={saveAmount(l)} field="quoted_amount" label="Quoted amount" setQuotedDate={false} /></td> : <td className="whitespace-nowrap px-3 py-3 text-right">{rupeesText(l.quoted_amount)}</td>}
          {isAdmin ? <td className="whitespace-nowrap px-2 py-2 text-right" onClick={(e) => e.stopPropagation()}><AmountCell crm={l} save={saveAmount(l)} field="conversion_amount" label="Conversion amount" setQuotedDate={false} /></td> : <td className="whitespace-nowrap px-3 py-3 text-right">{rupeesText(l.conversion_amount)}</td>}
          {isAdmin ? <td className="px-2 py-2" onClick={(e) => e.stopPropagation()}><AdminFollowUp lead={l} onSaved={onSaved} /></td> : <td className="whitespace-nowrap px-3 py-3">{dayText(l.follow_up_date)}</td>}
        </tr>)}
        {!loading && !items.length && <tr><td colSpan={colCount} className="px-6 py-14 text-center text-gray-500">{count || filters.search ? "No leads match these filters." : "No Dhruva leads yet."}</td></tr>}
      </tbody>
    </table></div>

    <DhruvaLeadPanel lead={openLead} isAdmin={isAdmin} isHot={openLead ? isHot(openLead) : false} hotPending={openLead ? Boolean(hotPending[String(openLead.id)]) : false} onToggleHot={canToggleHot && openLead && !openLead.archived ? () => toggleHot(openLead) : null} showHot={showHot} whatsappStatuses={whatsappStatuses} onClose={() => setOpenLead(null)} onSaved={onSaved} onArchived={(res) => { reload(); setOpenLead((old) => old ? { ...old, ...(res ?? {}), archived: !old.archived } : null); }} />
    {canEdit && dialog === "single" && <DhruvaAddLeadDialog isAdmin={isAdmin} whatsappStatuses={whatsappStatuses} onClose={() => setDialog(null)} onAdded={done} />}
    {canUpload && dialog === "bulk" && <Suspense fallback={null}><DhruvaBulkUploadDialog isAdmin={isAdmin} onClose={() => setDialog(null)} onImported={reload} /></Suspense>}
  </SectionShell></DashboardLayout>;
}
