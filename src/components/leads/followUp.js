// "Did not pick call" (docs/API_REFERENCE.md section 27): choosing it offers a follow-up date,
// tomorrow by default, saved together with the Update. Pure, no React.

export const DID_NOT_PICK = "did_not_pick_call";
export const asksFollowUp = (value) => value === DID_NOT_PICK;

// "YYYY-MM-DD" of the day after `now`, in India time
export function tomorrowIst(now = new Date()) {
  const next = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(next);
}

// One save: the Update and the follow-up date ("" = no date: the Update alone)
export const followUpSave = (date) => ({ update_status: DID_NOT_PICK, ...(date ? { follow_up_date: date } : {}) });

// A panel form's Update change: choosing "Did not pick call" fills an empty follow-up date with
// tomorrow (a date already there is kept). field: the form's Update key.
export function withUpdate(form, value, { field = "update_status", now } = {}) {
  const next = { ...form, [field]: value };
  if (asksFollowUp(value) && !form.follow_up_date) next.follow_up_date = tomorrowIst(now);
  return next;
}
