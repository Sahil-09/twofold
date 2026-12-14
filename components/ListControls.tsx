"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import type { ListSort, ListState } from "@/lib/list";
import { PRIORITIES } from "@/lib/priority";
import type { Layout, Priority } from "@/lib/types";
import { Icon } from "./icons";
import { LayoutToggle } from "./LayoutToggle";

const SORTS: { value: ListSort; label: string }[] = [
  { value: "wanted", label: "Most wanted" },
  { value: "newest", label: "Newest first" },
  { value: "priceAsc", label: "Price: low to high" },
  { value: "priceDesc", label: "Price: high to low" },
];

type Filters = { priority: Priority | "all"; state: ListState; sort: ListSort };

/** The Stitch filter chip: a pill that lifts off the page, tinted while it holds a filter. */
function Select({
  label,
  value,
  onChange,
  active,
  block,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  active: boolean;
  block?: boolean;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`relative flex items-center rounded-full shadow-rest transition-colors ${
        active ? "bg-primary-fixed text-on-primary-fixed" : "bg-surface-lowest text-on-surface-variant"
      } ${block ? "w-full" : ""}`}
    >
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`cursor-pointer appearance-none rounded-full bg-transparent py-2.5 pl-3.5 pr-8 text-label-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
          block ? "w-full" : ""
        }`}
      >
        {children}
      </select>
      <Icon
        name="chevronDown"
        className={`pointer-events-none absolute right-2.5 h-4 w-4 ${
          active ? "text-on-primary-fixed-variant" : "text-outline"
        }`}
      />
    </span>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-label-md font-semibold text-outline">{label}</span>
      {children}
    </div>
  );
}

