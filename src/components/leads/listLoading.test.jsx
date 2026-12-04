import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { currentPage, usePagedList } from "./usePagedList.js";

// Filtered lists showed a few leads, then more, with the count growing (OHP feedback): an older
// cached answer was shown as if current, then replaced. Now (usePagedList.js): one request per
// filters + page, a cached answer only when it is exactly that request's and fresh (peekFresh),
// and the page goes back to 1 together with a filter change.

describe("the page follows the filters", () => {
  test("a filter change shows page 1 at once (no request for the old page)", () => {
    const at = { key: "update_status=interested", page: 3 };
    expect(currentPage(at, "update_status=interested")).toBe(3);
    expect(currentPage(at, "update_status=interested&branch=2")).toBe(1);
    expect(currentPage(undefined, "x")).toBe(1);
  });
});

describe("the first render", () => {
  function List({ peek }) {
    const { page, data, loading } = usePagedList({ key: "k", load: () => new Promise(() => {}), peek });
    return <p>{`page ${page} · ${loading ? "loading" : "ready"} · ${data ? `${data.items.length} of ${data.total}` : "no rows"}`}</p>;
  }
  test("a fresh answer for exactly this request: shown, total from the API", () => {
    const html = renderToString(<List peek={(p) => (p === 1 ? { items: [1, 2, 3], total: 25 } : undefined)} />);
    expect(html).toContain("page 1 · ready · 3 of 25");
  });
  test("none: the loading state, no rows (nothing older is shown)", () => {
    expect(renderToString(<List peek={() => undefined} />)).toContain("page 1 · loading · no rows");
  });
});

// The real client (other test files replace ./client.js for the whole run; ?real bypasses that)
describe("peekFresh: only the answer the request would get", () => {
  let client;
  const realFetch = globalThis.fetch;
  const hadWindow = "window" in globalThis;
  let calls = 0;
  beforeAll(async () => {
    globalThis.window ??= globalThis;
    globalThis.sessionStorage ??= { getItem: () => null, setItem: () => {}, removeItem: () => {} };
    client = await import("../../api/client.js?real");
    client.setAccessToken("list-loading-test");
    globalThis.fetch = async () => {
      calls += 1;
      return new Response(JSON.stringify({ items: [{ id: calls }], total: 15 }), { status: 200, headers: { "content-type": "application/json" } });
    };
  });
  afterAll(() => {
    globalThis.fetch = realFetch;
    client.clearCache();
    if (!hadWindow) delete globalThis.window;
  });

  test("same request, nothing changed since: the cached answer; another query or after a save: none", async () => {
    const query = { update_status: "interested", page: 1 };
    await client.apiRequest("/spin-leads", { query });
    expect(client.peekFresh("/spin-leads", query)).toEqual({ items: [{ id: 1 }], total: 15 });
    expect(client.peekFresh("/spin-leads", { ...query, page: 2 })).toBeUndefined();
    // a second request in the window reuses the same answer: no second fetch, nothing changes
    await client.apiRequest("/spin-leads", { query });
    expect(calls).toBe(1);
    client.markDataChanged(); // any save
    expect(client.peekFresh("/spin-leads", query)).toBeUndefined();
    expect(client.peek("/spin-leads", query)).toBeDefined(); // reference data may still use the old answer
  });
});
