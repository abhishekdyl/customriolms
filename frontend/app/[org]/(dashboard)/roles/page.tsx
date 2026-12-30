"use client";
import { use, useState } from "react";
import { Plus, Pencil, Trash2, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SectionTabs, USER_MANAGEMENT_TABS } from "@/components/shell/settings/org-settings-tabs";
import { friendlyError, toastErrorMessage } from "@/lib/toast";
import {
  useCapabilityCatalog,
  useCustomRoles,
  useCreateCustomRole,
  useUpdateCustomRole,
  useDeleteCustomRole,
  useRoleArchetypes,
  useBuiltinRoles,
  useUpdateBuiltinRole,
} from "@/lib/hooks/use-custom-roles";
import type { BuiltinRole, CapabilityGroup, CustomRole, RoleArchetype } from "@/lib/types";
import { useUIString } from "@/lib/hooks/use-ui-strings";

type Scope = "org" | "own_team";

type FormState = {
  name: string;
  description: string;
  scope: Scope;
  capabilities: string[];
};

const emptyForm: FormState = { name: "", description: "", scope: "org", capabilities: [] };

/** The same grouped-checkbox capability picker used by both the custom
 * role form and the built-in role (Team Lead/Learner) editor below —
 * identical markup, just handed a different (capabilities, toggle)
 * pair to read/write. */
function CapabilityChecklist({
  catalog, capabilities, onToggle, onToggleGroup,
}: {
  catalog: CapabilityGroup[] | undefined;
  capabilities: string[];
  onToggle: (key: string) => void;
  onToggleGroup: (keys: string[], allSelected: boolean) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      {catalog?.map((group) => {
        const groupKeys = group.capabilities.map((c) => c.key);
        const allSelected = groupKeys.length > 0 && groupKeys.every((k) => capabilities.includes(k));
        const someSelected = groupKeys.some((k) => capabilities.includes(k));
        return (
          <div key={group.group} className="rounded-lg border border-line p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-medium text-ink">{group.group}</span>
              <button type="button" onClick={() => onToggleGroup(groupKeys, allSelected)} className="text-xs text-primary">
                {allSelected ? "Clear all" : someSelected ? "Select remaining" : "Select all"}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {group.capabilities.map((cap) => (
                <label key={cap.key} className="flex items-center gap-2 text-sm text-ink-soft">
                  <input
                    type="checkbox"
                    checked={capabilities.includes(cap.key)}
                    onChange={() => onToggle(cap.key)}
                    className="h-4 w-4 rounded border-line"
                  />
                  {cap.label}
                </label>
              ))}
            </div>
          </div>
        );
      })}
      {!catalog && <p className="text-sm text-ink-faint">Loading capabilities…</p>}
    </div>
  );
}

/** Team Lead or Learner's own capabilities — editable the same way a
 * custom role's are (see Org.team_lead_capabilities/learner_capabilities's
 * backend docstring), minus name/description/scope since those don't
 * apply to a built-in role. "Reset to default" clears the org's
 * override entirely rather than saving a copy of the current default
 * capabilities — see BuiltinRoleUpdate's docstring on why that's a
 * different, deliberate choice from saving the same list explicitly. */
