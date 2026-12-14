"use client";

import { useEffect, useState } from "react";
import { Check, Eye, EyeOff, Lock, LogOut, User as UserIcon } from "lucide-react";
import { Topbar } from "@/components/shell/topbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api-client";
import { useChangePassword, useCurrentUser, useLogoutAll, useUpdateProfile, useUploadAvatar } from "@/lib/hooks/use-auth";
import { useMyOrg } from "@/lib/hooks/use-orgs";
import { useLearnerProfile, useUpdateLearnerProfile } from "@/lib/hooks/use-learner-profile";
import { useMyCustomFields, useUpdateMyCustomFields } from "@/lib/hooks/use-profile-fields";
import { ALL_COUNTRIES } from "@/lib/countries";
import { PreferredLanguageCard } from "@/components/shell/preferred-language-card";
import { useUIString, useResolvedUIStrings } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";

const ROLE_LABEL_KEY: Record<string, string> = {
  super_admin: "role.super_admin",
  org_admin: "role.org_admin",
  team_lead: "role.team_lead",
  learner: "role.learner",
};

// Every renameable/translatable string on this page goes through this
// local `str()` resolver — same pattern as the other learner pages —
// rather than a separate useUIString() call per label, since this page
// has many of them.
function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

function Card({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="mb-4 rounded-[14px] border border-line bg-surface p-5">
      <h2 className="font-head text-[14.5px] text-ink">{title}</h2>
      {hint && <p className="mt-0.5 text-[12px] text-ink-faint">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Message({ kind, children }: { kind: "ok" | "error"; children: React.ReactNode }) {
  return (
    <p className={kind === "ok" ? "flex items-center gap-1.5 text-[12.5px] text-success" : "text-[12.5px] text-danger"}>
      {kind === "ok" && <Check size={13} />}
      {children}
    </p>
  );
}

/** Backend validation errors can arrive as a list; always show readable text. */
function errorText(e: unknown, fallback: string) {
  return e instanceof ApiError && typeof e.message === "string" && !e.message.startsWith("[") ? e.message : fallback;
}

function DetailsCard() {
  const { data: user } = useCurrentUser();
  const { data: org } = useMyOrg();
  const { data: profile } = useLearnerProfile();
  const update = useUpdateProfile();
  const updateProfile = useUpdateLearnerProfile();
  const str = useStr();
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [location, setLocation] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("");
  const [saved, setSaved] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // Seed the fields once the profile has loaded.
  useEffect(() => {
    if (user) {
      setName(user.full_name);
      setUsername(user.username);
      setPhone(user.phone ?? "");
      setLocation(user.location ?? "");
      setCity(user.city ?? "");
    }
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (profile) setCountry(profile.country ?? "");
  }, [profile?.country]);

  const clean = name.trim().replace(/\s+/g, " ");
  const cleanUsername = username.trim();
  const cleanCountry = country.trim();
  const dirty =
    (!!user &&
      (clean !== user.full_name ||
        cleanUsername !== user.username ||
        phone.trim() !== (user.phone ?? "") ||
        location.trim() !== (user.location ?? "") ||
        city.trim() !== (user.city ?? ""))) ||
    (!!profile && cleanCountry !== (profile.country ?? ""));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(false);
    if (!clean) {
      setLocalError(str("learner_profile.name_required_error"));
      return;
    }
    setLocalError(null);
    if (user) {
      const [firstname, ...rest] = clean.split(/\s+/);
      update.mutate(
        {
          firstname,
          lastname: rest.join(" "),
          username: org?.allow_custom_username ? cleanUsername : undefined,
          phone: phone.trim() || null,
          location: location.trim() || null,
          city: city.trim() || null,
        },
        { onSuccess: (me) => { setName(me.full_name); setUsername(me.username); } }
      );
    }
    if (profile && cleanCountry !== (profile.country ?? "")) {
      updateProfile.mutate({ country: cleanCountry || null }, { onSuccess: (p) => setCountry(p.country ?? "") });
    }
    setSaved(true);
  };

  return (
    <Card title={str("learner_profile.details_title")}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div>
          <Label htmlFor="name">{str("learner_profile.full_name")}</Label>
          <Input
            id="name"
            value={name}
            maxLength={200}
            onChange={(e) => { setName(e.target.value); setSaved(false); setLocalError(null); }}
            className="mt-1.5"
          />
        </div>

        <div>
          <Label htmlFor="email">{str("learner_profile.email")}</Label>
          <Input id="email" value={user?.email ?? ""} disabled readOnly className="mt-1.5" />
          <p className="mt-1 text-[11.5px] text-ink-faint">{str("learner_profile.email_hint")}</p>
        </div>

        <div>
          <Label htmlFor="username">{str("learner_profile.username")}</Label>
          <Input
            id="username"
            value={username}
            maxLength={255}
            disabled={!org?.allow_custom_username}
            onChange={(e) => { setUsername(e.target.value); setSaved(false); setLocalError(null); }}
            className="mt-1.5"
          />
          <p className="mt-1 text-[11.5px] text-ink-faint">
            {org?.allow_custom_username
              ? str("learner_profile.username_hint_custom")
              : str("learner_profile.username_hint_mirrors")}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="team">{str("learner_profile.team")}</Label>
            <Input id="team" value={user?.team_name ?? "—"} disabled readOnly className="mt-1.5" />
          </div>
          <div>
            <Label htmlFor="role">{str("learner_profile.role")}</Label>
            <Input id="role" value={user ? str(ROLE_LABEL_KEY[user.role] ?? "") || user.role : ""} disabled readOnly className="mt-1.5" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="phone">{str("learner_profile.phone")}</Label>
            <Input
              id="phone" value={phone} maxLength={30} placeholder="+91 98765 43210"
              onChange={(e) => { setPhone(e.target.value); setSaved(false); setLocalError(null); }}
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="location">{str("learner_profile.location")}</Label>
            <Input
              id="location" value={location} maxLength={120} placeholder="e.g. Head Office, Sector 5"
              onChange={(e) => { setLocation(e.target.value); setSaved(false); setLocalError(null); }}
              className="mt-1.5"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="city">{str("learner_profile.city")}</Label>
            <Input
              id="city" value={city} maxLength={100}
              onChange={(e) => { setCity(e.target.value); setSaved(false); setLocalError(null); }}
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="country">{str("learner_profile.country")}</Label>
            <select
              id="country" value={country}
              onChange={(e) => { setCountry(e.target.value); setSaved(false); setLocalError(null); }}
              className="mt-1.5 h-9 w-full rounded-md border border-line-soft bg-surface px-2.5 text-[13px]"
            >
              <option value="">{str("learner_profile.select_country")}</option>
              {ALL_COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>
        <p className="-mt-2 text-[11.5px] text-ink-faint">{str("learner_profile.country_hint")}</p>

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={!dirty || update.isPending || updateProfile.isPending}>
            {update.isPending || updateProfile.isPending ? str("common.saving") : str("common.save_changes")}
          </Button>
          {saved && !dirty && <Message kind="ok">{str("common.saved")}</Message>}
          {(localError || update.isError || updateProfile.isError) && (
            <Message kind="error">{localError ?? errorText(update.error ?? updateProfile.error, str("learner_profile.save_generic_error"))}</Message>
          )}
        </div>
      </form>
    </Card>
  );
}

function CustomFieldsCard() {
  const { data: fields, isLoading } = useMyCustomFields();
  const update = useUpdateMyCustomFields();
  const str = useStr();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (fields) {
      const seeded: Record<string, string> = {};
      for (const f of fields) seeded[f.shortname] = f.value ?? "";
      setDraft(seeded);
    }
  }, [fields]);

  if (isLoading || !fields || fields.length === 0) return null; // nothing the org admin has defined yet

  const setValue = (shortname: string, value: string) => {
    setDraft((d) => ({ ...d, [shortname]: value }));
    setSaved(false);
  };

  const dirty = fields.some((f) => draft[f.shortname] !== (f.value ?? ""));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const missing = fields.find((f) => f.required && !draft[f.shortname]?.trim());
    if (missing) return;
    update.mutate(
      Object.fromEntries(fields.map((f) => [f.shortname, draft[f.shortname]?.trim() || null])),
      { onSuccess: () => setSaved(true) }
    );
  };

  const missingRequired = fields.find((f) => f.required && !draft[f.shortname]?.trim());

  return (
    <Card title={str("learner_profile.additional_details_title")} hint={str("learner_profile.additional_details_hint")}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        {fields.map((f) => (
          <div key={f.id}>
            <Label htmlFor={f.shortname}>
              {f.name} {f.required && <span className="text-danger">*</span>}
            </Label>
            {f.field_type === "textarea" ? (
              <textarea
                id={f.shortname}
                value={draft[f.shortname] ?? ""}
                onChange={(e) => setValue(f.shortname, e.target.value)}
                className="mt-1.5 w-full rounded-md border border-line bg-surface px-2.5 py-2 text-[13px] outline-none focus-visible:border-primary"
                rows={3}
              />
            ) : f.field_type === "checkbox" ? (
              <label className="mt-1.5 flex items-center gap-2 text-[13px] text-ink-soft">
                <input
                  type="checkbox"
                  checked={draft[f.shortname] === "true"}
                  onChange={(e) => setValue(f.shortname, e.target.checked ? "true" : "false")}
                />
                {str("learner_profile.yes")}
              </label>
            ) : f.field_type === "radio" ? (
              <div className="mt-1.5 flex flex-col gap-1.5">
                {f.options.map((opt) => (
                  <label key={opt} className="flex items-center gap-2 text-[13px] text-ink-soft">
                    <input
                      type="radio"
                      name={f.shortname}
                      checked={draft[f.shortname] === opt}
                      onChange={() => setValue(f.shortname, opt)}
                    />
                    {opt}
                  </label>
                ))}
              </div>
            ) : f.field_type === "select" ? (
              <select
                id={f.shortname}
                value={draft[f.shortname] ?? ""}
                onChange={(e) => setValue(f.shortname, e.target.value)}
                className="mt-1.5 h-10 w-full rounded-md border border-line bg-surface px-2.5 text-[13px] outline-none focus-visible:border-primary"
              >
                <option value="">{str("learner_profile.select_placeholder")}</option>
                {f.options.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
              </select>
            ) : f.field_type === "datetime" ? (
              <Input
                id={f.shortname} type="datetime-local"
                value={draft[f.shortname] ?? ""} onChange={(e) => setValue(f.shortname, e.target.value)}
                className="mt-1.5"
              />
            ) : (
              <Input id={f.shortname} value={draft[f.shortname] ?? ""} onChange={(e) => setValue(f.shortname, e.target.value)} className="mt-1.5" />
            )}
          </div>
        ))}

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={!dirty || update.isPending || !!missingRequired}>
            {update.isPending ? str("common.saving") : str("common.save_changes")}
          </Button>
          {saved && !dirty && <Message kind="ok">{str("common.saved")}</Message>}
          {update.isError && <Message kind="error">{errorText(update.error, str("learner_profile.save_generic_error"))}</Message>}
        </div>
      </form>
    </Card>
  );
}

function PasswordCard() {
  const change = useChangePassword({ redirectAfter: false });
  const str = useStr();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setDone(false);
    if (next.length < 8) return setLocalError(str("learner_profile.password_too_short"));
    if (next !== confirm) return setLocalError(str("learner_profile.password_mismatch"));
    setLocalError(null);
    change.mutate(
      { current_password: current, new_password: next },
      { onSuccess: () => { setDone(true); setCurrent(""); setNext(""); setConfirm(""); } }
    );
  };

  const type = show ? "text" : "password";
  return (
    <Card title={str("learner_profile.password_title")} hint={str("learner_profile.password_hint")}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div>
          <Label htmlFor="cur">{str("learner_profile.current_password")}</Label>
          <div className="relative mt-1.5">
            <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
            <Input id="cur" type={type} value={current} onChange={(e) => setCurrent(e.target.value)} className="pl-9 pr-9" autoComplete="current-password" required />
            <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide passwords" : "Show passwords"} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint">
              {show ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="new">{str("learner_profile.new_password")}</Label>
            <Input id="new" type={type} value={next} onChange={(e) => setNext(e.target.value)} className="mt-1.5" autoComplete="new-password" minLength={8} required />
          </div>
          <div>
            <Label htmlFor="confirm">{str("learner_profile.confirm_password")}</Label>
            <Input id="confirm" type={type} value={confirm} onChange={(e) => setConfirm(e.target.value)} className="mt-1.5" autoComplete="new-password" minLength={8} required />
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={change.isPending || !current || !next || !confirm}>
            {change.isPending ? str("learner_profile.updating") : str("learner_profile.update_password")}
          </Button>
          {done && <Message kind="ok">{str("learner_profile.password_updated")}</Message>}
          {(localError || change.isError) && (
            <Message kind="error">{localError ?? errorText(change.error, str("learner_profile.password_update_error"))}</Message>
          )}
        </div>
      </form>
    </Card>
  );
}

function SessionsCard() {
  const logoutAll = useLogoutAll();
  const str = useStr();
  const [confirming, setConfirming] = useState(false);
  return (
    <Card title={str("learner_profile.devices_title")} hint={str("learner_profile.devices_hint")}>
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12.5px] text-ink-soft">{str("learner_profile.logout_everywhere_confirm")}</span>
          <Button variant="secondary" onClick={() => logoutAll.mutate()} disabled={logoutAll.isPending}>
            {logoutAll.isPending ? str("learner_profile.logging_out") : str("learner_profile.confirm_logout_everywhere")}
          </Button>
          <button type="button" onClick={() => setConfirming(false)} className="text-[12.5px] text-ink-faint">
            {str("learner_profile.cancel")}
          </button>
        </div>
      ) : (
        <Button variant="secondary" onClick={() => setConfirming(true)}>
          <LogOut size={14} className="mr-2" /> {str("learner_profile.logout_all_devices")}
        </Button>
      )}
      {logoutAll.isError && <div className="mt-2"><Message kind="error">{str("learner_profile.logout_error")}</Message></div>}
    </Card>
  );
}

