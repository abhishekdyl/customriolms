import type { CustomRole, RoleName } from "@/lib/types";
import { useResolvedUIStrings } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

export const roleOptions: RoleName[] = ["learner", "team_lead", "org_admin"];
// "custom" is deliberately excluded here and handled with its own
// per-custom-role options below — roleLabel still needs the key so
// Record<RoleName, string> stays total. Values are registry keys
// (role.*), resolved at render time via a str() lookup — kept as the
// canonical English label only for readability here.
export const roleLabelKey: Record<RoleName, string> = { super_admin: "role.super_admin", org_admin: "role.org_admin", team_lead: "role.team_lead", learner: "role.learner", custom: "role.custom" };

// A <select>'s value can only be one string, so a custom role is
// encoded as "custom:<roleId>" — decoded back into {role, custom_role_id}
// right before it reaches the API. Built-in roles pass through as-is.
export function encodeRoleValue(role: RoleName, customRoleId?: string | null): string {
  return role === "custom" && customRoleId ? `custom:${customRoleId}` : role;
}
export function decodeRoleValue(value: string): { role: RoleName; custom_role_id: string | null } {
  if (value.startsWith("custom:")) return { role: "custom", custom_role_id: value.slice("custom:".length) };
  return { role: value as RoleName, custom_role_id: null };
}

/** Renders the 3 built-in options an Org Admin can hand out, plus one
 * option per custom role the org has defined. Shared by every page that
 * assigns a role — the Create User form, and User Access Management's
 * per-row and bulk role pickers. */
export function RoleOptions({ customRoles }: { customRoles: CustomRole[] | undefined }) {
  const str = useStr();
  return (
    <>
      {roleOptions.map((r) => (
        <option key={r} value={r}>{str(roleLabelKey[r])}</option>
      ))}
      {customRoles?.map((cr) => (
        <option key={cr.id} value={`custom:${cr.id}`}>{cr.name}</option>
      ))}
    </>
  );
}
