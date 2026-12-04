import { useCallback, useEffect, useRef, useState } from "react";

// How every lead list loads (docs/API_REFERENCE.md section 28: the total comes with the first page).
// One request per filters + sort + page size + page; nothing is appended and no older answer is
// shown as if it were current, so rows and the total never "trickle in":
//   - the page goes back to 1 in the same render as a filter change (no request for the old page);
//   - a cached answer is shown only when it is exactly this request's and fresh (peekFresh);
//     otherwise the previous rows stay, dimmed, with loading = true until the answer comes;
//   - an answer that arrives after a newer request started is dropped.

// One answer for `key`. load() -> Promise; peek() -> the fresh cached answer or undefined.
// keep: show the previous answer (dimmed) while the next one loads (lists); false = null (stats).
// -> { data, setData, loading, error }
export function useLoaded({ enabled = true, key, load, peek, reloadKey = 0, keep = true }) {
  // The latest load / peek, for the request effect below (kept up to date before it runs)
  const fns = useRef({ load, peek });
  useEffect(() => {
    fns.current = { load, peek };
  });
  const [state, setState] = useState(() => {
    const cached = enabled ? peek?.() : undefined;
    return { data: cached ?? null, loading: !cached, error: null };
  });
  const latest = useRef(0);

  useEffect(() => {
    if (!enabled) return undefined;
    const id = ++latest.current;
    const cached = fns.current.peek?.();
    setState((s) => ({ data: cached ?? (keep ? s.data : null), loading: !cached, error: cached ? null : s.error }));
    fns.current
      .load()
      .then((data) => latest.current === id && setState({ data, loading: false, error: null }))
      .catch((error) => latest.current === id && setState((s) => ({ ...s, loading: false, error })));
    return () => {
      // a newer request (or leaving the page) makes this answer stale
      if (latest.current === id) latest.current += 1;
    };
  }, [enabled, key, reloadKey, keep]);

  const setData = useCallback((next) => setState((s) => ({ ...s, data: typeof next === "function" ? next(s.data) : next })), []);
  return { ...state, setData };
}

// A paged list. key: everything but the page (filters, sort, page size) as a string.
// load(page) / peek(page). -> { page, setPage, data, setData, loading, error }
// The page shown: the one picked for these filters, else 1 (a filter change resets it at once)
export const currentPage = (at, key) => (at?.key === key ? at.page : 1);

export function usePagedList({ enabled = true, key, load, peek, reloadKey = 0 }) {
  const [at, setAt] = useState({ key, page: 1 });
  const page = currentPage(at, key);
  const setPage = useCallback((n) => setAt({ key, page: typeof n === "function" ? n(page) : n }), [key, page]);
  const answer = useLoaded({
    enabled,
    key: `${key}#${page}`,
    load: () => load(page),
    peek: peek ? () => peek(page) : undefined,
    reloadKey,
  });
  return { page, setPage, ...answer };
}
