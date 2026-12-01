import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router";
import DhruvaBulkUploadDialog from "./DhruvaBulkUploadDialog.jsx";

// Dhruva → KOC bulk upload (docs section 13): admins get the 15 template columns, Dhruva logins the
// 5 lead columns only (the preview's admin_only_columns note is covered in dhruvaUtils.test.js)
const render = (props) =>
  renderToString(
    <MemoryRouter initialEntries={["/dhruva-leads"]}>
      <DhruvaBulkUploadDialog onClose={() => {}} onImported={() => {}} {...props} />
    </MemoryRouter>,
  );

describe("Dhruva bulk upload dialog: template columns per login", () => {
  test("admins: the 15 columns, KOC columns included", () => {
    const html = render({ isAdmin: true });
    expect(html).toContain("The template&#x27;s <!-- -->15<!-- --> columns");
    for (const text of ["WhatsApp status", "Needs Dhruva intervention", "Quoted amount", "Follow-up date"]) expect(html).toContain(text);
  });
  test("Dhruva logins: the 5 lead columns; no admin-only columns", () => {
    const html = render({ isAdmin: false });
    expect(html).toContain("The template&#x27;s <!-- -->5<!-- --> columns");
    expect(html).toContain("Name, Phone numbers, Event date, Event type, Venue");
    for (const text of ["WhatsApp status", "Needs Dhruva intervention", "Quoted amount", "Follow-up date"]) expect(html).not.toContain(text);
    expect(html).toContain("filled in by admins");
  });
});
