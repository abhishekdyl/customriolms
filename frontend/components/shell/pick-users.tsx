"use client";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { AppUser } from "@/lib/types";

/**
 * A searchable, checkbox multi-select list of users — the ONLY way to
 * add users to a team now (the old single-user dropdown + Add button
 * next to it was redundant: everything it could do, this list already
 * does with one box checked). Caps how many rows actually render
 * (RENDER_LIMIT) regardless of how many `candidates` come in — an org
 * with hundreds or thousands of users would otherwise mean the same
 * number of real DOM checkboxes just to add one or two people. The
 * search box is the way to narrow down to the one you want instead of
 * scrolling a wall of names; a small notice says how many more exist
 * once the limit is hit.
 */
const RENDER_LIMIT = 60;

export function PickUsersChecklist({
  candidates, selected, onToggle, placeholder = "Search by name or email…",
}: {
  candidates: AppUser[];
  selected: string[];
  onToggle: (id: string) => void;
  placeholder?: string;
}) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter((u) => u.full_name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
  }, [candidates, query]);

  const visible = filtered.slice(0, RENDER_LIMIT);
  const hiddenCount = filtered.length - visible.length;

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-faint" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          className="h-8 w-full rounded-md border border-line-soft bg-surface pl-8 pr-2 text-[12.5px]"
        />
      </div>
      <div className="flex max-h-[220px] flex-col gap-0.5 overflow-y-auto rounded-md border border-line-soft p-1.5">
        {visible.map((u) => (
          <label key={u.id} className="flex items-center gap-2 rounded px-1.5 py-1.5 text-[12.5px] hover:bg-bg">
            <input
              type="checkbox"
              checked={selected.includes(u.id)}
              onChange={() => onToggle(u.id)}
              className="h-3.5 w-3.5 shrink-0 rounded border-line"
            />
            <span className="truncate text-ink">{u.full_name}</span>
            <span className="truncate text-[11px] text-ink-faint">{u.email}</span>
          </label>
        ))}
        {filtered.length === 0 && (
          <p className="px-1.5 py-2 text-xs text-ink-faint">{candidates.length === 0 ? "No one to add." : "No match."}</p>
        )}
        {hiddenCount > 0 && (
          <p className="px-1.5 py-1.5 text-[11px] text-ink-faint">
            +{hiddenCount} more match{hiddenCount === 1 ? "" : "es"} — keep typing to narrow it down.
          </p>
        )}
      </div>
    </div>
  );
}
