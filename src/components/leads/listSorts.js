// Sort choices of the lists whose "Newest first" / "Oldest first" must match docs/API_REFERENCE.md
// section 24 (default order of the lists: newest first). Pure, no React. Value: "<sort>:<order>".

// Wedding (/wedding-leads): newest first is sort=submitted_at, order=desc
export const WEDDING_SORTS = [
  { value: "submitted_at:desc", label: "Newest first" },
  { value: "submitted_at:asc", label: "Oldest first" },
  { value: "event_date:asc", label: "Event date (soonest)" },
  { value: "budget_amount:desc", label: "Budget (highest)" },
  { value: "name:asc", label: "Name A–Z" },
];

// KOC → Dhruva (/koc-to-dhruva/leads): "Received" (sort=received) is when the lead arrived
export const KOC_TO_DHRUVA_SORTS = [
  { value: "received:desc", label: "Newest first" },
  { value: "received:asc", label: "Oldest first" },
  { value: "event_date:asc", label: "Event date (soonest)" },
  { value: "quantity_required:desc", label: "Quantity (largest)" },
];

// "<sort>:<order>" -> { sort, order } for the list and export queries ("" -> {})
export function sortParams(value) {
  if (!value) return {};
  const [sort, order] = value.split(":");
  return { sort, order };
}