function BuiltinRoleCard({ role, catalog }: { role: BuiltinRole; catalog: CapabilityGroup[] | undefined }) {
  const update = useUpdateBuiltinRole();
  const [open, setOpen] = useState(false);
  const [capabilities, setCapabilities] = useState<string[]>(role.capabilities);

  const openEdit = () => {
    setCapabilities([...role.capabilities]);
    setOpen(true);
  };

  const toggleCapability = (key: string) => {
    setCapabilities((caps) => (caps.includes(key) ? caps.filter((c) => c !== key) : [...caps, key]));
  };
  const toggleGroup = (keys: string[], allSelected: boolean) => {
    setCapabilities((caps) => (allSelected ? caps.filter((c) => !keys.includes(c)) : [...new Set([...caps, ...keys])]));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    update.mutate({ role: role.role, capabilities }, { onSuccess: () => setOpen(false) });
  };

  const resetToDefault = () => {
    if (!confirm(`Reset ${role.label}'s capabilities back to the default?`)) return;
    update.mutate({ role: role.role, capabilities: null }, { onSuccess: () => setOpen(false) });
  };

  return (
    <>
      <div className="flex items-center gap-3 rounded-lg border border-line bg-surface p-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-soft">
          <KeyRound className="h-4 w-4 text-primary" />
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-ink">{role.label}</span>
            <span className="rounded-full bg-line-soft px-2 py-0.5 text-[11px] text-ink-faint">
              {role.is_customized ? "Customized" : "Default"}
            </span>
          </div>
          <div className="text-xs text-ink-faint">
            {role.capabilities.length} capabilit{role.capabilities.length === 1 ? "y" : "ies"}
          </div>
        </div>
        <Button size="icon" variant="ghost" onClick={openEdit}>
          <Pencil className="h-3.5 w-3.5" />
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit {role.label}&apos;s capabilities</DialogTitle>
          </DialogHeader>
          <form onSubmit={submit} className="flex flex-col gap-5 p-6">
            <p className="text-sm text-ink-faint">
              Applies to every {role.label} in your org immediately. Full name/description/scope aren&apos;t
              editable here — only which capabilities this role grants.
            </p>
            <CapabilityChecklist catalog={catalog} capabilities={capabilities} onToggle={toggleCapability} onToggleGroup={toggleGroup} />
            {update.isError && (
              <p className="text-sm text-danger">
                {friendlyError(update.error)}
              </p>
            )}
            <div className="flex items-center justify-between gap-2">
              {role.is_customized ? (
                <button type="button" onClick={resetToDefault} disabled={update.isPending} className="text-xs text-ink-faint underline">
                  Reset to default
                </button>
              ) : <span />}
              <div className="flex gap-2">
                <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={update.isPending}>{update.isPending ? "Saving…" : "Save changes"}</Button>
              </div>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function RolesPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const pageTitle = useUIString("nav.roles");
  const pageDescription = useUIString("page.roles_description");
  const { data: roles, isLoading } = useCustomRoles();
  const { data: builtinRoles } = useBuiltinRoles();
  const { data: catalog } = useCapabilityCatalog();
  const { data: archetypes } = useRoleArchetypes();
  const createRole = useCreateCustomRole();
  const updateRole = useUpdateCustomRole();
  const deleteRole = useDeleteCustomRole();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CustomRole | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  // Moodle-style "use role or archetype as start point": a brand new
  // role starts on this picker screen instead of a blank checkbox wall
  // — choosing one pre-fills the form below with that archetype's
  // capabilities + scope, which can then be freely added to / removed
  // from. Editing an existing role skips straight to the form.
  const [pickingArchetype, setPickingArchetype] = useState(false);

  const mutation = editing ? updateRole : createRole;

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setPickingArchetype(true);
    setOpen(true);
  };

  const openEdit = (role: CustomRole) => {
    setEditing(role);
    setForm({ name: role.name, description: role.description, scope: role.scope, capabilities: [...role.capabilities] });
    setPickingArchetype(false);
    setOpen(true);
  };

  const pickArchetype = (archetype: RoleArchetype) => {
    setForm((f) => ({ ...f, scope: archetype.scope, capabilities: [...archetype.capabilities] }));
    setPickingArchetype(false);
  };

  const toggleCapability = (key: string) => {
    setForm((f) => ({
      ...f,
      capabilities: f.capabilities.includes(key) ? f.capabilities.filter((c) => c !== key) : [...f.capabilities, key],
    }));
  };

  const toggleGroup = (keys: string[], allSelected: boolean) => {
    setForm((f) => ({
      ...f,
      capabilities: allSelected
        ? f.capabilities.filter((c) => !keys.includes(c))
        : [...new Set([...f.capabilities, ...keys])],
    }));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toastErrorMessage("Enter a name for this role first.");
      return;
    }
    if (editing) {
      updateRole.mutate(
        { roleId: editing.id, name: form.name.trim(), description: form.description.trim(), scope: form.scope, capabilities: form.capabilities },
        { onSuccess: () => setOpen(false) }
      );
    } else {
      createRole.mutate(
        { name: form.name.trim(), description: form.description.trim(), scope: form.scope, capabilities: form.capabilities },
        { onSuccess: () => setOpen(false) }
      );
    }
  };

  const handleDelete = (role: CustomRole) => {
    if (!confirm(`Delete the "${role.name}" role?`)) return;
    setDeleteError(null);
    deleteRole.mutate(role.id, {
      onError: (err) => setDeleteError(friendlyError(err, `Couldn't delete "${role.name}".`)),
    });
  };

  return (
    <div className="p-8 max-w-3xl">
      <div className="mb-2 flex items-center justify-between">
        <h1 className="font-head text-xl text-ink">{pageTitle}</h1>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" /> New role
        </Button>
      </div>
      <SectionTabs org={orgSlug} tabs={USER_MANAGEMENT_TABS} />
      <p className="mb-6 text-sm text-ink-faint">{pageDescription}</p>

      {deleteError && (
        <p className="mb-4 rounded-lg border border-danger/30 bg-danger/5 p-3 text-sm text-danger">{deleteError}</p>
      )}

      {isLoading && <p className="text-sm text-ink-faint">Loading roles…</p>}

      <div className="flex flex-col gap-2">
        {roles?.map((role) => (
          <div key={role.id} className="flex items-center gap-3 rounded-lg border border-line bg-surface p-4">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-soft">
              <KeyRound className="h-4 w-4 text-primary" />
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-ink">{role.name}</span>
                <span className="rounded-full bg-line-soft px-2 py-0.5 text-[11px] text-ink-faint">
                  {role.scope === "own_team" ? "Own team only" : "Whole org"}
                </span>
              </div>
              {role.description && <div className="text-xs text-ink-faint">{role.description}</div>}
              <div className="text-xs text-ink-faint">
                {role.capabilities.length} capabilit{role.capabilities.length === 1 ? "y" : "ies"} · {role.user_count} user
                {role.user_count === 1 ? "" : "s"}
              </div>
            </div>
            <Button size="icon" variant="ghost" onClick={() => openEdit(role)}>
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button size="icon" variant="ghost" onClick={() => handleDelete(role)}>
              <Trash2 className="h-3.5 w-3.5 text-danger" />
            </Button>
          </div>
        ))}
        {roles?.length === 0 && <p className="text-sm text-ink-faint">No custom roles yet — create your first one above.</p>}
      </div>

      <h2 className="mb-2 mt-8 font-head text-[15px] text-ink">Built-in roles</h2>
      <p className="mb-4 text-sm text-ink-faint">
        What Team Lead and Learner can do by default — customize either one here if your org needs more or less.
      </p>
      <div className="flex flex-col gap-2">
        {builtinRoles?.map((r) => <BuiltinRoleCard key={r.role} role={r} catalog={catalog} />)}
        {!builtinRoles && <p className="text-sm text-ink-faint">Loading…</p>}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{pickingArchetype ? "New role — start from" : editing ? `Edit "${editing.name}"` : "New role"}</DialogTitle>
          </DialogHeader>

          {pickingArchetype ? (
            <div className="flex flex-col gap-3 p-6">
              <p className="text-sm text-ink-faint">
                Pick a role to copy its capabilities from as a starting point — you can add or remove anything
                afterwards. This doesn&apos;t link the new role to the one you pick; it just pre-fills the checklist.
              </p>
              <div className="flex flex-col gap-2">
                {archetypes?.map((a) => (
                  <button
                    key={a.key}
                    type="button"
                    onClick={() => pickArchetype(a)}
                    className="rounded-lg border border-line p-4 text-left hover:border-primary hover:bg-primary-soft"
                  >
                    <div className="text-sm font-medium text-ink">{a.label}</div>
                    <div className="text-xs text-ink-faint">{a.description}</div>
                    <div className="mt-1 text-[11px] text-ink-faint">
                      {a.capabilities.length} capabilit{a.capabilities.length === 1 ? "y" : "ies"} preselected
                      {a.key !== "blank" && ` · ${a.scope === "own_team" ? "Own team only" : "Whole org"}`}
                    </div>
                  </button>
                ))}
                {!archetypes && <p className="text-sm text-ink-faint">Loading…</p>}
              </div>
              <div className="flex justify-end">
                <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
          <form onSubmit={submit} className="flex flex-col gap-5 p-6">
            {!editing && (
              <button
                type="button"
                onClick={() => setPickingArchetype(true)}
                className="self-start text-xs text-primary"
              >
                ← Change starting point
              </button>
            )}
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-ink-soft">Name</label>
              <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Content Manager" />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-ink-soft">Description</label>
              <Input
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="What this role is for"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-medium text-ink-soft">Visibility scope</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, scope: "org" }))}
                  className={`flex-1 rounded-lg border p-3 text-left text-sm ${form.scope === "org" ? "border-primary bg-primary-soft text-ink" : "border-line text-ink-soft"}`}
                >
                  <div className="font-medium">Whole org</div>
                  <div className="text-xs text-ink-faint">Sees and manages data across the whole organization</div>
                </button>
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, scope: "own_team" }))}
                  className={`flex-1 rounded-lg border p-3 text-left text-sm ${form.scope === "own_team" ? "border-primary bg-primary-soft text-ink" : "border-line text-ink-soft"}`}
                >
                  <div className="font-medium">Own team only</div>
                  <div className="text-xs text-ink-faint">Same restriction as Team Lead — only their own team's data</div>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <label className="text-xs font-medium text-ink-soft">Capabilities</label>
              {catalog?.map((group) => {
                const groupKeys = group.capabilities.map((c) => c.key);
                const allSelected = groupKeys.length > 0 && groupKeys.every((k) => form.capabilities.includes(k));
                const someSelected = groupKeys.some((k) => form.capabilities.includes(k));
                return (
                  <div key={group.group} className="rounded-lg border border-line p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-sm font-medium text-ink">{group.group}</span>
                      <button
                        type="button"
                        onClick={() => toggleGroup(groupKeys, allSelected)}
                        className="text-xs text-primary"
                      >
                        {allSelected ? "Clear all" : someSelected ? "Select remaining" : "Select all"}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {group.capabilities.map((cap) => (
                        <label key={cap.key} className="flex items-center gap-2 text-sm text-ink-soft">
                          <input
                            type="checkbox"
                            checked={form.capabilities.includes(cap.key)}
                            onChange={() => toggleCapability(cap.key)}
                            className="h-4 w-4 rounded border-line"
                          />
                          {cap.label}
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
              {!catalog && <p className="text-sm text-ink-faint">Loading capabilities…</p>}
            </div>

            {mutation.isError && (
              <p className="text-sm text-danger">
                {friendlyError(mutation.error)}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={mutation.isPending}>
                {editing ? "Save changes" : "Create role"}
              </Button>
            </div>
          </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
