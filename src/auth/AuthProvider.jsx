import { useCallback, useEffect, useMemo, useState } from "react";
import * as authApi from "../api/auth.js";
import { setSessionExpiredHandler } from "../api/client.js";
import { AuthContext } from "./context.js";
import { canEdit, isViewer, seesAdminData } from "./permissions.js";
import { endSession, refusedRefreshMessage, savedUser, saveUser, setSessionNotice } from "./session.js";

// Holds the logged-in user for the whole app.
//
// Fast start: the user from the last visit in this tab is shown straight away
// (from sessionStorage), so pages render immediately while the session is checked
// in the background. Only a refresh the backend refuses ends it (401 signed out; 403 e.g. this
// site's address isn't in CORS_ORIGINS, with a message on the login page). A backend that is briefly
// unreachable (5xx, restarting, no network) keeps the saved user; the next request tries again.

// After a refresh the backend refused: the message for the login page (403), then sign out
function noteRefused(outcome) {
  if (outcome?.status === "forbidden") {
    const origin = typeof window !== "undefined" ? window.location?.origin : "";
    setSessionNotice(refusedRefreshMessage(outcome, origin));
  }
}

export default function AuthProvider({ children }) {
  const [user, setUserState] = useState(savedUser);
  const [isReady, setIsReady] = useState(() => Boolean(savedUser()));

  const setUser = useCallback((next) => {
    setUserState(next);
    if (next) saveUser(next);
    else endSession();
  }, []);

  useEffect(() => {
    let cancelled = false;
    setSessionExpiredHandler((outcome) => {
      noteRefused(outcome);
      setUser(null);
    });

    (async () => {
      const outcome = await authApi.restoreSession();
      if (cancelled) return;
      if (outcome.status === "unavailable") {
        // The backend is briefly unreachable: stay signed in as the saved user (none: the login page)
      } else if (outcome.status !== "ok") {
        noteRefused(outcome);
        setUser(null);
      } else {
        try {
          const me = await authApi.getMe();
          if (!cancelled) setUser(me);
        } catch {
          // keep the saved user; the next request will retry the session
        }
      }
      if (!cancelled) setIsReady(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [setUser]);

  const login = useCallback(
    async (email, password) => {
      setSessionNotice(null);
      await authApi.login(email, password);
      const me = await authApi.getMe();
      setUser(me);
      return me;
    },
    [setUser],
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Even if the server call fails, clear the session locally
    } finally {
      setUser(null);
    }
  }, [setUser]);

  const value = useMemo(
    () => ({
      user,
      isAdmin: user?.role === "admin",
      // View only (docs section 16): sees what an admin sees, changes nothing
      isViewer: isViewer(user),
      // May change data at all (false only for view-only logins); see permissions.js
      canEdit: canEdit(user),
      // Sees admin data: admin columns, filters, fields and dashboard cards (admins and viewers)
      seesAll: seesAdminData(user),
      // Vendor logins see only their vendor's leads; one not linked to a vendor sees none
      isVendor: user?.role === "vendor",
      // Dhruva logins use only the Dhruva section (docs/API_REFERENCE.md section 13)
      isDhruva: user?.role === "dhruva",
      vendor: user?.vendor ?? null,
      canSeeLeads: seesAdminData(user) || (user?.role === "vendor" && Boolean(user?.vendor)),
      isReady,
      login,
      logout,
    }),
    [user, isReady, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
