import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import {
  SUGGESTIONS_SHOWN,
  allMatchesText,
  describeDhruva,
  describeKocToDhruva,
  describeVendorToKoc,
  describeWedding,
  describeWeddingPlan,
  describeWhatsApp,
  isPhoneQuery,
  matchParts,
  phoneQueryDigits,
  suggestQuery,
  suggestionsFrom,
} from "./searchMatch.js";
import { SuggestionList } from "./LeadSearch.jsx";
import LeadFilterBar from "./LeadFilterBar.jsx";

// Search in lead lists (docs section 23)

const marked = (parts) => parts?.filter((p) => p.match).map((p) => p.text).join("");

describe("phone-like text", () => {
  test("digits with spaces, +, -, brackets or dots, 3 or more digits", () => {
    for (const q of ["958422", "95842 21234", "95842-21234", "+91 95842 21234", "(958) 422.1234", "123"]) expect(isPhoneQuery(q)).toBe(true);
    for (const q of ["12", "KOC-QP6J5A", "nitesh", "98a45", ""]) expect(isPhoneQuery(q)).toBe(false);
  });
  test("an Indian prefix typed in front is dropped, as the API does", () => {
    expect(phoneQueryDigits("958422")).toBe("958422");
    expect(phoneQueryDigits("95842-21234")).toBe("9584221234");
    expect(phoneQueryDigits("+91 95842 21234")).toBe("9584221234");
    expect(phoneQueryDigits("+919584221234")).toBe("9584221234");
    expect(phoneQueryDigits("0091 95842 21234")).toBe("9584221234");
    expect(phoneQueryDigits("91 95842")).toBe("95842");
    expect(phoneQueryDigits("09584221234")).toBe("9584221234");
    expect(phoneQueryDigits("919584221234")).toBe("9584221234");
    expect(phoneQueryDigits("91958")).toBe("91958"); // "91" only goes before 10 more digits
    expect(phoneQueryDigits("+91 9")).toBe("");
    expect(phoneQueryDigits("KOC-65")).toBe("");
  });
});

describe("highlighting", () => {
  test("phones: digits only, mapped back onto the formatted number", () => {
    expect(marked(matchParts("+91 98450 12345", "98450", { phone: true }))).toBe("98450");
    expect(marked(matchParts("+91 98450 12345", "50 123", { phone: true }))).toBe("50 123");
    expect(marked(matchParts("9845012345", "+91 98450-12345", { phone: true }))).toBe("9845012345");
    expect(marked(matchParts("+91 98450 12345", "098450", { phone: true }))).toBe("98450");
    expect(matchParts("+91 98450 12345", "nitesh", { phone: true })).toBeNull(); // other text never matches phones
    expect(matchParts("+91 98450 12345", "77777", { phone: true })).toBeNull();
  });
  test("name, email and city: any case, the first match", () => {
    expect(matchParts("Nitesh Mahawar", "NI")).toEqual([
      { text: "Ni", match: true },
      { text: "tesh Mahawar", match: false },
    ]);
    expect(marked(matchParts("Amit Nitesh", "nitesh"))).toBe("Nitesh");
    expect(marked(matchParts("ravi@example.in", "EXAMPLE"))).toBe("example");
    expect(matchParts("Mysuru", "bengaluru")).toBeNull();
    expect(matchParts("", "x")).toBeNull();
    expect(matchParts("Mysuru", "  ")).toBeNull();
  });
});

