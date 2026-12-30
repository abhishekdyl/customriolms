"use client";
import { use, useMemo, useState } from "react";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SectionTabs, LEARNING_MANAGEMENT_TABS } from "@/components/shell/settings/org-settings-tabs";
import { useCategories, useCreateCategory, useUpdateCategory, useDeleteCategory } from "@/lib/hooks/use-categories";
import { toastErrorMessage, friendlyError } from "@/lib/toast";
import { useResolvedUIStrings, useUIString } from "@/lib/hooks/use-ui-strings";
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

const colorChoices = ["#3D5AFE", "#8C54FF", "#00B8D9", "#FF8A00", "#00C48C", "#FF3B5C"];

export default function CategoriesPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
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
  const createParentOptions = useMemo(() => parentOptionsForCreate(categories ?? [], depths), [categories, depths]);
  const editParentOptions = useMemo(
    () => (editingId && categories ? parentOptionsForEdit(editingId, categories, depths) : []),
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
    <div className="p-8">
      <h1 className="font-head text-xl text-ink mb-2">{pageTitle}</h1>
      <SectionTabs org={orgSlug} tabs={LEARNING_MANAGEMENT_TABS} />
      <p className="text-sm text-ink-faint mb-6">{pageDescription}</p>

      <form onSubmit={submitCreate} className="mb-6 max-w-2xl rounded-[10px] border border-line bg-surface p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={str("categories.name_placeholder")}>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={str("categories.parent_label")}>
            <select
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm outline-none focus-visible:border-primary"
            >
              <option value="">{str("categories.parent_top_level_option")}</option>
              {createParentOptions.map((c) => (
                <option key={c.id} value={c.id}>{"— ".repeat((depths.get(c.id) ?? 1) - 1)}{c.name}</option>
              ))}
            </select>
          </Field>
        </div>

        <div className="mt-3">
          <Field label={str("categories.description_placeholder")}>
            <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
        </div>

        <div className="mt-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {colorChoices.map((c) => (
              <button key={c} type="button" onClick={() => setColor(c)}
                className="h-6 w-6 rounded-full border-2 transition-transform hover:scale-110"
                style={{ background: c, borderColor: color === c ? "#14142B" : "transparent" }} />
            ))}
          </div>
          <Button type="submit" disabled={create.isPending}>
            <Plus className="h-4 w-4" /> {create.isPending ? str("categories.adding") : str("categories.add_button")}
          </Button>
        </div>
        {create.isError && <p className="mt-2 text-xs text-danger">{friendlyError(create.error, str("categories.create_error"))}</p>}
      </form>

      {isLoading && <p className="text-sm text-ink-faint">{str("categories.loading")}</p>}

      <div className="flex flex-col gap-2">
        {orderedCategories.map((cat) => {
          const depth = depths.get(cat.id) ?? 1;
          const indent = (depth - 1) * 20;
          if (editingId === cat.id) {
            return (
              <div key={cat.id} className="rounded-[10px] border-[1.5px] border-primary bg-surface p-4" style={{ marginLeft: indent }}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={str("categories.name_placeholder")}>
                    <Input value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus />
                  </Field>
                  <Field label={str("categories.parent_label")}>
                    <select
                      value={editParentId}
                      onChange={(e) => setEditParentId(e.target.value)}
                      className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm outline-none focus-visible:border-primary"
                    >
                      <option value="">{str("categories.parent_top_level_option")}</option>
                      {editParentOptions.map((c) => (
                        <option key={c.id} value={c.id}>{"— ".repeat((depths.get(c.id) ?? 1) - 1)}{c.name}</option>
                      ))}
                    </select>
                  </Field>
                </div>
                <div className="mt-3">
                  <Field label={str("categories.description_placeholder")}>
                    <Textarea rows={2} value={editDescription} onChange={(e) => setEditDescription(e.target.value)} />
                  </Field>
                </div>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5">
                    {colorChoices.map((c) => (
                      <button key={c} type="button" onClick={() => setEditColor(c)}
                        className="h-6 w-6 rounded-full border-2 transition-transform hover:scale-110"
                        style={{ background: c, borderColor: editColor === c ? "#14142B" : "transparent" }} />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" disabled={update.isPending} onClick={submitEdit}>
                      {update.isPending ? str("categories.saving") : str("categories.save")}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>{str("categories.cancel")}</Button>
                  </div>
                </div>
                {update.isError && (
                  <p className="mt-2 text-xs text-danger">{friendlyError(update.error, str("categories.rename_error"))}</p>
                )}
              </div>
            );
          }
          return (
            <div key={cat.id} className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-3 transition-colors hover:border-line-soft" style={{ marginLeft: indent }}>
              <div className="flex items-center gap-3">
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: cat.color }} />
                <span className="flex-1 text-sm font-medium text-ink">{cat.name}</span>
                <span className="rounded-full bg-paper px-2 py-0.5 text-[11px] text-ink-faint">{str("categories.course_count_suffix", { count: cat.course_count })}</span>
                <button onClick={() => startEdit(cat)} title={str("categories.edit_tooltip")} className="rounded p-1 hover:bg-paper">
                  <Pencil className="h-3.5 w-3.5 text-ink-faint" />
                </button>
                <button onClick={() => setConfirmDeleteId(cat.id)} title={str("categories.delete_tooltip")} className="rounded p-1 hover:bg-paper">
                  <Trash2 className="h-3.5 w-3.5 text-danger" />
                </button>
              </div>
              {cat.description && <p className="pl-6 text-xs leading-relaxed text-ink-faint">{cat.description}</p>}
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
