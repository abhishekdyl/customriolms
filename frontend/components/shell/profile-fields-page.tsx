"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CustomFieldInput } from "@/components/shell/custom-field-input";
import { PreferredLanguageCard } from "@/components/shell/preferred-language-card";
import { useChangePassword, useCurrentUser, useUpdateProfile } from "@/lib/hooks/use-auth";
import { useMyOrg } from "@/lib/hooks/use-orgs";
import { useMyCustomFields, useUpdateMyCustomFields } from "@/lib/hooks/use-profile-fields";
import { roleHome } from "@/lib/role-home";
import { ApiError } from "@/lib/api-client";
import { ALL_COUNTRIES } from "@/lib/countries";

/** Backend validation errors can arrive as a list; always show readable text. */
function errorText(e: unknown, fallback: string) {
  return e instanceof ApiError && typeof e.message === "string" && !e.message.startsWith("[") ? e.message : fallback;
}

/**
 * Full name / Email / Username / Team — the account-identity fields a
 * Team Lead specifically asked to see on their own profile page (every
 * other role only gets CommonProfileFieldsCard's address-type fields
 * below, plus whatever this org's own custom fields form asks for).
 * Email and Team are read-only (Team mirrors the learner DetailsCard's
 * own "—" fallback and reuses the same org.allow_custom_username gate
 * for Username).
 */
function TeamLeadAccountCard() {
  const { data: user } = useCurrentUser();
  const { data: org } = useMyOrg();
  const update = useUpdateProfile();
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.full_name);
      setUsername(user.username);
    }
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!user) return null;

  const clean = name.trim().replace(/\s+/g, " ");
  const cleanUsername = username.trim();
  const dirty = clean !== user.full_name || cleanUsername !== user.username;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dirty || !clean) return;
    setSaved(false);
    const [firstname, ...rest] = clean.split(/\s+/);
    update.mutate(
      { firstname, lastname: rest.join(" "), username: org?.allow_custom_username ? cleanUsername : undefined },
      { onSuccess: (me) => { setName(me.full_name); setUsername(me.username); setSaved(true); } },
    );
  };

  return (
    <form onSubmit={submit} className="mb-6 flex flex-col gap-4 rounded-[14px] border border-line bg-surface p-6">
      <div>
        <Label className="mb-1.5 block text-[12.5px] font-medium text-ink-soft">Full name</Label>
        <Input value={name} maxLength={200} onChange={(e) => { setName(e.target.value); setSaved(false); }} />
      </div>
      <div>
        <Label className="mb-1.5 block text-[12.5px] font-medium text-ink-soft">Email</Label>
        <Input value={user.email} disabled readOnly />
        <p className="mt-1 text-[11.5px] text-ink-faint">This is your login. Ask your admin if it needs to change.</p>
      </div>
      <div>
        <Label className="mb-1.5 block text-[12.5px] font-medium text-ink-soft">Username</Label>
        <Input
          value={username} maxLength={255} disabled={!org?.allow_custom_username}
          onChange={(e) => { setUsername(e.target.value); setSaved(false); }}
        />
        <p className="mt-1 text-[11.5px] text-ink-faint">
          {org?.allow_custom_username
            ? "You can log in with this username instead of your email."
            : "Your organization hasn't turned on custom usernames yet — this mirrors your email."}
        </p>
      </div>
      <div>
        <Label className="mb-1.5 block text-[12.5px] font-medium text-ink-soft">Team</Label>
        <Input value={user.team_name ?? "—"} disabled readOnly />
      </div>
      {update.isError && <p className="text-[12.5px] text-danger">{errorText(update.error, "Couldn't save — try again.")}</p>}
      <div className="flex items-center gap-3 border-t border-line-soft pt-4">
        <Button type="submit" disabled={!dirty || !clean || update.isPending}>
          {update.isPending ? "Saving…" : "Save"}
        </Button>
        {saved && !update.isError && <span className="text-xs text-success">Saved.</span>}
      </div>
    </form>
  );
}

/**
 * Current/new/confirm password — same useChangePassword({redirectAfter:
 * false}) call the learner's own PasswordCard (.../learn/profile) uses,
 * duplicated here rather than shared since that component is private
 * to its own file.
 */