describe("suggestions", () => {
  test("ask for a page of 10 with the page's filters and this search; show the first 8 in the API's order", () => {
    expect(suggestQuery({ search: "old", update_status: ["converted"] }, "ni")).toEqual({
      page: 1, page_size: 10, search: "ni", update_status: ["converted"],
    });
    const rows = Array.from({ length: 10 }, (_, i) => ({ id: i + 1, name: `Lead ${i + 1}` }));
    const s = suggestionsFrom({ items: rows, total: 37 }, describeWedding);
    expect(SUGGESTIONS_SHOWN).toBe(8);
    expect(s.total).toBe(37);
    expect(s.items.map((x) => x.key)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(s.items[0].row).toBe(rows[0]);
    expect(suggestionsFrom(null, describeWedding)).toEqual({ items: [], total: 0 });
  });
  test("footer", () => {
    expect(allMatchesText(1)).toBe("Press Enter to see all 1 match");
    expect(allMatchesText(1234)).toBe("Press Enter to see all 1,234 matches");
  });
  test("what each list shows", () => {
    expect(describeWedding({ id: 1, name: "Asha", phone_display: "+91 98450 12345", email: "a@x.in", city: "Mysuru", occasion: "Wedding" }))
      .toEqual({ key: 1, name: "Asha", phones: ["+91 98450 12345"], email: "a@x.in", city: "Mysuru", meta: "Wedding" });
    expect(describeWeddingPlan({ id: 2, name: null, phone: "9845012345", home_city: "Pune", plan_id: "KOC-QP6J5A" }))
      .toMatchObject({ key: 2, name: null, phones: ["9845012345"], city: "Pune", meta: "KOC-QP6J5A" });
    expect(describeWhatsApp({ id: 3, phone: "+971 50 123 4567", country: "UAE" })).toMatchObject({ name: null, phones: ["+971 50 123 4567"], city: "UAE" });
    expect(describeVendorToKoc({ id: 4, name: "Ravi", phone: "9845012345", city: "Hubli", vendor_name: "Phodeo" }, { showVendor: true }).meta).toBe("Phodeo");
    expect(describeVendorToKoc({ id: 4, name: "Ravi", vendor_name: "Phodeo" }).meta).toBeNull();
    expect(describeDhruva({ id: 5, name: "Meera", venue: "Palace grounds" }, () => ["9845012345", "9000000002"]).phones).toEqual(["9845012345", "9000000002"]);
    expect(describeKocToDhruva({ lead_key: "crm-7" }, { name: "Kiran", phone: "9845012345", email: null, city: null, branch: { name: "Chamrajpet store", city: "Bengaluru" } }))
      .toEqual({ key: "crm-7", name: "Kiran", phones: ["9845012345"], email: null, city: "Bengaluru", meta: "Chamrajpet store" });
  });
});

describe("dropdown", () => {
  const items = [
    { key: 1, name: "Nitesh Mahawar", phones: ["+91 98450 12345"], email: "nitesh@example.in", city: "Mysuru", meta: "Mysore store" },
    { key: 2, name: null, phones: ["+91 98450 99999"], email: null, city: "UAE", meta: null },
  ];
  test("the names and phone digits highlighted, then the footer with every match", () => {
    const html = renderToString(<SuggestionList query="98450" items={items} total={42} loading={false} />);
    expect(html.match(/<mark/g)?.length).toBe(2); // both phones (one is a title: International has no names)
    expect(html).toContain("98450</mark>");
    expect(html).toContain("Press Enter to see all 42 matches");
    const byName = renderToString(<SuggestionList query="nit" items={items} total={2} loading={false} />);
    expect(byName).toContain("Nit</mark>");
    expect(byName).toContain("nit</mark>"); // the email too
  });
  test("no matches: a line, no footer", () => {
    const html = renderToString(<SuggestionList query="zz" items={[]} total={0} loading={false} />);
    expect(html).toContain("No leads match");
    expect(html).not.toContain("Press Enter");
  });
});

describe("Sort while searching", () => {
  const props = { source: "wedding", update: () => {}, clear: () => {}, apply: () => {}, clearFilters: () => {}, count: 0, options: {}, isAdmin: true,
    sorts: [{ value: "submitted_at:desc", label: "Newest first" }], sortValue: "submitted_at:desc", placeholder: "Search…" };
  test("a search shows Best match (the API ranks); no search, the chosen sort", () => {
    const searching = renderToString(<LeadFilterBar {...props} filters={{ search: "ni" }} suggest={{ fetch: async () => ({ items: [], total: 0 }) }} />);
    expect(searching).toContain("Best match");
    expect(searching).toMatch(/<select[^>]*disabled/);
    expect(searching).toContain('role="combobox"');
    const plain = renderToString(<LeadFilterBar {...props} filters={{}} />);
    expect(plain).toContain("Newest first");
    expect(plain).not.toContain("Best match");
  });
});
