import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { AuthContext } from "./context.js";
import { canEdit, isViewer, seesAdminData } from "./permissions.js";
import { endSession, savedUser, saveUser } from "./session.js";
import { apiRequest, hasFreshAnswer, peek, REFERENCE_REUSE_MS, setAccessToken } from "../api/client.js";
import { getNotificationUnreadCount } from "../api/notifications.js";
import { getFollowUpReminders } from "../api/reminders.js";
import { listVendors } from "../api/vendors.js";
import DashboardLayout from "../components/layout/DashboardLayout.jsx";

// Logout, then another login (another role) in the same tab: the new login never sees the previous
// user's menus, bell count or reused answers (the bell's 25 s and the reference data's 60 s reuse
// included). Logout runs endSession(), as AuthProvider does.

const ADMIN = { id: 1, role: "admin", name: "Admin User", email: "admin@example.in" };
const VENDOR = { id: 3, role: "vendor", name: "Vendor User", email: "vendor@example.in", vendor: { id: 9, name: "Kraftyz" }, sources: ["spin"] };
const DHRUVA = { id: 4, role: "dhruva", name: "Dhruva User", email: "dhruva@example.in" };
const authFor = (user) => ({
  user, isAdmin: user?.role === "admin", isViewer: isViewer(user), canEdit: canEdit(user), seesAll: seesAdminData(user),
  isVendor: user?.role === "vendor", isDhruva: user?.role === "dhruva", vendor: user?.vendor ?? null,
  canSeeLeads: seesAdminData(user) || (user?.role === "vendor" && Boolean(user?.vendor)), isReady: true,
  login: async () => {}, logout: async () => {},
});
const frame = (user, path = "/dashboard") => renderToString(
  <AuthContext.Provider value={authFor(user)}>
    <MemoryRouter initialEntries={[path]}><DashboardLayout title="Dashboard">page</DashboardLayout></MemoryRouter>
  </AuthContext.Provider>,
);
const menu = (html) => ["Team", "Settings"].filter((label) => html.includes(`>${label}<`));

const realFetch = globalThis.fetch;
const hadWindow = "window" in globalThis;
const hadStorage = "sessionStorage" in globalThis;
const FOLLOW_UPS = { days: 7, sources: ["spin", "whatsapp", "wedding", "wedding_planner"] };
beforeAll(async () => {
  globalThis.window ??= globalThis;
  if (!hadStorage) {
    const store = new Map();
    globalThis.sessionStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  }
  setAccessToken("admin-token");
  globalThis.fetch = async (url) => {
    const path = new URL(String(url), "http://x").pathname;
    const body = path.endsWith("/unread-count") ? { unread_count: 7 } : path.endsWith("/follow-ups") ? { items: [], counts: { overdue: 2 } } : [{ id: 1, name: "Phodeo" }];
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  };
  // The admin's session: saved user, the bell's answers and reference data, all reusable
  saveUser(ADMIN);
  await Promise.all([getNotificationUnreadCount(), getFollowUpReminders(FOLLOW_UPS), listVendors(), apiRequest("/branches", { reuseMs: REFERENCE_REUSE_MS })]);
});
afterAll(() => {
  globalThis.fetch = realFetch;
  if (!hadWindow) delete globalThis.window;
  if (!hadStorage) delete globalThis.sessionStorage;
  setAccessToken(null);
});

describe("logout, then another login: nothing of the previous user shows", () => {
  test("before logout: the admin's menus and bell count (reused answer)", () => {
    const html = frame(ADMIN);
    expect(menu(html)).toEqual(["Team", "Settings"]);
    expect(html).toContain("Notifications, 7 unread");
    expect(getFollowUpReminders.reusable(FOLLOW_UPS)).toBe(true);
    expect(hasFreshAnswer("/vendors", { reuseMs: REFERENCE_REUSE_MS })).toBe(true);
  });
  test("logout forgets the saved user and every cached or reused answer", () => {
    endSession();
    expect(savedUser()).toBeNull();
    expect(getNotificationUnreadCount.reusable()).toBeUndefined();
    expect(getFollowUpReminders.reusable(FOLLOW_UPS)).toBe(false);
    for (const path of ["/vendors", "/branches"]) {
      expect(hasFreshAnswer(path, { reuseMs: REFERENCE_REUSE_MS })).toBe(false);
      expect(peek(path)).toBeUndefined();
    }
  });
  test("a vendor login next: its own menus, no admin menus, no admin bell count", () => {
    const html = frame(VENDOR);
    expect(menu(html)).toEqual(["Settings"]); // vendors: Settings, never Team
    expect(html).not.toContain("Admin User");
    expect(html).not.toContain("7 unread");
  });
  test("a Dhruva login next: the Dhruva menu only", () => {
    const html = frame(DHRUVA, "/dhruva-leads");
    expect(menu(html)).toEqual([]);
    expect(html).not.toContain("Admin User");
    expect(html).not.toContain("unread");
  });
});
