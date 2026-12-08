import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router";
import DhruvaAddLeadDialog from "./DhruvaAddLeadDialog.jsx";

// Dhruva → KOC single add (docs sections 13 and 21): a lead already saved anywhere answers 409
// already_with_koc, shown as returned; there is no "Save anyway" (allow_duplicate changes nothing)
describe("Dhruva add lead dialog", () => {
  test("the form, without a Save anyway option", () => {
    const html = renderToString(
      <MemoryRouter>
        <DhruvaAddLeadDialog onClose={() => {}} onAdded={() => {}} />
      </MemoryRouter>,
    );
    expect(html).toContain("Add lead");
    expect(html).not.toContain("Save anyway");
  });
});
