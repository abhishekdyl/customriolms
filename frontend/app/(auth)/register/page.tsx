"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Building2, Mail, Lock, AlertCircle, User as UserIcon, Hash, CheckCircle2, XCircle, Gift } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRegister, useLookupOrg, useRegisterUser } from "@/lib/hooks/use-auth";
import { usePlatformStatus } from "@/lib/hooks/use-orgs";
import { ApiError } from "@/lib/api-client";
import { GoogleSignInButton } from "@/components/shell/auth/google-sign-in-button";
import { CustomFieldInput } from "@/components/shell/custom-field-input";
import { GuestGuard } from "@/components/shell/guest-guard";
import { BrandPanel, usePanelPosition, useShowPanelOnRegister } from "@/components/shell/auth/brand-panel";

type Mode = "org" | "user";

const DEFAULTS = {
  footerPrompt: "Already have an account?",
  footerLinkText: "Log in",
};

export default function RegisterPage() {
  return (
    <GuestGuard>
      <Suspense fallback={null}>
        <RegisterFormWithParams />
      </Suspense>
    </GuestGuard>
  );
}

/** Reads ?mode=user&org=<slug> (the Users & Access page's "Scan to
 * join" QR links here, see users/page.tsx's joinUrl) so a visitor who
 * scans it lands straight on the "Register as a user" tab with their
 * organisation's code already filled in, instead of the blank default
 * form. Isolated in its own component because useSearchParams needs a
 * Suspense boundary — same pattern as login/page.tsx's ResetSuccessBanner. */
function RegisterFormWithParams() {
  const params = useSearchParams();
  const initialMode: Mode = params.get("mode") === "user" ? "user" : "org";
  const initialOrgSlug = params.get("org") ?? "";
  // Lets a learner share a link that pre-fills their own referral code
  // (see referral_service.py) — nobody generates these links from the
  // UI yet, but the plain input below still lets someone type a code
  // by hand, so this is a free bonus rather than something this needs.
  const initialReferralCode = params.get("ref") ?? "";
  return <RegisterForm initialMode={initialMode} initialOrgSlug={initialOrgSlug} initialReferralCode={initialReferralCode} />;
}

/** Already logged in-aware wrapper lives in GuestGuard above — this is
 * the actual toggle + form, unchanged otherwise, plus (this session) an
 * optional brand panel mirroring the login page's, off by default since
 * /register has never had one — see Platform Settings' Branding tab. */
function RegisterForm({ initialMode, initialOrgSlug, initialReferralCode }: { initialMode: Mode; initialOrgSlug: string; initialReferralCode: string }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const { data: status } = usePlatformStatus();
  const b = status?.branding;
  const panelPosition = usePanelPosition();
  const showPanel = useShowPanelOnRegister();

  const formCard = (
    <div className="w-full max-w-[380px]">
      {/* Segmented toggle — the only place in this codebase switching
       * between two forms like this, so it's a plain two-button bar
       * rather than borrowing a Tabs/ToggleGroup component that
       * doesn't exist yet elsewhere. */}
      <div className="mb-6 flex rounded-lg border border-line bg-surface p-1">
        <button
          type="button"
          onClick={() => setMode("org")}
          className={`flex-1 rounded-md py-2 text-sm font-medium transition-colors ${mode === "org" ? "bg-primary text-white" : "text-ink-faint hover:text-ink"}`}
        >
          Register organisation
        </button>
        <button
          type="button"
          onClick={() => setMode("user")}
          className={`flex-1 rounded-md py-2 text-sm font-medium transition-colors ${mode === "user" ? "bg-primary text-white" : "text-ink-faint hover:text-ink"}`}
        >
          Register as a user
        </button>
      </div>

      {mode === "org" ? <OrgRegisterForm /> : <UserRegisterForm initialOrgSlug={initialOrgSlug} initialReferralCode={initialReferralCode} />}

      <div className="flex items-center justify-center gap-1.5 pt-6">
        <span className="text-xs text-ink-faint">{b?.register_footer_prompt ?? DEFAULTS.footerPrompt}</span>
        <Link href="/login" className="text-xs font-semibold text-primary">{b?.register_footer_link_text ?? DEFAULTS.footerLinkText}</Link>
      </div>
    </div>
  );

  if (!showPanel) {
    // Today's exact layout — a single centered column, no side panel.
    return <div className="flex min-h-screen items-center justify-center bg-paper p-8">{formCard}</div>;
  }

  return (
    <div className={`flex min-h-screen bg-paper ${panelPosition === "right" ? "flex-row-reverse" : ""}`}>
      <BrandPanel />
      <div className="flex flex-1 items-center justify-center overflow-auto p-8">{formCard}</div>
    </div>
  );
}

