import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { AuthContext } from "./context.js";
import { refusedRefreshMessage, savedUser, saveUser, setSessionNotice, takeSessionNotice } from "./session.js";
import { apiRequest, clearCache, getAccessToken, setAccessToken, setRefreshRetryDelays, setSessionExpiredHandler } from "../api/client.js";
import { restoreSession } from "../api/auth.js";
import Login from "../pages/Login.jsx";

// Reloading a page: the access token is gone (memory only), the refresh cookie gets a new one.
// Only a 401 from /auth/refresh signs the user out; 403 (e.g. "Origin not allowed") signs out with
// a message naming what to add to CORS_ORIGINS; 5xx or no network keeps the user and tries again.

const realFetch = globalThis.fetch;
const hadWindow = "window" in globalThis;
const hadStorage = "sessionStorage" in globalThis;
const ADMIN = { id: 1, role: "admin", name: "Admin User", email: "admin@example.in" };
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let refreshAnswers = []; // what /auth/refresh answers, in turn (the last one repeats)
let calls = [];
let expired = [];

beforeAll(() => {
  globalThis.window ??= globalThis;
  if (!hadStorage) {
    const store = new Map();
    globalThis.sessionStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  }
  setRefreshRetryDelays([0, 0, 0]);
});
beforeEach(() => {
  setAccessToken(null); // a reload: no token in memory
  clearCache();
  saveUser(ADMIN); // the saved user of this tab
  calls = [];
  expired = [];
  setSessionExpiredHandler((outcome) => expired.push(outcome));
  globalThis.fetch = async (url, init = {}) => {
    const path = new URL(String(url), "http://x").pathname;
    calls.push(path);
    if (path.endsWith("/auth/refresh")) {
      const next = refreshAnswers.length > 1 ? refreshAnswers.shift() : refreshAnswers[0];
      if (next === "network") throw new TypeError("Failed to fetch");
      return next();
    }
    const auth = init.headers?.Authorization;
    return auth === "Bearer fresh" ? json(200, { items: [1, 2] }) : json(401, { detail: "Not authenticated" });
  };
});
afterAll(() => {
  globalThis.fetch = realFetch;
  setRefreshRetryDelays([400, 1200, 2500]);
  setSessionExpiredHandler(null);
  setAccessToken(null);
  saveUser(null);
  if (!hadWindow) delete globalThis.window;
  if (!hadStorage) delete globalThis.sessionStorage;
});

describe("reload with a valid refresh cookie", () => {
  test("a new token: the page's request goes through, still signed in", async () => {
    refreshAnswers = [() => json(200, { access_token: "fresh", token_type: "bearer" })];
    const outcome = await restoreSession();
    expect(outcome.status).toBe("ok");
    expect(await apiRequest("/crm/leads")).toEqual({ items: [1, 2] });
    expect(expired).toEqual([]);
    expect(savedUser()).toEqual(ADMIN);
  });
  test("the page's own requests share the one refresh (the cookie rotates on every use)", async () => {
    refreshAnswers = [() => json(200, { access_token: "fresh" })];
    await Promise.all([restoreSession(), apiRequest("/a"), apiRequest("/b"), apiRequest("/c")]);
    expect(calls.filter((p) => p.endsWith("/auth/refresh"))).toHaveLength(1);
    expect(expired).toEqual([]);
  });
});

describe("reload with an invalid refresh cookie", () => {
  test("401: signed out, to the login page", async () => {
    refreshAnswers = [() => json(401, { detail: "Invalid refresh token" })];
    expect((await restoreSession()).status).toBe("signed_out");
    await expect(apiRequest("/crm/leads")).rejects.toMatchObject({ status: 401 });
    expect(expired.map((o) => o.status)).toEqual(["signed_out"]);
    expect(getAccessToken()).toBeNull();
  });
  test("403 Origin not allowed: signed out, with the address to add to CORS_ORIGINS", async () => {
    refreshAnswers = [() => json(403, { detail: "Origin not allowed" })];
    const outcome = await restoreSession();
    expect(outcome).toMatchObject({ status: "forbidden", detail: "Origin not allowed" });
    const text = refusedRefreshMessage(outcome, "https://crm.kingofcards.in");
    expect(text).toStartWith("Origin not allowed");
    expect(text).toContain('Add "https://crm.kingofcards.in" to CORS_ORIGINS');
    expect(refusedRefreshMessage({ status: "forbidden", detail: "Something else" }, "https://x")).toBe("Your session couldn't be renewed: Something else");
  });
});

describe("the backend briefly unreachable: still signed in", () => {
  test("502 then a token: tried again, signed in", async () => {
    refreshAnswers = [() => json(502, "Bad gateway"), () => json(200, { access_token: "fresh" })];
    expect((await restoreSession()).status).toBe("ok");
    expect(calls.filter((p) => p.endsWith("/auth/refresh"))).toHaveLength(2);
  });
  test("no network every time: not signed out, the request fails with the server message", async () => {
    refreshAnswers = ["network"];
    expect((await restoreSession()).status).toBe("unavailable");
    expect(calls.filter((p) => p.endsWith("/auth/refresh"))).toHaveLength(4); // 1 + 3 tries
    await expect(apiRequest("/crm/leads")).rejects.toMatchObject({ status: 0 });
    expect(expired).toEqual([]);
    expect(savedUser()).toEqual(ADMIN);
  });
  test("500: the same", async () => {
    refreshAnswers = [() => json(500, { detail: "Internal Server Error" })];
    expect((await restoreSession()).status).toBe("unavailable");
    await expect(apiRequest("/crm/leads")).rejects.toMatchObject({ status: 500, message: "Internal Server Error" });
    expect(expired).toEqual([]);
  });
});

describe("the login page", () => {
  const auth = { user: null, isReady: true, login: async () => {} };
  const page = () => renderToString(
    <AuthContext.Provider value={auth}><MemoryRouter initialEntries={["/login"]}><Login /></MemoryRouter></AuthContext.Provider>,
  );
  test("shows why the session ended, once", () => {
    setSessionNotice("Origin not allowed: add it");
    expect(page()).toContain("Origin not allowed: add it");
    expect(takeSessionNotice()).toBe("");
    expect(page()).not.toContain("Origin not allowed");
  });
});