export default function ProfilePage() {
  const { data: user } = useCurrentUser();
  const uploadAvatar = useUploadAvatar();
  const pageTitle = useUIString("learner_nav.profile");
  const str = useStr();
  const initials = user?.full_name?.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase() || "";

  const onPickAvatar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) uploadAvatar.mutate(file);
    e.target.value = "";
  };

  return (
    <>
      <Topbar title={pageTitle} />
      <div className="mx-auto w-full max-w-[640px] flex-1 px-4 pb-8 pt-5 md:px-8 md:pt-6">
        {/* header — same avatar block as the prototype */}
        <div className="mb-6 flex flex-col items-center">
          <label className="group relative mb-2 flex h-16 w-16 cursor-pointer items-center justify-center rounded-full bg-amber">
            {user?.profile_image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.profile_image_url} alt="" className="h-16 w-16 rounded-full object-cover" />
            ) : initials ? (
              <span className="font-head text-xl text-white">{initials}</span>
            ) : (
              <UserIcon size={24} color="#fff" />
            )}
            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/40 text-[10px] text-white opacity-0 transition-opacity group-hover:opacity-100">
              {uploadAvatar.isPending ? str("learner_profile.avatar_uploading") : str("learner_profile.avatar_change")}
            </span>
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={onPickAvatar} />
          </label>
          <div className="font-head text-base text-ink">{user?.full_name ?? "\u00A0"}</div>
          <div className="text-[12.5px] text-ink-faint">{user?.team_name ?? str("learner_profile.no_team")}</div>
          {uploadAvatar.isError && <p className="mt-1 text-[11.5px] text-danger">{str("learner_profile.avatar_error")}</p>}
        </div>

        <DetailsCard />
        <CustomFieldsCard />
        <PreferredLanguageCard />
        <PasswordCard />
        <SessionsCard />
      </div>
    </>
  );
}