function OrgRegisterForm() {
  const [orgName, setOrgName] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  // city/country/pincode are required (shown with a red asterisk,
  // same convention as orgName/name/email/password below); location
  // and gstin are optional — all five are billing/invoice fields, see
  // RegisterRequest's docstring. confirmPassword is a client-only
  // check, same pattern as UserRegisterForm's own below — never sent
  // to the backend, only `password` is.
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [location, setLocation] = useState("");
  const [country, setCountry] = useState("");
  const [pincode, setPincode] = useState("");
  const [gstin, setGstin] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const register = useRegister();
  const { data: platformStatus } = usePlatformStatus();
  const countries = platformStatus?.countries ?? [];
  const b = platformStatus?.branding;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const e2: Record<string, string> = {};
    if (!orgName) e2.orgName = "Organization name is required";
    if (!name) e2.name = "Your name is required";
    if (!/\S+@\S+\.\S+/.test(email)) e2.email = "Enter a valid email address";
    if (!city.trim()) e2.city = "City is required";
    if (!country) e2.country = "Country is required";
    if (!pincode.trim()) e2.pincode = "Pincode is required";
    if (password.length < 8) e2.password = "At least 8 characters";
    if (confirmPassword !== password) e2.confirmPassword = "Passwords don't match";
    setErrors(e2);
    if (Object.keys(e2).length) return;
    register.mutate({
      org_name: orgName, name, email, password, phone: phone.trim() || undefined,
      city: city.trim(), location: location.trim() || undefined,
      country, pincode: pincode.trim(), gstin: gstin.trim() || undefined,
    });
  };

  return (
    <form onSubmit={submit}>
      <h2 className="font-head text-2xl text-ink mb-1.5">{b?.register_org_headline ?? "Create your organization"}</h2>
      <p className="text-sm text-ink-faint mb-6">{b?.register_org_subtext ?? "You'll be the first Org Admin — invite your team afterward."}</p>

      {register.isError && (
        <div className="flex items-center gap-2 rounded-lg bg-danger-soft px-3.5 py-3 mb-4">
          <AlertCircle className="h-4 w-4 text-danger flex-shrink-0" />
          <span className="text-sm text-danger">{register.error instanceof ApiError ? register.error.message : "Something went wrong."}</span>
        </div>
      )}

      <div className="mb-3.5">
        <Label className="mb-1.5 block">Organization name <span className="text-danger">*</span></Label>
        <div className="relative"><Building2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <Input className="pl-9" placeholder="Solara Industries" value={orgName} onChange={(e) => setOrgName(e.target.value)} autoFocus /></div>
        {errors.orgName && <p className="mt-1 text-xs text-danger">{errors.orgName}</p>}
      </div>
      <div className="mb-3.5">
        <Label className="mb-1.5 block">Your name <span className="text-danger">*</span></Label>
        <Input placeholder="Rios Sharma" value={name} onChange={(e) => setName(e.target.value)} />
        {errors.name && <p className="mt-1 text-xs text-danger">{errors.name}</p>}
      </div>
      <div className="mb-3.5">
        <Label className="mb-1.5 block">Work email <span className="text-danger">*</span></Label>
        <div className="relative"><Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <Input className="pl-9" type="email" placeholder="you@solara.com" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        {errors.email && <p className="mt-1 text-xs text-danger">{errors.email}</p>}
      </div>
      <div className="mb-3.5">
        <Label className="mb-1.5 block">Phone</Label>
        <Input placeholder="+91 98765 43210" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </div>
      <div className="mb-3.5">
        <Label className="mb-1.5 block">City <span className="text-danger">*</span></Label>
        <Input placeholder="e.g. Bengaluru" value={city} onChange={(e) => setCity(e.target.value)} />
        {errors.city && <p className="mt-1 text-xs text-danger">{errors.city}</p>}
      </div>
      <div className="mb-3.5">
        <Label className="mb-1.5 block">Location</Label>
        <Input placeholder="e.g. Head Office, Sector 5" value={location} onChange={(e) => setLocation(e.target.value)} />
      </div>
      <div className="mb-3.5">
        <Label className="mb-1.5 block">Country <span className="text-danger">*</span></Label>
        <select
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm outline-none focus-visible:border-primary"
        >
          <option value="">Select a country</option>
          {countries.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        {errors.country && <p className="mt-1 text-xs text-danger">{errors.country}</p>}
      </div>
      <div className="mb-3.5">
        <Label className="mb-1.5 block">Pincode <span className="text-danger">*</span></Label>
        <Input placeholder="e.g. 560001" value={pincode} onChange={(e) => setPincode(e.target.value)} />
        {errors.pincode && <p className="mt-1 text-xs text-danger">{errors.pincode}</p>}
      </div>
      <div className="mb-3.5">
        <Label className="mb-1.5 block">GST number</Label>
        <Input placeholder="e.g. 29ABCDE1234F1Z5" value={gstin} onChange={(e) => setGstin(e.target.value)} />
      </div>
      <div className="mb-3.5">
        <Label className="mb-1.5 block">Password <span className="text-danger">*</span></Label>
        <div className="relative"><Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <Input className="pl-9" type="password" placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        {errors.password && <p className="mt-1 text-xs text-danger">{errors.password}</p>}
      </div>
      <div className="mb-6">
        <Label className="mb-1.5 block">Confirm password <span className="text-danger">*</span></Label>
        <div className="relative"><Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <Input className="pl-9" type="password" placeholder="Re-enter your password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} /></div>
        {errors.confirmPassword && <p className="mt-1 text-xs text-danger">{errors.confirmPassword}</p>}
      </div>

      <Button type="submit" className="w-full h-12" disabled={register.isPending}>
        {register.isPending ? "Creating…" : (b?.register_org_button_text ?? "Create organization")}
      </Button>

      <div className="flex items-center gap-3 my-5">
        <div className="h-px flex-1 bg-line-soft" /><span className="text-xs text-ink-faint">or</span><div className="h-px flex-1 bg-line-soft" />
      </div>
      {/* Google still needs an org name — there's no Google field it
       * could come from — so the button is disabled-looking (greyed via
       * pointer-events) until one's typed above; the component itself
       * also re-checks this and shows an inline error if clicked early. */}
      <div className={!orgName.trim() ? "pointer-events-none opacity-50" : ""}>
        <GoogleSignInButton />
      </div>
      {!orgName.trim() && (
        <p className="mt-1.5 text-center text-[11px] text-ink-faint">Enter your organization name above to continue with Google.</p>
      )}
    </form>
  );
}

