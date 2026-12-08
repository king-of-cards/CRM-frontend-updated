import { useCallback, useEffect, useMemo, useState } from "react";
import { History, ScrollText, ShieldCheck, Store, Users } from "lucide-react";
import DashboardLayout from "../components/layout/DashboardLayout.jsx";
import { useAuth } from "../auth/useAuth.js";
import MessageLog from "../components/whatsapp/MessageLog.jsx";
import { ChangeLog, StoreVisitLog } from "../components/whatsapp/AlertLogs.jsx";
import StatusCard from "../components/whatsapp/StatusCard.jsx";
import TemplatesCard from "../components/whatsapp/TemplatesCard.jsx";
import RecipientsTable, { VendorPauses } from "../components/whatsapp/RecipientsTable.jsx";
import { templatesByType, sortContacts } from "../components/whatsapp/whatsappUtils.js";
import { apiErrorText } from "../api/errors.js";
import { listBranches } from "../api/branches.js";
import {
  addContact, deleteContact, getAlertStatus, getDhruvaAlerts, setDhruvaPaused, listContacts, listTemplates, listVendorAlerts, setVendorPaused,
  testContact, testTemplate, updateContact, updateTemplate,
} from "../api/whatsappAlerts.js";

// WhatsApp settings (docs/API_REFERENCE.md sections 20, 25 and 29). Admins change everything; view-only
// logins read it (App.jsx); vendor and Dhruva logins never get here. The status card, then tabs:
// Recipients (templates, the recipients matrix, the Dhruva and vendor pause switches), the change log, the
// message log and the store visits. Errors (409 duplicate, 422, 400 key or template missing) are
// shown as the API returns them.

const TABS = [
  { id: "recipients", label: "Recipients", Icon: Users },
  { id: "changes", label: "Change log", Icon: History },
  { id: "messages", label: "Message log", Icon: ScrollText },
  { id: "visits", label: "Store visits", Icon: Store },
];

const asList = (v) => (Array.isArray(v) ? v : []);
const replaceIn = (list, item, key = "id") => (list ?? []).map((x) => (x[key] === item[key] ? { ...x, ...item } : x));

export default function WhatsAppSettings() {
  const { canEdit } = useAuth();
  const [tab, setTab] = useState("recipients");
  const [status, setStatus] = useState(null);
  const [statusError, setStatusError] = useState("");
  const [templates, setTemplates] = useState(null); // null while loading
  const [templatesError, setTemplatesError] = useState("");
  const [contacts, setContacts] = useState(null);
  const [contactsError, setContactsError] = useState("");
  const [vendors, setVendors] = useState(null); // [{ vendor_id, vendor_name, vendor_active, paused, contacts, active_contacts }]
  const [vendorsError, setVendorsError] = useState("");
  const [dhruva, setDhruva] = useState(null); // { paused, contacts, active_contacts }
  const [dhruvaError, setDhruvaError] = useState("");
  const [branches, setBranches] = useState(() => asList(listBranches.peek()?.branches));

  const loadStatus = useCallback(() => {
    getAlertStatus()
      .then((s) => { setStatus(s); setStatusError(""); })
      .catch((err) => setStatusError(apiErrorText(err)));
  }, []);
  const loadVendors = useCallback(() => {
    listVendorAlerts()
      .then((v) => { setVendors(asList(v)); setVendorsError(""); })
      .catch((err) => setVendorsError(apiErrorText(err)));
  }, []);
  const loadDhruva = useCallback(() => {
    getDhruvaAlerts()
      .then((d) => { setDhruva(d && typeof d === "object" ? d : { paused: false }); setDhruvaError(""); })
      .catch((err) => setDhruvaError(apiErrorText(err)));
  }, []);

  useEffect(() => {
    loadStatus();
    loadVendors();
    loadDhruva();
    listTemplates().then((t) => setTemplates(asList(t))).catch((err) => setTemplatesError(apiErrorText(err)));
    listContacts().then((c) => setContacts(sortContacts(asList(c)))).catch((err) => setContactsError(apiErrorText(err)));
    // Branch names (the Branches page; view-only logins may not get them: ids are shown instead)
    listBranches().then((b) => setBranches(asList(b?.branches))).catch(() => {});
  }, [loadStatus, loadVendors, loadDhruva]);

  const byType = useMemo(() => templatesByType(templates), [templates]);

  // After a change to contacts: the status counts and the vendors' and Dhruva's contact counts follow
  const afterContactChange = () => {
    loadStatus();
    loadVendors();
    loadDhruva();
  };

  const contactHandlers = {
    onAdd: async (body) => {
      const created = await addContact(body);
      setContacts((list) => sortContacts([...(list ?? []), created]));
      afterContactChange();
    },
    onUpdate: async (c, changes) => {
      const updated = await updateContact(c.id, changes);
      setContacts((list) => sortContacts(replaceIn(list, updated && typeof updated === "object" && updated.id != null ? updated : { ...c, ...changes })));
      afterContactChange();
    },
    onRemove: async (c) => {
      await deleteContact(c.id);
      setContacts((list) => (list ?? []).filter((x) => x.id !== c.id));
      afterContactChange();
    },
    onTest: (c, template) => testContact(c.id, template),
  };

  async function onTemplateUpdate(alertType, changes) {
    const updated = await updateTemplate(alertType, changes);
    setTemplates((list) => replaceIn(list, updated && updated.alert_type ? updated : { alert_type: alertType, ...changes }, "alert_type"));
    loadStatus();
  }

  async function onPause(v, paused) {
    const res = await setVendorPaused(v.vendor_id, paused);
    setVendors((list) => replaceIn(list, { ...(res && typeof res === "object" ? res : {}), vendor_id: v.vendor_id, paused: res?.paused ?? paused }, "vendor_id"));
    loadStatus();
  }

  async function onPauseDhruva(paused) {
    const res = await setDhruvaPaused(paused);
    setDhruva((d) => ({ ...(d ?? {}), ...(res && typeof res === "object" ? res : {}), paused: res?.paused ?? paused }));
    loadStatus();
  }

  return (
    <DashboardLayout title="WhatsApp settings" description="Which alerts go out, with which KwikEngage templates, and who gets them.">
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

      {tab === "recipients" && (
        <>
          <TemplatesCard
            templates={templates}
            error={templatesError}
            contacts={contacts ?? []}
            canEdit={canEdit}
            onUpdate={onTemplateUpdate}
            onTest={(alertType, contactId) => testTemplate(alertType, contactId)}
          />
          <RecipientsTable
            contacts={contacts}
            error={contactsError}
            vendors={vendors ?? []}
            dhruvaPaused={Boolean(dhruva?.paused)}
            branches={branches}
            templates={byType}
            canEdit={canEdit}
            {...contactHandlers}
          />
          <VendorPauses
            vendors={vendors}
            error={vendorsError}
            dhruva={dhruva}
            dhruvaError={dhruvaError}
            canEdit={canEdit}
            onPause={onPause}
            onPauseDhruva={onPauseDhruva}
          />
        </>
      )}

      {tab === "changes" && <ChangeLog vendors={vendors ?? []} />}
      {tab === "messages" && <MessageLog vendors={vendors ?? []} canEdit={canEdit} />}
      {tab === "visits" && <StoreVisitLog vendors={vendors ?? []} />}
    </DashboardLayout>
  );
}
