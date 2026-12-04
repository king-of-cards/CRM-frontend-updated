import { useCallback, useEffect, useState } from "react";
import { Globe } from "lucide-react";
import { getFilterOptions, getLeadStats, listLeads, listQuery } from "../../api/leadLists.js";
import { useAuth } from "../../auth/useAuth.js";
import { parseSort } from "./FilterSelect.jsx";
import { withCrm } from "../leads/CrmColumns.jsx";
import {
  countdown,
  dateTime,
  dayDate,
  LeadTable,
  Pagination,
  SectionShell,
  SyncButton,
  timeAgo,
  useSheetSync,
} from "../leads/LeadKit.jsx";
import CrmLeadActions from "../crmLeads/CrmLeadActions.jsx";
import { kpiCards, pendingCardFilter } from "../leads/kpiCards.js";
import CrmRowBadge from "../crmLeads/CrmRowBadge.jsx";
import LeadFilterBar from "../leads/LeadFilterBar.jsx";
import { useLeadFilters } from "../leads/useLeadFilters.js";
import { describeWhatsApp, suggestionsFrom, suggestQuery } from "../leads/searchMatch.js";
import { useLoaded, usePagedList } from "../leads/usePagedList.js";

// International leads (WhatsApp numbers) from the International Google Sheet.

const SOURCE = "whatsapp"; // name in GOOGLE_SHEETS (backend .env)

const SORTS = [
  { value: "submitted_at:desc", label: "Newest first" },
  { value: "submitted_at:asc", label: "Oldest first" },
  { value: "event_date:asc", label: "Event date (soonest)" },
  { value: "country:asc", label: "Country A–Z" },
];

