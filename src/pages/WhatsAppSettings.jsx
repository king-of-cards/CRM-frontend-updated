import { useCallback, useEffect, useState } from "react";
import { History, ScrollText, ShieldCheck, Store, Users } from "lucide-react";
import DashboardLayout from "../components/layout/DashboardLayout.jsx";
import { useAuth } from "../auth/useAuth.js";
import MessageLog from "../components/whatsapp/MessageLog.jsx";
import { ChangeLog, StoreVisitLog } from "../components/whatsapp/AlertLogs.jsx";
import NumberList, { Switch } from "../components/whatsapp/NumberList.jsx";
import StatusCard from "../components/whatsapp/StatusCard.jsx";
import { apiErrorText } from "../api/errors.js";
import {
  addRecipient, addVendorNumber, deleteRecipient, deleteVendorNumber, getAlertStatus, listRecipients,
  listVendorAlerts, setVendorAlerts, testRecipient, testVendorNumber, updateRecipient, updateVendorNumber,
} from "../api/whatsappAlerts.js";

// WhatsApp settings (docs/API_REFERENCE.md sections 20 and 25). Admins change everything; view-only
// logins read it (App.jsx); vendor and Dhruva logins never get here. The status card, then tabs:
// the numbers (admin numbers, then one card per active vendor), the change log, the message log and
// the store visits. Errors (422 bad number, 409 already on the list, 400 key or template missing) are
// shown as the API returns them.

const TABS = [
  { id: "numbers", label: "Numbers", Icon: Users },
  { id: "changes", label: "Change log", Icon: History },
  { id: "messages", label: "Message log", Icon: ScrollText },
  { id: "visits", label: "Store visits", Icon: Store },
];

const replaceIn = (list, item) => list.map((x) => (x.id === item.id ? item : x));

function Card({ title, subtitle, right, children }) {
  return (
    <section className="mt-4 rounded-2xl bg-white ring-1 ring-gray-100 shadow-sm shadow-gray-200/60">
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-5">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-gray-900">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-gray-500">{subtitle}</p>}
        </div>
        {right}
      </div>
      <div className="px-4 pb-5 pt-3 sm:px-6">{children}</div>
    </section>
  );
}

