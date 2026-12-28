"use client";
import { useMemo, useState } from "react";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useCreateCategory, useUpdateCategory, useDeleteCategory } from "@/lib/hooks/use-categories";
import { friendlyError, toastErrorMessage } from "@/lib/toast";
import { useResolvedUIStrings } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";
import { computeDepths, treeOrder, parentOptionsForCreate, parentOptionsForEdit } from "@/lib/category-tree";
import { Field } from "@/components/shell/form-field";
import type { Category } from "@/lib/types";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

const swatches = ["#3D5AFE", "#00C48C", "#FF3B5C", "#FFA000", "#8E24AA", "#00ACC1"];

/**
 * The quick "manage categories" panel inlined in the Courses page's
 * filter bar (toggled by its "Manage categories" button) — a lighter,
 * embedded cousin of the full /categories page's own create/edit UI.
 * Kept in sync with it: same description + parent-category fields, same
 * MAX_CATEGORY_DEPTH-aware dropdown (see lib/category-tree.ts), same
 * inline edit/confirm-delete instead of prompt()/confirm(), same error
 * handling — just laid out for a narrower, embedded panel rather than a
 * full page.
 */
export function CategoryManager({ categories }: { categories: Category[] }) {
  const str = useStr();
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const deleteCategory = useDeleteCategory();

  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newColor, setNewColor] = useState(swatches[0]);
  const [newParentId, setNewParentId] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editColor, setEditColor] = useState(swatches[0]);
  const [editParentId, setEditParentId] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const depths = useMemo(() => computeDepths(categories), [categories]);
  const ordered = useMemo(() => treeOrder(categories), [categories]);
  const createParentOptions = useMemo(() => parentOptionsForCreate(categories, depths), [categories, depths]);
  const editParentOptions = useMemo(
    () => (editingId ? parentOptionsForEdit(editingId, categories, depths) : []),
    [categories, depths, editingId],
  );

  const startEdit = (cat: Category) => {
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditDescription(cat.description ?? "");
    setEditColor(cat.color);
    setEditParentId(cat.parent_id ?? "");
    setConfirmDeleteId(null);
  };

  const submitNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) { toastErrorMessage(str("categories.enter_name_error")); return; }
    createCategory.mutate(
      { name: newName.trim(), color: newColor, description: newDescription.trim() || null, parent_id: newParentId || null },
      { onSuccess: () => { setNewName(""); setNewDescription(""); setNewColor(swatches[0]); setNewParentId(""); } },
    );
  };

  const submitEdit = () => {
    if (!editingId) return;
    if (!editName.trim()) { toastErrorMessage(str("categories.enter_name_error")); return; }
    updateCategory.mutate(
      { id: editingId, name: editName.trim(), color: editColor, description: editDescription.trim() || null, parent_id: editParentId || null },
      { onSuccess: () => setEditingId(null) },
    );
  };

  return (
    <div className="mb-4 rounded-[10px] border border-line bg-surface p-4">
      <p className="mb-3 text-xs font-medium text-ink-faint">{str("categories.manage_heading")}</p>

      <div className="mb-4 flex flex-col gap-2">
        {ordered.map((cat) => {
          const indent = ((depths.get(cat.id) ?? 1) - 1) * 16;
          if (editingId === cat.id) {
            return (
              <div key={cat.id} className="rounded-lg border-[1.5px] border-primary bg-paper p-3" style={{ marginLeft: indent }}>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Field label={str("categories.name_placeholder")}>
                    <Input value={editName} onChange={(e) => setEditName(e.target.value)} className="h-8 text-sm" autoFocus />
                  </Field>
                  <Field label={str("categories.parent_label")}>
                    <select
                      value={editParentId}
                      onChange={(e) => setEditParentId(e.target.value)}
                      className="h-8 w-full rounded-lg border border-line bg-surface px-2.5 text-sm outline-none focus-visible:border-primary"
                    >
                      <option value="">{str("categories.parent_top_level_option")}</option>
                      {editParentOptions.map((c) => (
                        <option key={c.id} value={c.id}>{"— ".repeat((depths.get(c.id) ?? 1) - 1)}{c.name}</option>
                      ))}
                    </select>
                  </Field>
                </div>
                <div className="mt-2">
                  <Field label={str("categories.description_placeholder")}>
                    <Textarea rows={2} value={editDescription} onChange={(e) => setEditDescription(e.target.value)} className="text-sm" />
                  </Field>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {swatches.map((c) => (
                      <button key={c} type="button" onClick={() => setEditColor(c)}
                        className="flex h-5 w-5 items-center justify-center rounded-full border-2"
                        style={{ background: c, borderColor: editColor === c ? "#14142B" : "transparent" }} />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" disabled={updateCategory.isPending} onClick={submitEdit}>
                      {updateCategory.isPending ? str("categories.saving") : str("categories.save")}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>{str("categories.cancel")}</Button>
                  </div>
                </div>
                {updateCategory.isError && (
                  <p className="mt-1.5 text-xs text-danger">{friendlyError(updateCategory.error, str("categories.rename_error"))}</p>
                )}
              </div>
            );
          }
          return (
            <div key={cat.id} className="flex flex-col gap-1.5 rounded-lg px-2 py-1.5 hover:bg-paper" style={{ marginLeft: indent }}>
              <div className="flex items-center gap-2.5">
                <span className="h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ background: cat.color }} />
                <span className="flex-1 text-sm text-ink">{cat.name}</span>
                <span className="text-xs text-ink-faint">{str("categories.course_count_suffix", { count: cat.course_count })}</span>
                <button onClick={() => startEdit(cat)} title={str("categories.edit_tooltip")} className="rounded p-0.5 hover:bg-line-soft">
                  <Pencil className="h-3.5 w-3.5 text-ink-faint" />
                </button>
                <button onClick={() => setConfirmDeleteId(cat.id)} title={str("categories.delete_tooltip")} className="rounded p-0.5 hover:bg-line-soft">
                  <Trash2 className="h-3.5 w-3.5 text-danger" />
                </button>
              </div>
              {cat.description && <p className="pl-5 text-xs text-ink-faint">{cat.description}</p>}
              {confirmDeleteId === cat.id && (
                <div className="flex items-center gap-2 rounded-md bg-danger-soft px-2.5 py-1.5">
                  <span className="flex-1 text-xs text-ink">{str("categories.delete_confirm", { name: cat.name })}</span>
                  <Button size="sm" variant="destructive" disabled={deleteCategory.isPending} onClick={() => deleteCategory.mutate(cat.id, { onSuccess: () => setConfirmDeleteId(null) })}>
                    {deleteCategory.isPending ? str("categories.saving") : str("categories.delete_tooltip")}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmDeleteId(null)}>{str("categories.cancel")}</Button>
                </div>
              )}
              {deleteCategory.isError && deleteCategory.variables === cat.id && (
                <p className="pl-5 text-xs text-danger">{friendlyError(deleteCategory.error, str("categories.delete_error"))}</p>
              )}
            </div>
          );
        })}
        {categories.length === 0 && <p className="px-2 text-xs text-ink-faint">{str("categories.no_categories")}</p>}
      </div>

      <form onSubmit={submitNew} className="rounded-lg border border-line bg-paper p-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <Field label={str("categories.name_placeholder")}>
            <Input value={newName} onChange={(e) => setNewName(e.target.value)} className="h-8 text-sm" />
          </Field>
          <Field label={str("categories.parent_label")}>
            <select
              value={newParentId}
              onChange={(e) => setNewParentId(e.target.value)}
              className="h-8 w-full rounded-lg border border-line bg-surface px-2.5 text-sm outline-none focus-visible:border-primary"
            >
              <option value="">{str("categories.parent_top_level_option")}</option>
              {createParentOptions.map((c) => (
                <option key={c.id} value={c.id}>{"— ".repeat((depths.get(c.id) ?? 1) - 1)}{c.name}</option>
              ))}
            </select>
          </Field>
        </div>
        <div className="mt-2">
          <Field label={str("categories.description_placeholder")}>
            <Textarea rows={2} value={newDescription} onChange={(e) => setNewDescription(e.target.value)} className="text-sm" />
          </Field>
        </div>
        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {swatches.map((c) => (
              <button key={c} type="button" onClick={() => setNewColor(c)}
                className="flex h-5 w-5 items-center justify-center rounded-full border-2"
                style={{ background: c, borderColor: newColor === c ? "#14142B" : "transparent" }} />
            ))}
          </div>
          <Button type="submit" size="sm" disabled={createCategory.isPending}>
            <Plus className="h-3.5 w-3.5" /> {createCategory.isPending ? str("categories.adding") : str("categories.add_button")}
          </Button>
        </div>
        {createCategory.isError && (
          <p className="mt-1.5 text-xs text-danger">{friendlyError(createCategory.error, str("categories.create_error"))}</p>
        )}
      </form>
    </div>
  );
}