/** Search stays on the page; filters and sort slide in from the right. State lives in the URL. */
export function ListControls({
  total,
  shown,
  q,
  priority,
  state,
  sort,
  showState,
  showPriceSort,
  layout,
}: {
  total: number;
  shown: number;
  q: string;
  priority: Priority | "all";
  state: ListState;
  sort: ListSort;
  showState: boolean;
  showPriceSort: boolean;
  layout: Layout;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [text, setText] = useState(q);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  // The URL lands a beat after the tap, so a second quick tap would read the old URL and drop
  // the first filter. The pending set lives here instead.
  const pending = useRef<Filters>({ priority, state, sort });

  function write(patch: Partial<Filters> & { q?: string }) {
    const next = { q: text.trim(), ...pending.current, ...patch };
    pending.current = { priority: next.priority, state: next.state, sort: next.sort };

    // Tab and anything else in the URL survive; the four controls are rewritten whole.
    const search = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(next)) {
      if (!value || value === "all" || value === "wanted") search.delete(key);
      else search.set(key, value);
    }
    const query = search.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  // The overlay is portalled to <body> below: <main> animates a transform on entry, and a
  // transformed ancestor would make these fixed elements position against <main>, not the
  // viewport — flashing the closed sidebar into view for the length of that animation.
  useEffect(() => setMounted(true), []);

  // Keep the box and the pending set in step with back/forward.
  useEffect(() => {
    setText(q);
    pending.current = { priority, state, sort };
  }, [q, priority, state, sort]);

  // Type, then land on the URL after a pause instead of on every keystroke.
  useEffect(() => {
    if (text.trim() === q.trim()) return;
    const timer = setTimeout(() => write({ q: text.trim() }), 300);
    return () => clearTimeout(timer);
    // write reads the current text and merges whatever else was tapped.
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!filtersOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFiltersOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [filtersOpen]);

  const filtering = Boolean(q.trim()) || priority !== "all" || state !== "all" || sort !== "wanted";
  const clear = () => {
    setText("");
    write({ q: "", priority: "all", state: "all", sort: "wanted" });
  };

  return (
    <>
      <div className="flex flex-col gap-2">
        <label className="flex items-center gap-2 rounded-full bg-surface-lowest px-3.5 py-2.5 shadow-rest">
          <Icon name="search" className="h-4 w-4 shrink-0 text-outline" />
          <input
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Search wishes, notes and shops"
            aria-label="Search wishes"
            className="w-full min-w-0 bg-transparent text-body-md text-on-surface placeholder:text-outline focus:outline-none"
            autoComplete="off"
          />
          {text ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setText("");
                write({ q: "" });
              }}
              className="grid h-5 w-5 shrink-0 place-items-center rounded-full text-body-md text-outline transition active:scale-90"
            >
              ×
            </button>
          ) : null}
        </label>

        <div className="flex items-center justify-between gap-2">
          <LayoutToggle value={layout} />
          <button
            type="button"
            aria-label="Open filters"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen(true)}
            className="relative grid h-10 w-10 place-items-center rounded-full bg-surface-lowest text-on-surface-variant shadow-rest transition-colors hover:text-primary active:scale-95"
          >
            <Icon name="tune" className="h-5 w-5" />
            {filtering ? <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-primary" /> : null}
          </button>
        </div>
      </div>

      {mounted
        ? createPortal(
            <>
              <div
                aria-hidden
                onClick={() => setFiltersOpen(false)}
                className={`fixed inset-0 z-[55] bg-black/50 transition-opacity duration-300 ${
                  filtersOpen ? "opacity-100" : "pointer-events-none opacity-0"
                }`}
              />

              <aside
                role="dialog"
                aria-label="Filters"
                aria-modal={filtersOpen}
                aria-hidden={!filtersOpen}
                inert={!filtersOpen}
                className={`fixed inset-y-0 right-0 z-[60] flex w-[min(20rem,88vw)] flex-col bg-surface-lowest p-6 shadow-nav transition-transform duration-300 ease-out ${
                  filtersOpen ? "translate-x-0" : "pointer-events-none translate-x-full"
                }`}
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-title-md font-bold">Filters</h2>
                  <button
                    type="button"
                    aria-label="Close filters"
                    onClick={() => setFiltersOpen(false)}
                    className="grid h-9 w-9 place-items-center rounded-full bg-surface-low text-on-surface-variant transition-colors hover:text-primary active:scale-95"
                  >
                    <Icon name="close" className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-7 flex flex-col gap-5">
                  <Field label="Priority">
                    <Select
                      label="Filter by priority"
                      value={priority}
                      onChange={(value) => write({ priority: value as Priority | "all" })}
                      active={priority !== "all"}
                      block
                    >
                      <option value="all">All priorities</option>
                      {PRIORITIES.map((entry) => (
                        <option key={entry.value} value={entry.value}>
                          {entry.short}
                        </option>
                      ))}
                    </Select>
                  </Field>

                  {showState ? (
                    <Field label="Plan">
                      <Select
                        label="Filter by plan"
                        value={state}
                        onChange={(value) => write({ state: value as ListState })}
                        active={state !== "all"}
                        block
                      >
                        <option value="all">All wishes</option>
                        <option value="planned">Planned by me</option>
                        <option value="unplanned">Not planned</option>
                      </Select>
                    </Field>
                  ) : null}

                  <Field label="Sort by">
                    <Select
                      label="Sort wishes"
                      value={sort}
                      onChange={(value) => write({ sort: value as ListSort })}
                      active={sort !== "wanted"}
                      block
                    >
                      {SORTS.filter((entry) => showPriceSort || !entry.value.startsWith("price")).map((entry) => (
                        <option key={entry.value} value={entry.value}>
                          {entry.label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>

                <div className="mt-auto flex flex-col gap-2 pt-6">
                  <p aria-live="polite" className="text-center text-label-md text-on-surface-variant">
                    {shown} of {total} wishes
                  </p>
                  <button type="button" onClick={clear} className="btn-soft w-full">
                    <Icon name="repeat" className="h-4 w-4" />
                    Clear filters
                  </button>
                  <button type="button" onClick={() => setFiltersOpen(false)} className="btn-primary w-full">
                    Show {shown} {shown === 1 ? "wish" : "wishes"}
                  </button>
                </div>
              </aside>
            </>,
            document.body,
          )
        : null}
    </>
  );
}