function UserRegisterForm({ initialOrgSlug, initialReferralCode }: { initialOrgSlug: string; initialReferralCode: string }) {
  const [orgSlug, setOrgSlug] = useState(initialOrgSlug);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  // Who referred this visitor (see referral_service.py) — optional,
  // validated against the chosen org on submit by the backend. Placed
  // last, right before the password fields, same low-emphasis spot a
  // promo/coupon code usually gets — it's the one field here that
  // isn't about the visitor themselves.
  const [referralCode, setReferralCode] = useState(initialReferralCode);
  // Field order below matches what's actually asked for on the form —
  // phone, location, city, country, then this org's own custom fields
  // (if any), then password + confirm password last. Job
  // title/companyname/bio/timezone were dropped entirely (see
  // UserRegisterRequest's docstring for why) rather than hidden behind
  // a toggle — every field here is shown at once, same visual weight,
  // no "optional" styling. confirmPassword is a client-only check
  // (never sent to the backend — only `password` is in the request
  // body) that the two password fields match.
  const [phone, setPhone] = useState("");
  const [location, setLocation] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  // This org's own custom fields (set by its admin, e.g. a required
  // "Pincode") — keyed by shortname, only known once the org slug
  // resolves, see useLookupOrg.
  const [customValues, setCustomValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const lookup = useLookupOrg(orgSlug.trim());
  const { data: platformStatus } = usePlatformStatus();
  const b = platformStatus?.branding;
  const registerUser = useRegisterUser();
  const profileFields = lookup.data?.profile_fields ?? [];
  const requiredFields = profileFields.filter((f) => f.required);
  const countries = platformStatus?.countries ?? [];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const e2: Record<string, string> = {};
    if (!orgSlug.trim()) e2.orgSlug = "Organisation code is required";
    else if (lookup.isError) e2.orgSlug = "That organisation code wasn't found";
    if (!name.trim()) e2.name = "Your name is required";
    if (!/\S+@\S+\.\S+/.test(email)) e2.email = "Enter a valid email address";
    const missingField = requiredFields.find((f) => !(customValues[f.shortname] ?? "").trim());
    if (missingField) e2.customFields = `"${missingField.name}" is required by this organisation`;
    if (password.length < 8) e2.password = "At least 8 characters";
    if (confirmPassword !== password) e2.confirmPassword = "Passwords don't match";
    setErrors(e2);
    if (Object.keys(e2).length) return;
    registerUser.mutate({
      org_slug: orgSlug.trim(), name, email,
      phone: phone || undefined, location: location || undefined,
      city: city || undefined, country: country || undefined,
      custom_fields: customValues, password,
      referral_code: referralCode.trim() || undefined,
    });
  };

  if (registerUser.isSuccess) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-line bg-surface px-6 py-10 text-center">
        <CheckCircle2 className="h-9 w-9 text-success" />
        <h2 className="font-head text-lg text-ink">Registration submitted</h2>
        <p className="text-sm text-ink-faint">
          An organisation admin needs to approve your account before you can log in. You&apos;ll be able to sign in
          as soon as that happens.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit}>
      <h2 className="font-head text-2xl text-ink mb-1.5">{b?.register_user_headline ?? "Join an organisation"}</h2>
      <p className="text-sm text-ink-faint mb-6">{b?.register_user_subtext ?? "Ask your organisation's admin for its code, then fill in your details."}</p>

      {registerUser.isError && (
        <div className="flex items-center gap-2 rounded-lg bg-danger-soft px-3.5 py-3 mb-4">
          <AlertCircle className="h-4 w-4 text-danger flex-shrink-0" />
          <span className="text-sm text-danger">{registerUser.error instanceof ApiError ? registerUser.error.message : "Something went wrong."}</span>
        </div>
      )}

      <div className="mb-3.5">
        <Label className="mb-1.5 block">Organisation code <span className="text-danger">*</span></Label>
        <div className="relative"><Hash className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <Input className="pl-9" placeholder="solara-industries" value={orgSlug} onChange={(e) => setOrgSlug(e.target.value)} autoFocus={!initialOrgSlug} /></div>
        {errors.orgSlug && <p className="mt-1 text-xs text-danger">{errors.orgSlug}</p>}
        {!errors.orgSlug && orgSlug.trim().length > 1 && (
          lookup.isLoading ? (
            <p className="mt-1 text-xs text-ink-faint">Checking…</p>
          ) : lookup.isError ? (
            <p className="mt-1 flex items-center gap-1 text-xs text-danger"><XCircle className="h-3 w-3" /> Organisation not found</p>
          ) : lookup.data ? (
            <p className="mt-1 flex items-center gap-1 text-xs text-success"><CheckCircle2 className="h-3 w-3" /> Joining {lookup.data.name}</p>
          ) : null
        )}
      </div>
      <div className="mb-3.5">
        <Label className="mb-1.5 block">Your name <span className="text-danger">*</span></Label>
        <div className="relative"><UserIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <Input className="pl-9" placeholder="Rios Sharma" value={name} onChange={(e) => setName(e.target.value)} autoFocus={!!initialOrgSlug} /></div>
        {errors.name && <p className="mt-1 text-xs text-danger">{errors.name}</p>}
      </div>
      <div className="mb-3.5">
        <Label className="mb-1.5 block">Email <span className="text-danger">*</span></Label>
        <div className="relative"><Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <Input className="pl-9" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        {errors.email && <p className="mt-1 text-xs text-danger">{errors.email}</p>}
      </div>
      <div className="mb-3.5">
        <Label className="mb-1.5 block">Phone</Label>
        <Input placeholder="+91 98765 43210" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </div>
      <div className="mb-3.5">
        <Label className="mb-1.5 block">Location</Label>
        <Input placeholder="e.g. Head Office, Sector 5" value={location} onChange={(e) => setLocation(e.target.value)} />
      </div>
      <div className="mb-3.5">
        <Label className="mb-1.5 block">City</Label>
        <Input placeholder="e.g. Bengaluru" value={city} onChange={(e) => setCity(e.target.value)} />
      </div>
      <div className="mb-3.5">
        <Label className="mb-1.5 block">Country</Label>
        <select
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm outline-none focus-visible:border-primary"
        >
          <option value="">Select a country</option>
          {countries.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      {/* This organisation's own required/optional fields (set by its
       * admin) — only shows up once the code above resolves to a real
       * org, same fields the admin's own "Invite a user" dialog has.
       * Comes right before Password, per where this org wants them. */}
      {profileFields.length > 0 && profileFields.map((f) => (
        <div key={f.id} className="mb-3.5">
          <Label className="mb-1.5 block">{f.name} {f.required && <span className="text-danger">*</span>}</Label>
          <CustomFieldInput
            field={f}
            value={customValues[f.shortname] ?? ""}
            onChange={(v) => setCustomValues((prev) => ({ ...prev, [f.shortname]: v }))}
          />
        </div>
      ))}
      {errors.customFields && <p className="mb-3.5 -mt-2 text-xs text-danger">{errors.customFields}</p>}

      <div className="mb-3.5">
        <Label className="mb-1.5 block">Referral code <span className="text-ink-faint font-normal">(optional)</span></Label>
        <div className="relative"><Gift className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <Input
            className="pl-9" placeholder="Got a code from a colleague?"
            value={referralCode} onChange={(e) => setReferralCode(e.target.value)}
          /></div>
      </div>

      <div className="mb-3.5">
        <Label className="mb-1.5 block">Password <span className="text-danger">*</span></Label>
        <div className="relative"><Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <Input className="pl-9" type="password" placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        {errors.password && <p className="mt-1 text-xs text-danger">{errors.password}</p>}
      </div>
      <div className="mb-6">
        <Label className="mb-1.5 block">Confirm password <span className="text-danger">*</span></Label>
        <div className="relative"><Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <Input className="pl-9" type="password" placeholder="Re-enter your password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} /></div>
        {errors.confirmPassword && <p className="mt-1 text-xs text-danger">{errors.confirmPassword}</p>}
      </div>

      <Button type="submit" className="w-full h-12" disabled={registerUser.isPending}>
        {registerUser.isPending ? "Submitting…" : (b?.register_user_button_text ?? "Register")}
      </Button>
    </form>
  );
}