function TeamLeadPasswordCard() {
  const change = useChangePassword({ redirectAfter: false });
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setDone(false);
    if (next.length < 8) return setLocalError("New password must be at least 8 characters.");
    if (next !== confirm) return setLocalError("New passwords don't match.");
    setLocalError(null);
    change.mutate(
      { current_password: current, new_password: next },
      { onSuccess: () => { setDone(true); setCurrent(""); setNext(""); setConfirm(""); } },
    );
  };

  return (
    <form onSubmit={submit} className="mb-6 flex flex-col gap-4 rounded-[14px] border border-line bg-surface p-6">
      <h2 className="font-head text-[14.5px] text-ink">Password</h2>
      <p className="-mt-2 text-[12px] text-ink-faint">Changing it signs you out on your other devices.</p>
      <div>
        <Label className="mb-1.5 block text-[12.5px] font-medium text-ink-soft">Current password</Label>
        <div className="relative">
          <Input type={show ? "text" : "password"} value={current} onChange={(e) => setCurrent(e.target.value)} />
          <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint">
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label className="mb-1.5 block text-[12.5px] font-medium text-ink-soft">New password</Label>
          <Input type={show ? "text" : "password"} value={next} minLength={8} required onChange={(e) => setNext(e.target.value)} />
        </div>
        <div>
          <Label className="mb-1.5 block text-[12.5px] font-medium text-ink-soft">Confirm new password</Label>
          <Input type={show ? "text" : "password"} value={confirm} minLength={8} required onChange={(e) => setConfirm(e.target.value)} />
        </div>
      </div>
      {(localError || change.isError) && (
        <p className="text-[12.5px] text-danger">{localError ?? errorText(change.error, "Couldn't change your password.")}</p>
      )}
      <div className="flex items-center gap-3 border-t border-line-soft pt-4">
        <Button type="submit" disabled={!current || !next || !confirm || change.isPending}>
          {change.isPending ? "Saving…" : "Change password"}
        </Button>
        {done && !change.isError && <span className="text-xs text-success">Password changed.</span>}
      </div>
    </form>
  );
}

/**
 * The common address-type fields every role shares on their own Edit
 * Profile page (Location/City/Country/Phone for everyone; Pincode too,
 * required, for Super Admin/Org Admin only — see /auth/me's docstring
 * on the backend). Separate card/save from the custom-fields form below
 * since it's a different endpoint (PATCH /auth/me, which is a
 * full-replace — firstname/lastname always ride along unchanged). The
 * learner role has its own fuller "Edit Profile" page elsewhere
 * (.../learn/profile) that covers the same ground plus a few
 * learner-only extras; this card is for every other role.
 */
function CommonProfileFieldsCard() {
  const { data: user } = useCurrentUser();
  const update = useUpdateProfile();
  const [phone, setPhone] = useState("");
  const [location, setLocation] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("");
  const [pincode, setPincode] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!user) return;
    setPhone(user.phone ?? "");
    setLocation(user.location ?? "");
    setCity(user.city ?? "");
    setCountry(user.country ?? "");
    setPincode(user.pincode ?? "");
  }, [user]);

  if (!user) return null;

  const pincodeRequired = user.role === "super_admin" || user.role === "org_admin";
  const missingPincode = pincodeRequired && !pincode.trim();

  const dirty =
    phone !== (user.phone ?? "") || location !== (user.location ?? "") || city !== (user.city ?? "") ||
    country !== (user.country ?? "") || pincode !== (user.pincode ?? "");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dirty || missingPincode) return;
    setSaved(false);
    update.mutate(
      { firstname: user.firstname, lastname: user.lastname, phone, location, city, country, pincode },
      { onSuccess: () => setSaved(true) },
    );
  };

  return (
    <form onSubmit={submit} className="mb-6 flex flex-col gap-4 rounded-[14px] border border-line bg-surface p-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <Label className="mb-1.5 block text-[12.5px] font-medium text-ink-soft">Phone</Label>
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" />
        </div>
        <div>
          <Label className="mb-1.5 block text-[12.5px] font-medium text-ink-soft">Location</Label>
          <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Head Office, Sector 5" />
        </div>
        <div>
          <Label className="mb-1.5 block text-[12.5px] font-medium text-ink-soft">City</Label>
          <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Bengaluru" />
        </div>
        <div>
          <Label className="mb-1.5 block text-[12.5px] font-medium text-ink-soft">Country</Label>
          <select
            className="h-9 w-full rounded-md border border-line-soft bg-surface px-2.5 text-[13px]"
            value={country} onChange={(e) => setCountry(e.target.value)}
          >
            <option value="">Select country…</option>
            {ALL_COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        {pincodeRequired && (
          <div>
            <Label className="mb-1.5 block text-[12.5px] font-medium text-ink-soft">
              Pincode <span className="text-danger">*</span>
            </Label>
            <Input value={pincode} onChange={(e) => setPincode(e.target.value)} placeholder="e.g. 560001" />
            {missingPincode && <p className="mt-1 text-[11.5px] text-danger">Pincode is required for your role.</p>}
          </div>
        )}
      </div>
      {update.isError && (
        <p className="text-[12.5px] text-danger">
          {update.error instanceof ApiError ? update.error.message : "Couldn't save — try again."}
        </p>
      )}
      <div className="flex items-center gap-3 border-t border-line-soft pt-4">
        <Button type="submit" disabled={!dirty || missingPincode || update.isPending}>
          {update.isPending ? "Saving…" : "Save"}
        </Button>
        {saved && !update.isError && <span className="text-xs text-success">Saved.</span>}
      </div>
    </form>
  );
}

