import { useState } from "react";
import { Loader2 } from "lucide-react";
import DateInput from "../shared/DateInput.jsx";
import { tomorrowIst } from "./followUp.js";

// Under an inline Update dropdown, after "Did not pick call" is picked: a follow-up date (tomorrow
// by default), saved with the Update in one request. An empty date saves the Update alone.
//   onSave(date) -> Promise; onCancel(): keep the old Update
export default function FollowUpPrompt({ onSave, onCancel, busy = false }) {
  const [date, setDate] = useState(() => tomorrowIst());
  const stop = (e) => e.stopPropagation();
  return (
    <span
      onClick={stop}
      role="group"
      aria-label="Follow-up date for Did not pick call"
      className="mt-1.5 flex w-max max-w-[16rem] flex-wrap items-center gap-1.5 rounded-xl bg-yellow-50 p-2 text-[11px] text-yellow-900 ring-1 ring-yellow-200"
    >
      <span className="w-full font-medium">Follow-up date</span>
      <DateInput
        type="date"
        aria-label="Follow-up date"
        value={date}
        disabled={busy}
        onChange={(e) => setDate(e.target.value)}
        className="min-h-8 rounded-lg border border-yellow-200 bg-white px-2 text-xs text-gray-900"
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => onSave(date)}
        className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-gray-900 px-2.5 text-xs font-medium text-white hover:bg-gray-700 disabled:opacity-60"
      >
        {busy && <Loader2 size={12} className="animate-spin" />} Save
      </button>
      <button type="button" disabled={busy} onClick={onCancel} className="min-h-8 rounded-lg px-2 text-xs text-gray-600 hover:bg-yellow-100">
        Cancel
      </button>
    </span>
  );
}
