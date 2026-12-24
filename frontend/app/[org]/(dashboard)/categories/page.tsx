"use client";
import { useMemo, useState } from "react";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCategories, useCreateCategory, useUpdateCategory, useDeleteCategory } from "@/lib/hooks/use-categories";
import { toastErrorMessage, friendlyError } from "@/lib/toast";
import { useResolvedUIStrings, useUIString } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";
import type { Category } from "@/lib/types";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

const colorChoices = ["#3D5AFE", "#8C54FF", "#00B8D9", "#FF8A00", "#00C48C", "#FF3B5C"];

// Mirrors category_service.MAX_CATEGORY_DEPTH on the backend — a
// top-level category (parent_id null) is depth 1. Kept in sync by hand
// since it's a simple constant, not something worth a round-trip.
const MAX_CATEGORY_DEPTH = 4;

/** depth of each category, computed by walking parent_id pointers in the
 * already-fetched flat list — top-level (no parent) is depth 1. */
function computeDepths(categories: Category[]): Map<string, number> {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const depths = new Map<string, number>();
  const depthOf = (id: string, guard = 0): number => {
    if (depths.has(id)) return depths.get(id)!;
    const cat = byId.get(id);
    if (!cat || !cat.parent_id || guard > MAX_CATEGORY_DEPTH) return 1;
    const d = 1 + depthOf(cat.parent_id, guard + 1);
    depths.set(id, d);
    return d;
  };
  for (const c of categories) depths.set(c.id, depthOf(c.id));
  return depths;
}

/** Every descendant (child, grandchild, ...) of `id`, used to keep the
 * parent-picker from offering a cycle when editing an existing category. */
function descendantsOf(id: string, categories: Category[]): Set<string> {
  const childrenOf = new Map<string, string[]>();
  for (const c of categories) {
    if (!c.parent_id) continue;
    childrenOf.set(c.parent_id, [...(childrenOf.get(c.parent_id) ?? []), c.id]);
  }
  const result = new Set<string>();
  const stack = [...(childrenOf.get(id) ?? [])];
  while (stack.length) {
    const next = stack.pop()!;
    if (result.has(next)) continue;
    result.add(next);
    stack.push(...(childrenOf.get(next) ?? []));
  }
  return result;
}

/** Flattens the category list into tree order (each top-level category
 * immediately followed by its own children, recursively) so the list
 * can render as an indented tree without a separate component. */
function treeOrder(categories: Category[]): Category[] {
  const byParent = new Map<string | null, Category[]>();
  for (const c of categories) {
    const key = c.parent_id;
    byParent.set(key, [...(byParent.get(key) ?? []), c]);
  }
  const result: Category[] = [];
  const visit = (parentId: string | null, guard = 0) => {
    if (guard > MAX_CATEGORY_DEPTH) return; // same defensive bound as the backend's ancestor walk
    for (const c of byParent.get(parentId) ?? []) {
      result.push(c);
      visit(c.id, guard + 1);
    }
  };
  visit(null);
  return result;
}