/**
 * The self-service counterpart to the Org Admin's "edit profile" dialog
 * on the Users page (that one can't target yourself — see
 * update_user_profile's docstring) — just this org's custom field
 * values, which is the one thing AuthGuard can force someone here for
 * when an Org Admin marked one mandatory (see profilePath in
 * lib/role-home). A learner has their own fuller version of this at
 * .../learn/profile; every other role (Org Admin, Team Lead, a custom
 * role, Super Admin) lands here instead — rendered by both
 * app/(dashboard)/profile (Super Admin, unprefixed) and
 * app/[org]/(dashboard)/profile (everyone else), since the logic is
 * identical either way.
 */
export function ProfileFieldsPage() {
  const router = useRouter();
  const { data: user } = useCurrentUser();
  const { data: fields, isLoading } = useMyCustomFields();
  const update = useUpdateMyCustomFields();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (fields) setDraft(Object.fromEntries(fields.map((f) => [f.shortname, f.value ?? ""])));
  }, [fields]);

  const missingRequired = fields?.filter((f) => f.required && !(draft[f.shortname] ?? "").trim()) ?? [];
  const cameHereForced = fields?.some((f) => f.required && !(f.value ?? "").trim());

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (missingRequired.length > 0) return;
    setSaved(false);
    update.mutate(draft, {
      onSuccess: () => {
        setSaved(true);
        // Nothing left to fill in — send them on to wherever they were
        // actually headed, same as /change-password does once that's done.
        if (cameHereForced && user) router.push(roleHome(user.role, user.org_slug));
      },
    });
  };

  if (!fields && isLoading) {
    return <div className="p-8 text-sm text-ink-faint">Loading…</div>;
  }

  const isTeamLead = user?.role === "team_lead";

  if (!fields || fields.length === 0) {
    return (
      <div className="max-w-[560px] overflow-auto p-5 md:p-8">
        <h1 className="mb-1 font-head text-xl text-ink">Your profile</h1>
        <p className="mb-6 text-sm text-ink-faint">Contact and location details, kept up to date for your organization.</p>
        {isTeamLead && <TeamLeadAccountCard />}
        <CommonProfileFieldsCard />
        <PreferredLanguageCard />
        {isTeamLead && <TeamLeadPasswordCard />}
        <p className="text-sm text-ink-faint">Your org hasn&apos;t defined any custom profile fields yet.</p>
      </div>
    );
  }

  return (
    <div className="max-w-[560px] overflow-auto p-5 md:p-8">
      <h1 className="mb-1 font-head text-xl text-ink">Your profile</h1>
      <p className="mb-6 text-sm text-ink-faint">
        Extra details your organization asks every user for, beyond name and email.
      </p>

      {isTeamLead && <TeamLeadAccountCard />}
      <CommonProfileFieldsCard />
      <PreferredLanguageCard />

      {cameHereForced && (
        <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-amber/30 bg-amber/10 p-4">
          <ShieldAlert className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber" />
          <p className="text-[13px] text-ink">
            Your organization requires the field(s) marked <span className="text-danger">*</span> below before you
            can continue.
          </p>
        </div>
      )}

      <form onSubmit={submit} className="flex flex-col gap-4 rounded-[14px] border border-line bg-surface p-6">
        {fields.map((f) => (
          <div key={f.id} className="flex flex-col gap-1.5">
            <label className="text-[12.5px] font-medium text-ink-soft">
              {f.name} {f.required && <span className="text-danger">*</span>}
            </label>
            <CustomFieldInput
              field={f}
              value={draft[f.shortname] ?? ""}
              onChange={(v) => setDraft((prev) => ({ ...prev, [f.shortname]: v }))}
            />
          </div>
        ))}

        {update.isError && (
          <p className="text-[12.5px] text-danger">
            {update.error instanceof ApiError ? update.error.message : "Couldn't save — try again."}
          </p>
        )}

        <div className="flex items-center gap-3 border-t border-line-soft pt-4">
          <Button type="submit" disabled={missingRequired.length > 0 || update.isPending}>
            {update.isPending ? "Saving…" : "Save"}
          </Button>
          {saved && !update.isError && !cameHereForced && <span className="text-xs text-success">Saved.</span>}
        </div>
      </form>

      {isTeamLead && <div className="mt-6"><TeamLeadPasswordCard /></div>}
    </div>
  );
}
