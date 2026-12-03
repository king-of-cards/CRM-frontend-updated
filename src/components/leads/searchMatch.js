// Search in lead lists (docs/API_REFERENCE.md section 23). Pure, no React.
// The API ranks the results (name starts with > a word starts with > name contains > other matches,
// newest first within each); the search box shows the first SUGGESTIONS_SHOWN of them and finds the
// match itself to highlight it: name, email and city by text (any case), phones by digits only.

// The list endpoints take page_size 10, 25, 50 or 100: ask for 10, show 8
export const SUGGEST_PAGE_SIZE = 10;
export const SUGGESTIONS_SHOWN = 8;
export const MIN_QUERY = 2;
export const DEBOUNCE_MS = 250;

// Text that looks like a phone number: digits with spaces, +, -, brackets or dots, 3 or more digits
export function isPhoneQuery(text) {
  const t = String(text ?? "").trim();
  if (!/^[\d\s+\-().]+$/.test(t)) return false;
  return t.replace(/\D/g, "").length >= 3;
}

// A phone-like text's digits, without an Indian prefix typed in front (as the API drops it): "+91",
// "0091", "91 ", a leading "0", or "91" before 10 more digits. "" when the text isn't phone-like.
export function phoneQueryDigits(text) {
  if (!isPhoneQuery(text)) return "";
  const t = String(text).trim();
  let digits = t.replace(/\D/g, "");
  if (/^\+\s*9\s*1/.test(t)) digits = digits.slice(2);
  else if (digits.startsWith("0091")) digits = digits.slice(4);
  else if (/^91[\s\-.)]/.test(t)) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = digits.slice(1);
  else if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  return digits.length >= 3 ? digits : "";
}

// value split into [{ text, match }] around the first match, or null when nothing matches.
// phone: the value is a phone number, matched on digits only (and only by phone-like text), so
// "98450" lights up inside "+91 98450 12345".
export function matchParts(value, query, { phone = false } = {}) {
  const str = value == null ? "" : String(value);
  const q = String(query ?? "").trim();
  if (!str || !q) return null;
  if (phone) {
    const digits = phoneQueryDigits(q);
    if (!digits) return null;
    const positions = []; // index in str of each digit
    for (let i = 0; i < str.length; i++) if (/\d/.test(str[i])) positions.push(i);
    const at = positions.map((i) => str[i]).join("").indexOf(digits);
    if (at < 0) return null;
    const start = positions[at];
    const end = positions[at + digits.length - 1] + 1;
    return parts(str, start, end);
  }
  const at = str.toLowerCase().indexOf(q.toLowerCase());
  return at < 0 ? null : parts(str, at, at + q.length);
}

function parts(str, start, end) {
  return [
    { text: str.slice(0, start), match: false },
    { text: str.slice(start, end), match: true },
    { text: str.slice(end), match: false },
  ].filter((p) => p.text);
}

// The dropdown's footer: "Press Enter to see all 12 matches"
export function allMatchesText(total) {
  const n = Number(total ?? 0);
  return `Press Enter to see all ${n.toLocaleString("en-IN")} ${n === 1 ? "match" : "matches"}`;
}

// A list answer ({ items, total }) -> { items: the first 8 described, total }, in the API's order.
// describe(row) -> { key, name, phones: [], email, city, meta }
export function suggestionsFrom(res, describe) {
  const rows = Array.isArray(res?.items) ? res.items : [];
  return {
    items: rows.slice(0, SUGGESTIONS_SHOWN).map((row) => ({ ...describe(row), row })),
    total: Number(res?.total ?? rows.length),
  };
}

// The list query for suggestions: the page's filters with this search, first page of 10
export const suggestQuery = (filters, q) => ({ page: 1, page_size: SUGGEST_PAGE_SIZE, ...filters, search: q });

const text = (v) => (v == null || v === "" ? null : String(v));
const phoneList = (...values) => values.flat().map(text).filter(Boolean);

// ── What each list's rows show in a suggestion ──
export const describeWedding = (l) => ({
  key: l.id, name: text(l.name), phones: phoneList(l.phone_display ?? l.phone), email: text(l.email), city: text(l.city), meta: text(l.occasion),
});
export const describeWeddingPlan = (p) => ({
  key: p.id, name: text(p.name), phones: phoneList(p.phone), email: text(p.email), city: text(p.city || p.home_city), meta: text(p.plan_id),
});
// International has no names: the number is the title, the country the place
export const describeWhatsApp = (l) => ({
  key: l.id, name: null, phones: phoneList(l.phone), email: null, city: text(l.country), meta: null,
});
export const describeVendorToKoc = (l, { showVendor = false } = {}) => ({
  key: l.id, name: text(l.name), phones: phoneList(l.phone), email: text(l.email), city: text(l.city), meta: showVendor ? text(l.vendor_name) : null,
});
// Dhruva → KOC: every phone number; the venue as the place
export const describeDhruva = (l, phonesOf) => ({
  key: l.id, name: text(l.name), phones: phoneList(phonesOf(l)), email: null, city: text(l.venue), meta: text(l.event_type),
});
// KOC → Dhruva: the page's display values ({ name, phone, email, city, branch })
export const describeKocToDhruva = (l, display) => ({
  key: l.lead_key, name: text(display.name), phones: phoneList(display.phone), email: text(display.email),
  city: text(display.city ?? display.branch?.city), meta: text(display.branch?.name),
});