export default function CategoriesPage() {
  const str = useStr();
  const pageTitle = useUIString("categories.page_title");
  const pageDescription = useUIString("categories.page_description");
  const { data: categories, isLoading } = useCategories();
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const del = useDeleteCategory();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState(colorChoices[0]);
  const [parentId, setParentId] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editColor, setEditColor] = useState(colorChoices[0]);
  const [editParentId, setEditParentId] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const depths = useMemo(() => (categories ? computeDepths(categories) : new Map()), [categories]);
  const orderedCategories = useMemo(() => (categories ? treeOrder(categories) : []), [categories]);

  // A category can be chosen as a parent only if it still has room for
  // one more level underneath it (see category_service.validate_parent's
  // own depth check on the backend — this is just the UI-side mirror of
  // it, so the dropdown doesn't offer a choice the server would reject).
  const createParentOptions = useMemo(
    () => (categories ?? []).filter((c) => (depths.get(c.id) ?? 1) < MAX_CATEGORY_DEPTH),
    [categories, depths],
  );
  const editParentOptions = useMemo(() => {
    if (!editingId || !categories) return [];
    const excluded = descendantsOf(editingId, categories);
    excluded.add(editingId);
    return categories.filter((c) => !excluded.has(c.id) && (depths.get(c.id) ?? 1) < MAX_CATEGORY_DEPTH);
  }, [categories, depths, editingId]);

  const startEdit = (cat: Category) => {
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditDescription(cat.description ?? "");
    setEditColor(cat.color);
    setEditParentId(cat.parent_id ?? "");
    setConfirmDeleteId(null);
  };

  const submitCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { toastErrorMessage(str("categories.enter_name_error")); return; }
    create.mutate(
      { name: name.trim(), color, description: description.trim() || null, parent_id: parentId || null },
      { onSuccess: () => { setName(""); setDescription(""); setColor(colorChoices[0]); setParentId(""); } },
    );
  };

  const submitEdit = () => {
    if (!editingId) return;
    if (!editName.trim()) { toastErrorMessage(str("categories.enter_name_error")); return; }
    update.mutate(
      { id: editingId, name: editName.trim(), color: editColor, description: editDescription.trim() || null, parent_id: editParentId || null },
      { onSuccess: () => setEditingId(null) },
    );
  };

  return (
    <div className="p-8 max-w-2xl">
      <h1 className="font-head text-xl text-ink mb-2">{pageTitle}</h1>
      <p className="text-sm text-ink-faint mb-6">{pageDescription}</p>

      <form onSubmit={submitCreate} className="mb-2 flex flex-wrap items-end gap-2">
        <Input placeholder={str("categories.name_placeholder")} value={name} onChange={(e) => setName(e.target.value)} className="max-w-xs" />
        <Input placeholder={str("categories.description_placeholder")} value={description} onChange={(e) => setDescription(e.target.value)} className="max-w-xs" />
        <select
          value={parentId}
          onChange={(e) => setParentId(e.target.value)}
          className="h-9 rounded-lg border border-line bg-surface px-3 text-[13px] outline-none"
        >
          <option value="">{str("categories.parent_top_level_option")}</option>
          {createParentOptions.map((c) => (
            <option key={c.id} value={c.id}>{"— ".repeat((depths.get(c.id) ?? 1) - 1)}{c.name}</option>
          ))}
        </select>
        <div className="flex items-center gap-1">
          {colorChoices.map((c) => (
            <button key={c} type="button" onClick={() => setColor(c)}
              className="h-5 w-5 rounded-full border-2"
              style={{ background: c, borderColor: color === c ? "#14142B" : "transparent" }} />
          ))}
        </div>
        <Button type="submit" disabled={create.isPending}>
          <Plus className="h-4 w-4" /> {create.isPending ? str("categories.adding") : str("categories.add_button")}
        </Button>
      </form>
      <div className="mb-6 min-h-[1em]">
        {create.isError && <p className="text-xs text-danger">{friendlyError(create.error, str("categories.create_error"))}</p>}
      </div>

      {isLoading && <p className="text-sm text-ink-faint">{str("categories.loading")}</p>}

      <div className="flex flex-col gap-2">
        {orderedCategories.map((cat) => {
          const depth = depths.get(cat.id) ?? 1;
          const indent = (depth - 1) * 20;
          if (editingId === cat.id) {
            return (
              <div key={cat.id} className="rounded-lg border-[1.5px] border-primary bg-surface p-3" style={{ marginLeft: indent }}>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <Input value={editName} onChange={(e) => setEditName(e.target.value)} className="max-w-xs" autoFocus />
                  <Input
                    value={editDescription} onChange={(e) => setEditDescription(e.target.value)}
                    placeholder={str("categories.description_placeholder")} className="max-w-xs"
                  />
                  <select
                    value={editParentId}
                    onChange={(e) => setEditParentId(e.target.value)}
                    className="h-9 rounded-lg border border-line bg-surface px-3 text-[13px] outline-none"
                  >
                    <option value="">{str("categories.parent_top_level_option")}</option>
                    {editParentOptions.map((c) => (
                      <option key={c.id} value={c.id}>{"— ".repeat((depths.get(c.id) ?? 1) - 1)}{c.name}</option>
                    ))}
                  </select>
                  <div className="flex items-center gap-1">
                    {colorChoices.map((c) => (
                      <button key={c} type="button" onClick={() => setEditColor(c)}
                        className="h-5 w-5 rounded-full border-2"
                        style={{ background: c, borderColor: editColor === c ? "#14142B" : "transparent" }} />
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" disabled={update.isPending} onClick={submitEdit}>
                    {update.isPending ? str("categories.saving") : str("categories.save")}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>{str("categories.cancel")}</Button>
                  {update.isError && (
                    <span className="text-xs text-danger">{friendlyError(update.error, str("categories.rename_error"))}</span>
                  )}
                </div>
              </div>
            );
          }
          return (
            <div key={cat.id} className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-3" style={{ marginLeft: indent }}>
              <div className="flex items-center gap-3">
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: cat.color }} />
                <span className="flex-1 text-sm text-ink">{cat.name}</span>
                <span className="text-xs text-ink-faint">{str("categories.course_count_suffix", { count: cat.course_count })}</span>
                <button onClick={() => startEdit(cat)} title={str("categories.edit_tooltip")}>
                  <Pencil className="h-3.5 w-3.5 text-ink-faint" />
                </button>
                <button onClick={() => setConfirmDeleteId(cat.id)} title={str("categories.delete_tooltip")}>
                  <Trash2 className="h-3.5 w-3.5 text-danger" />
                </button>
              </div>
              {cat.description && <p className="pl-6 text-xs text-ink-faint">{cat.description}</p>}
              {confirmDeleteId === cat.id && (
                <div className="flex items-center gap-3 rounded-md bg-danger-soft px-3 py-2">
                  <span className="flex-1 text-xs text-ink">{str("categories.delete_confirm", { name: cat.name })}</span>
                  <Button size="sm" variant="destructive" disabled={del.isPending} onClick={() => del.mutate(cat.id, { onSuccess: () => setConfirmDeleteId(null) })}>
                    {del.isPending ? str("categories.saving") : str("categories.delete_tooltip")}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmDeleteId(null)}>{str("categories.cancel")}</Button>
                </div>
              )}
              {del.isError && del.variables === cat.id && (
                <p className="pl-6 text-xs text-danger">{friendlyError(del.error, str("categories.delete_error"))}</p>
              )}
            </div>
          );
        })}
        {categories?.length === 0 && <p className="text-sm text-ink-faint">{str("categories.no_categories")}</p>}
      </div>
    </div>
  );
}
