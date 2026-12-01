import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { apiRequest, clearCache, hasFreshAnswer, setAccessToken } from "./client.js";

// Brief reuse: no refetch when coming back to a page within a few seconds, one request for
// identical GETs in flight, and any change (POST / PATCH / DELETE) makes the next GET ask again.

const realFetch = globalThis.fetch;
const hadWindow = "window" in globalThis;
let calls = [];
const answer = (body) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

beforeEach(() => {
  globalThis.window ??= globalThis;
  setAccessToken("token");
  clearCache();
  calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method ?? "GET" });
    return answer({ n: calls.length });
  };
});
afterAll(() => {
  globalThis.fetch = realFetch;
  if (!hadWindow) delete globalThis.window;
  setAccessToken(null);
});

describe("GET reuse", () => {
  test("identical GETs in flight share one request", async () => {
    const [a, b] = await Promise.all([apiRequest("/things"), apiRequest("/things")]);
    expect(calls).toHaveLength(1);
    expect(a).toEqual(b);
  });
  test("the same GET again within a few seconds reuses the answer", async () => {
    await apiRequest("/things", { query: { page: 1 } });
    const again = await apiRequest("/things", { query: { page: 1 } });
    expect(calls).toHaveLength(1);
    expect(again).toEqual({ n: 1 });
    await apiRequest("/things", { query: { page: 2 } }); // another page: its own request
    expect(calls).toHaveLength(2);
  });
  test("a change makes the next GET ask the server", async () => {
    await apiRequest("/things");
    await apiRequest("/things/1", { method: "PATCH", body: { a: 1 } });
    await apiRequest("/things");
    expect(calls.map((c) => c.method)).toEqual(["GET", "PATCH", "GET"]);
  });
  test("refresh=true always asks the server", async () => {
    await apiRequest("/analytics/x", { query: { refresh: true } });
    await apiRequest("/analytics/x", { query: { refresh: true } });
    expect(calls).toHaveLength(2);
  });
});

describe("reuse windows (reuseMs)", () => {
  const realNow = Date.now;
  let now = 1_000_000;
  beforeEach(() => { now = 1_000_000; Date.now = () => now; });
  afterAll(() => { Date.now = realNow; });

  test("the default 10 s; a longer window reuses longer; 0 always asks", async () => {
    await apiRequest("/things");
    now += 11_000;
    await apiRequest("/things"); // past 10 s: asks
    expect(calls).toHaveLength(2);
    now += 20_000;
    await apiRequest("/things", { reuseMs: 25_000 }); // 20 s old, 25 s window: reused
    expect(calls).toHaveLength(2);
    expect(hasFreshAnswer("/things", { reuseMs: 25_000 })).toBe(true);
    expect(hasFreshAnswer("/things")).toBe(false); // the default 10 s has passed
    await apiRequest("/things", { reuseMs: 0 });
    expect(calls).toHaveLength(3);
  });
  test("a change or a logout (clearCache) ends every window at once", async () => {
    await apiRequest("/vendors", { reuseMs: 60_000 });
    await apiRequest("/vendors/9", { method: "PATCH", body: { name: "New" } });
    await apiRequest("/vendors", { reuseMs: 60_000 });
    expect(calls.map((c) => c.method)).toEqual(["GET", "PATCH", "GET"]);
    clearCache();
    expect(hasFreshAnswer("/vendors", { reuseMs: 60_000 })).toBe(false);
    await apiRequest("/vendors", { reuseMs: 60_000 });
    expect(calls).toHaveLength(4);
  });
});
