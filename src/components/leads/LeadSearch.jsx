import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { ListSkeleton } from "../shared/Skeleton.jsx";
import { allMatchesText, DEBOUNCE_MS, matchParts, MIN_QUERY } from "./searchMatch.js";

// Search box with live suggestions (docs/API_REFERENCE.md section 23). Typing filters the table
// (LeadFilterBar, after a pause); the dropdown shows the API's ranked results, up to 8, with the match
// highlighted in the name, phone digits, email and city, and how many leads match in all.
//   fetchSuggestions(q) -> Promise<{ items: [{ key, name, phones, email, city, meta, row }], total }>
//   onPick(item): open that lead (the typed text stays the search)
//   onSubmit(text): Enter without a highlighted suggestion: search the table now
export default function LeadSearch({ value, onChange, fetchSuggestions, onPick, onSubmit, placeholder = "Search leads…" }) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState({ items: [], total: 0 });
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const box = useRef(null);
  const fetchRef = useRef(fetchSuggestions);
  fetchRef.current = fetchSuggestions;
  const query = value.trim();
  const items = result.items;

  // Suggestions, a moment after typing pauses
  useEffect(() => {
    if (query.length < MIN_QUERY) {
      setResult({ items: [], total: 0 });
      setLoading(false);
      return undefined;
    }
    let alive = true;
    setLoading(true);
    const t = setTimeout(() => {
      fetchRef.current(query)
        .then((r) => alive && setResult({ items: r?.items ?? [], total: r?.total ?? 0 }))
        .catch(() => alive && setResult({ items: [], total: 0 }))
        .finally(() => alive && setLoading(false));
    }, DEBOUNCE_MS);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [query]);

  useEffect(() => setActive(-1), [result]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => box.current && !box.current.contains(e.target) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const choose = (item) => {
    setOpen(false);
    onPick?.(item);
  };

  const showList = open && query.length >= MIN_QUERY;

  return (
    <div ref={box} className="relative w-full">
      <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
      <input
        type="text"
        role="combobox"
        aria-expanded={showList}
        aria-autocomplete="list"
        aria-label={placeholder}
        value={value}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActive((a) => Math.min(a + 1, items.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, -1));
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (showList && active >= 0 && items[active]) choose(items[active]);
            else {
              setOpen(false); // the table shows every match
              onSubmit?.(value);
            }
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        placeholder={placeholder}
        className="w-full rounded-full border border-gray-200 bg-white py-2 pl-10 pr-9 text-sm outline-none transition placeholder:text-gray-400 focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20"
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange("")}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
        >
          <X size={14} />
        </button>
      )}

      {showList && (
        <SuggestionList
          query={query}
          items={items}
          total={result.total}
          loading={loading}
          active={active}
          onHover={setActive}
          onChoose={choose}
        />
      )}
    </div>
  );
}

// One value with its match highlighted (or as it is)
export function Marked({ value, query, phone = false }) {
  const parts = matchParts(value, query, { phone });
  if (!parts) return <>{value}</>;
  return (
    <>
      {parts.map((p, i) =>
        p.match ? (
          <mark key={i} className="rounded bg-amber-100 px-0.5 text-inherit">{p.text}</mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

// The dropdown: up to 8 suggestions in the API's order, then "Press Enter to see all N matches"
export function SuggestionList({ query, items, total, loading, active = -1, onHover, onChoose }) {
  return (
    <div className="absolute left-0 right-0 z-30 mt-2 overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-gray-100 sm:min-w-[340px]">
      <p className="border-b border-gray-100 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400">Best matches</p>
      {loading && !items.length && <ListSkeleton rows={3} label="Searching" />}
      <ul role="listbox" className="max-h-96 overflow-y-auto p-1.5">
        {items.map((s, i) => {
          const [firstPhone, ...otherPhones] = s.phones ?? [];
          const title = s.name ?? firstPhone ?? "Unnamed lead";
          const titleIsPhone = !s.name && Boolean(firstPhone);
          const phones = titleIsPhone ? otherPhones : (s.phones ?? []);
          const details = [
            ...phones.map((p) => ({ key: `p-${p}`, value: p, phone: true })),
            s.email && { key: "email", value: s.email },
            s.city && { key: "city", value: s.city },
          ].filter(Boolean);
          return (
            <li key={s.key} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => onHover?.(i)}
                onClick={() => onChoose?.(s)}
                className={`w-full rounded-xl px-3 py-2.5 text-left transition ${i === active ? "bg-brand-50" : "hover:bg-gray-50"}`}
              >
                <span className="flex items-center justify-between gap-3">
                  <span className="truncate text-sm font-semibold text-gray-900">
                    <Marked value={title} query={query} phone={titleIsPhone} />
                  </span>
                  {s.meta && <span className="shrink-0 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800">{s.meta}</span>}
                </span>
                {details.length > 0 && (
                  <span className="mt-0.5 block truncate text-xs text-gray-500">
                    {details.map((d, j) => (
                      <span key={d.key}>
                        {j > 0 && " · "}
                        <Marked value={d.value} query={query} phone={d.phone} />
                      </span>
                    ))}
                  </span>
                )}
              </button>
            </li>
          );
        })}
        {!loading && !items.length && <li className="px-3 py-4 text-sm text-gray-500">No leads match “{query}”.</li>}
      </ul>
      {items.length > 0 && (
        <p className="border-t border-gray-100 bg-gray-50 px-4 py-2 text-[11px] text-gray-500">{allMatchesText(total)}</p>
      )}
    </div>
  );
}
