"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CustomFieldInput } from "@/components/shell/custom-field-input";
import { useCurrentUser, useUpdateProfile } from "@/lib/hooks/use-auth";
import { useMyCustomFields, useUpdateMyCustomFields } from "@/lib/hooks/use-profile-fields";
import { roleHome } from "@/lib/role-home";
import { ApiError } from "@/lib/api-client";
import { ALL_COUNTRIES } from "@/lib/countries";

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

  if (!fields || fields.length === 0) {
    return (
      <div className="max-w-[560px] overflow-auto p-5 md:p-8">
        <h1 className="mb-1 font-head text-xl text-ink">Your profile</h1>
        <p className="mb-6 text-sm text-ink-faint">Contact and location details, kept up to date for your organization.</p>
        <CommonProfileFieldsCard />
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

      <CommonProfileFieldsCard />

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
    </div>
  );
}