export default function WhatsAppLeads() {
  const { isAdmin, seesAll, canSeeLeads } = useAuth(); // sheet sync (isAdmin): admins only; admin filters (seesAll): admins and viewers
  // Filters, kept in the URL; the same for the list, its stats and the export
  // Rows per page live in the URL too (?page_size=25)
  const { filters, query, queryKey, update, clear, apply, clearFilters, count, pageSize, setPageSize } =
    useLeadFilters(SOURCE);
  const sortValue = filters.sort || SORTS[0].value;
  const listParams = (p) =>
    listQuery({ page: p, pageSize, filters: query, ...parseSort(sortValue) });
  const [options, setOptions] = useState(() => getFilterOptions.peek(SOURCE) ?? null);
  const [reloadKey, setReloadKey] = useState(0);
  // One request per page (usePagedList.js); the stats over the same filters, at the same time
  const { page, setPage, data, setData, loading, error: listError } = usePagedList({
    enabled: canSeeLeads,
    key: `${queryKey}|${sortValue}|${pageSize}`,
    load: (p) => listLeads(SOURCE, listParams(p)),
    peek: (p) => listLeads.peek(SOURCE, listParams(p)),
    reloadKey,
  });
  const { data: stats } = useLoaded({
    enabled: canSeeLeads,
    key: queryKey,
    load: () => getLeadStats(SOURCE, query),
    peek: () => getLeadStats.peek(SOURCE, query),
    reloadKey,
    keep: false,
  });
  const error = listError ? { kind: "error", text: listError.message } : null;
  const [openKey, setOpenKey] = useState(null); // a lead picked from the search suggestions
  // Search suggestions (docs section 23): the API's ranked matches under the current filters
  const suggest = {
    fetch: (q) => listLeads(SOURCE, suggestQuery(query, q)).then((res) => suggestionsFrom(res, describeWhatsApp)),
    onPick: (item) => setOpenKey(item.key),
  };

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);
  const { lastSync, syncing, message, sync } = useSheetSync(isAdmin ? SOURCE : null, reload); // sheet sync: admins only

  // Dropdown values (vendor logins: counted over their own leads)
  useEffect(() => {
    if (!canSeeLeads) return;
    getFilterOptions(SOURCE).then(setOptions).catch(() => {});
  }, [canSeeLeads, reloadKey]);

  if (!canSeeLeads) return null;
  const items = data?.items ?? [];

  return (
    <SectionShell
      theme="whatsapp"
      icon={Globe}
      title="International leads"
      subtitle={
        isAdmin
          ? `International sheet · last synced ${timeAgo(lastSync?.last_success?.finished_at)}${lastSync?.latest_sync?.status === "failed" ? " · last attempt failed" : ""}`
          : "International sheet"
      }
      action={
        <div className="flex items-center gap-2">
          {isAdmin && <SyncButton syncing={syncing} onClick={sync} />}
          <CrmLeadActions
            source="whatsapp"
            exportParams={{ ...query, ...parseSort(sortValue) }}
            onChanged={reload}
          />
        </div>
      }
      message={message ?? error}
      // The six KPIs over the current filters (stats.kpis)
      stats={kpiCards(stats?.kpis, pendingCardFilter(filters, update))}
      toolbar={
        <LeadFilterBar
          source={SOURCE}
          filters={filters}
          update={update}
          clear={clear}
          apply={apply}
          clearFilters={clearFilters}
          count={count}
          options={options}
          isAdmin={seesAll}
          sorts={SORTS}
          sortValue={sortValue}
          placeholder="Search number, country…"
          suggest={suggest}
        />
      }
      footer={
        <Pagination
          page={page}
          pageSize={pageSize}
          onPageSize={setPageSize}
          total={data?.total}
          onPage={setPage}
          disabled={loading}
          onPrefetch={(n) => listLeads(SOURCE, listParams(n)).catch(() => {})}
        />
      }
    >
      <LeadTable
        openKey={openKey}
        onOpened={() => setOpenKey(null)}
        theme="whatsapp"
        rows={items}
        rowKey={(l) => l.id}
        loading={loading && !data}
        dimmed={loading && Boolean(data)}
        identity={(l) => ({
          name: l.phone_display,
          subtitle: l.country,
          badge: <CrmRowBadge source="whatsapp" lead={l} />,
        })}
        contact={(l) => ({ phone: l.phone })}
        columns={[
          {
            id: "country",
            header: "Country",
            render: (l) =>
              l.country && <span className="text-gray-800">{l.country}</span>,
          },
          {
            id: "event",
            header: "Event date",
            render: (l) => {
              if (!l.event_date && !l.event_date_text) return null;
              const cd = countdown(l.event_date);
              return (
                <span>
                  <span
                    className={
                      l.event_date ? "text-gray-800" : "italic text-gray-500"
                    }
                  >
                    {l.event_date ? dayDate(l.event_date) : l.event_date_text}
                  </span>
                  {cd && (
                    <span className={`ml-1.5 text-xs ${cd.tone}`}>
                      {cd.text}
                    </span>
                  )}
                </span>
              );
            },
          },
        ]}
        trailing={[
          {
            id: "submitted",
            header: "Submitted",
            render: (l) => (
              <span className="text-gray-500">{dateTime(l.submitted_at)}</span>
            ),
          },
        ]}
        source="whatsapp"
        crm={(l) => l.crm}
        crmKey={(l) => l.lead_key}
        context={(l) => ({ location: l.country })}
        onCrmSaved={(key, crm) => setData((d) => withCrm(d, key, crm))}
        panel={(l) => ({
          sourceLabel: "International lead",
          title: l.phone_display,
          subtitle: [
            l.country,
            l.event_date ? dayDate(l.event_date) : l.event_date_text,
          ]
            .filter(Boolean)
            .join(" · "),
          sections: [
            {
              title: "Lead details",
              rows: [
                ["WhatsApp number", l.phone_display],
                ["Country", l.country],
                ["Event date", l.event_date ? dayDate(l.event_date) : null],
                ["Event date (as typed)", l.event_date_text],
                ["Submitted", dateTime(l.submitted_at)],
                ["First seen in CRM", dateTime(l.first_seen_at)],
                ["Sheet row", l.sheet_row],
              ],
            },
          ],
        })}
        empty={
          count || filters.search
            ? "No leads match these filters."
            : "No leads yet. Click “Sync now” to copy them from the sheet."
        }
      />
    </SectionShell>
  );
}