export default function WhatsAppSettings() {
  const { canEdit } = useAuth();
  const [tab, setTab] = useState("numbers");
  const [status, setStatus] = useState(null);
  const [statusError, setStatusError] = useState("");
  const [recipients, setRecipients] = useState(null); // null while loading
  const [vendors, setVendors] = useState(null); // [{ vendor_id, vendor_name, vendor_active, alerts_enabled, numbers }]
  const [loadError, setLoadError] = useState("");
  const [switchBusy, setSwitchBusy] = useState({});
  const [switchError, setSwitchError] = useState(null); // { vendorId, text }

  const loadStatus = useCallback(() => {
    getAlertStatus()
      .then((s) => { setStatus(s); setStatusError(""); })
      .catch((err) => setStatusError(apiErrorText(err)));
  }, []);

  useEffect(() => {
    loadStatus();
    listRecipients().then(setRecipients).catch((err) => setLoadError(apiErrorText(err)));
    listVendorAlerts().then(setVendors).catch((err) => setLoadError(apiErrorText(err)));
  }, [loadStatus]);

  // ── Admin numbers ──
  const admin = {
    onAdd: async (form) => {
      const created = await addRecipient(form);
      setRecipients((list) => [...(list ?? []), created].sort((a, b) => String(a.name).localeCompare(String(b.name))));
      loadStatus();
    },
    onUpdate: async (n, changes) => {
      const updated = await updateRecipient(n.id, changes);
      setRecipients((list) => replaceIn(list, updated));
      loadStatus();
    },
    onRemove: async (n) => {
      await deleteRecipient(n.id);
      setRecipients((list) => list.filter((x) => x.id !== n.id));
      loadStatus();
    },
    onTest: (n, template) => testRecipient(n.id, template),
  };

  // ── Vendor numbers ──
  const patchVendor = (vendorId, fn) =>
    setVendors((list) => list.map((v) => (v.vendor_id === vendorId ? fn(v) : v)));
  const vendorHandlers = (v) => ({
    onAdd: async (form) => {
      const created = await addVendorNumber(v.vendor_id, form);
      patchVendor(v.vendor_id, (x) => ({ ...x, numbers: [...(x.numbers ?? []), created] }));
      loadStatus();
    },
    onUpdate: async (n, changes) => {
      const updated = await updateVendorNumber(n.id, changes);
      patchVendor(v.vendor_id, (x) => ({ ...x, numbers: replaceIn(x.numbers ?? [], updated) }));
      loadStatus();
    },
    onRemove: async (n) => {
      await deleteVendorNumber(n.id);
      patchVendor(v.vendor_id, (x) => ({ ...x, numbers: (x.numbers ?? []).filter((y) => y.id !== n.id) }));
      loadStatus();
    },
    onTest: (n, template) => testVendorNumber(n.id, template),
  });

  async function toggleVendor(v) {
    const next = !v.alerts_enabled;
    const question = next
      ? `Turn on WhatsApp alerts for ${v.vendor_name}? Its numbers that are on will get alerts again.`
      : `Turn off WhatsApp alerts for ${v.vendor_name}? None of its numbers will get alerts (the admin numbers still do), and alerts missed meanwhile are not sent later.`;
    if (!window.confirm(question)) return;
    setSwitchBusy((b) => ({ ...b, [v.vendor_id]: true }));
    setSwitchError(null);
    try {
      const res = await setVendorAlerts(v.vendor_id, next);
      patchVendor(v.vendor_id, (x) => ({ ...x, ...(res && typeof res === "object" ? res : {}), alerts_enabled: res?.alerts_enabled ?? next }));
      loadStatus();
    } catch (err) {
      setSwitchError({ vendorId: v.vendor_id, text: apiErrorText(err) });
    } finally {
      setSwitchBusy((b) => ({ ...b, [v.vendor_id]: false }));
    }
  }

  const activeVendors = (vendors ?? []).filter((v) => v.vendor_active !== false);
  const onCount = (list) => (list ?? []).filter((n) => n.is_active).length;

  return (
    <DashboardLayout title="WhatsApp settings" description="Who gets a WhatsApp alert about shared leads, store visits and assigned leads.">
      {!canEdit && (
        <p className="mt-6 inline-flex items-center gap-2 rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600">
          <ShieldCheck size={14} aria-hidden="true" /> View only: you can read these settings; an admin changes them.
        </p>
      )}
      <StatusCard status={status} error={statusError} />

      <div role="tablist" aria-label="WhatsApp settings" className="mt-6 flex max-w-full gap-1 overflow-x-auto rounded-xl bg-gray-100 p-1 sm:inline-flex">
        {TABS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors sm:px-4 ${
              tab === id ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900"
            }`}
          >
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      {tab === "numbers" && (
        <>
          {loadError && <p className="mt-4 text-sm text-red-600" role="alert">Couldn’t load the numbers: {loadError}</p>}

          <Card
            title="Admin numbers"
            subtitle={`Get the upload summary and store visit alerts of every Vendor → KOC and Dhruva → KOC lead.${recipients ? ` ${onCount(recipients)} of ${recipients.length} on.` : ""}`}
          >
            {recipients === null ? (
              !loadError && <p className="text-sm text-gray-500">Loading…</p>
            ) : (
              <NumberList numbers={recipients} canEdit={canEdit} owner="the admin" emptyText="No admin numbers yet." {...admin} />
            )}
          </Card>

          <h2 className="mt-8 text-sm font-semibold uppercase tracking-wider text-gray-500">Vendor numbers</h2>
          <p className="mt-1 text-sm text-gray-500">
            A vendor’s numbers get its upload summaries and store visits, and the leads assigned to it, while its alerts are on.
          </p>
          {vendors === null && !loadError && <p className="mt-3 text-sm text-gray-500">Loading…</p>}
          {vendors && activeVendors.length === 0 && <p className="mt-3 text-sm text-gray-500">No active vendors.</p>}
          {activeVendors.map((v) => {
            const numbers = v.numbers ?? [];
            return (
              <Card
                key={v.vendor_id}
                title={v.vendor_name}
                subtitle={
                  v.alerts_enabled
                    ? `Alerts on · ${onCount(numbers)} of ${numbers.length} numbers on`
                    : "Alerts off: none of its numbers get alerts"
                }
                right={
                  <span className="flex items-center gap-2 text-xs font-medium text-gray-600">
                    Alerts
                    <Switch
                      checked={Boolean(v.alerts_enabled)}
                      disabled={!canEdit || switchBusy[v.vendor_id]}
                      onChange={() => toggleVendor(v)}
                      label={`WhatsApp alerts for ${v.vendor_name}`}
                    />
                  </span>
                }
              >
                {switchError?.vendorId === v.vendor_id && <p className="mb-2 text-sm text-red-600" role="alert">{switchError.text}</p>}
                <NumberList
                  numbers={numbers}
                  canEdit={canEdit}
                  owner={v.vendor_name}
                  emptyText="No numbers — this vendor gets no WhatsApp alerts"
                  {...vendorHandlers(v)}
                />
              </Card>
            );
          })}
        </>
      )}

      {tab === "changes" && <ChangeLog vendors={vendors ?? []} />}
      {tab === "messages" && <MessageLog vendors={vendors ?? []} canEdit={canEdit} />}
      {tab === "visits" && <StoreVisitLog vendors={vendors ?? []} />}
    </DashboardLayout>
  );
}
