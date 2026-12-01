"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, AlertCircle, CreditCard, Video, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useMyOrg, useUpdateMyOrg, useDeactivateMyOrg, useUploadOrgLogo, useDeleteOrgLogo,
  useRequestOrgDeletion, useCancelOrgDeletionRequest, useFinalizeOrgDeletion,
} from "@/lib/hooks/use-orgs";
import type { Org } from "@/lib/types";
import { API_URL, ApiError } from "@/lib/api-client";
import { ALL_COUNTRIES } from "@/lib/countries";

function BillingDetailsCard({ org }: { org: Org }) {
  const updateOrg = useUpdateMyOrg();
  const [gstin, setGstin] = useState(org.gstin ?? "");
  const [billingAddress, setBillingAddress] = useState(org.billing_address ?? "");
  const [city, setCity] = useState(org.city ?? "");
  const [pincode, setPincode] = useState(org.pincode ?? "");
  const [country, setCountry] = useState(org.country ?? "");
  const [billingState, setBillingState] = useState(org.billing_state ?? "");
  const [saved, setSaved] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const dirty =
    gstin !== (org.gstin ?? "") || billingAddress !== (org.billing_address ?? "") ||
    city !== (org.city ?? "") || pincode !== (org.pincode ?? "") || country !== (org.country ?? "") ||
    billingState !== (org.billing_state ?? "");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dirty) return;
    setLocalError(null);
    updateOrg.mutate(
      { gstin, billing_address: billingAddress, city, pincode, country, billing_state: billingState },
      {
        onSuccess: () => {
          setSaved(true);
          setTimeout(() => setSaved(false), 2000);
        },
        onError: (err) => setLocalError(err instanceof ApiError ? err.message : "Couldn't save."),
      }
    );
  };

  return (
    <section className="mb-6 rounded-[14px] border border-line bg-surface p-5">
      <h2 className="mb-1 font-head text-[14.5px] text-ink">Billing details</h2>
      <p className="mb-4 text-[12px] text-ink-faint">
        Shown as "Billed to" on your subscription and course-enrolment invoices. GSTIN is optional — leave it blank if
        your organization isn't GST-registered.
      </p>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <div>
          <Label className="mb-1 block text-[11.5px] text-ink-soft">Location</Label>
          <Input value={billingAddress} onChange={(e) => setBillingAddress(e.target.value)} placeholder="Office address for invoices" />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">City</Label>
            <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Bengaluru" />
          </div>
          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">Pincode</Label>
            <Input value={pincode} onChange={(e) => setPincode(e.target.value)} placeholder="e.g. 560001" />
          </div>
          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">Country</Label>
            <select
              className="h-9 w-full rounded-md border border-line-soft bg-surface px-2.5 text-[13px]"
              value={country}
              onChange={(e) => { setCountry(e.target.value); if (e.target.value !== "India") setBillingState(""); }}
            >
              <option value="">Select country…</option>
              {ALL_COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">GSTIN (optional)</Label>
            <Input value={gstin} onChange={(e) => setGstin(e.target.value)} placeholder="29ABCDE1234F1Z5" />
          </div>
          {country === "India" && (
            <div>
              <Label className="mb-1 block text-[11.5px] text-ink-soft">State</Label>
              <Input value={billingState} onChange={(e) => setBillingState(e.target.value)} placeholder="e.g. Karnataka" />
            </div>
          )}
        </div>
        <p className="text-[11px] text-ink-faint">
          Your subscription invoice shows CGST+SGST when your state matches Riosmart's own registered state, and IGST
          otherwise.
        </p>
        {localError && <p className="text-[12px] text-danger">{localError}</p>}
        <div className="flex items-center gap-2">
          <Button type="submit" disabled={!dirty || updateOrg.isPending}>{updateOrg.isPending ? "Saving…" : "Save"}</Button>
          {saved && <span className="text-xs text-success">Saved</span>}
        </div>
      </form>
    </section>
  );
}

function RazorpayGatewayCard({ org }: { org: Org }) {
  const updateOrg = useUpdateMyOrg();
  const [keyId, setKeyId] = useState(org.razorpay_key_id ?? "");
  const [keySecret, setKeySecret] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [saved, setSaved] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // Secrets never come back from the API, so there's nothing to diff
  // them against — only the key id (which does round-trip) tells us
  // whether this card is dirty, plus whichever secret boxes the admin
  // has actually typed into.
  const dirty = keyId !== (org.razorpay_key_id ?? "") || keySecret.trim() !== "" || webhookSecret.trim() !== "";
  const webhookUrl = `${API_URL}/api/v1/courses/webhook/razorpay/${org.id}`;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dirty) return;
    setLocalError(null);
    const body: { razorpay_key_id?: string; razorpay_key_secret?: string; razorpay_webhook_secret?: string } = {
      razorpay_key_id: keyId.trim(),
    };
    if (keySecret.trim() !== "") body.razorpay_key_secret = keySecret.trim();
    if (webhookSecret.trim() !== "") body.razorpay_webhook_secret = webhookSecret.trim();
    updateOrg.mutate(body, {
      onSuccess: () => {
        setKeySecret("");
        setWebhookSecret("");
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
      },
      onError: (err) => setLocalError(err instanceof ApiError ? err.message : "Couldn't save."),
    });
  };

  return (
    <section className="mb-6 rounded-[14px] border border-line bg-surface p-5">
      <div className="mb-1 flex items-center gap-2">
        <CreditCard size={15} className="text-ink-faint" />
        <h2 className="font-head text-[14.5px] text-ink">Payment gateway (Razorpay)</h2>
      </div>
      <p className="mb-4 text-[12px] text-ink-faint">
        Your own Razorpay account — paid course enrolment money goes straight here, not to Riosmart. Required before you can
        turn on paid enrolment for any course.
      </p>

      <form onSubmit={submit} className="flex flex-col gap-3">
        <div>
          <Label className="mb-1 block text-[11.5px] text-ink-soft">Key ID</Label>
          <Input value={keyId} onChange={(e) => setKeyId(e.target.value)} placeholder="rzp_live_xxxxxxxxxxxx" />
        </div>
        <div>
          <Label className="mb-1 block text-[11.5px] text-ink-soft">
            Key secret {org.razorpay_key_secret_set && <span className="text-ink-faint">(already set — leave blank to keep it)</span>}
          </Label>
          <Input type="password" value={keySecret} onChange={(e) => setKeySecret(e.target.value)} placeholder={org.razorpay_key_secret_set ? "••••••••••••" : ""} />
        </div>
        <div>
          <Label className="mb-1 block text-[11.5px] text-ink-soft">
            Webhook secret {org.razorpay_webhook_secret_set && <span className="text-ink-faint">(already set — leave blank to keep it)</span>}
          </Label>
          <Input type="password" value={webhookSecret} onChange={(e) => setWebhookSecret(e.target.value)} placeholder={org.razorpay_webhook_secret_set ? "••••••••••••" : ""} />
        </div>
        <div className="rounded-md border border-line-soft bg-bg-soft px-3 py-2.5">
          <div className="mb-0.5 text-[11px] text-ink-faint">Webhook URL — add this in your Razorpay dashboard, subscribed to "payment.captured"</div>
          <code className="break-all text-[11.5px] text-ink">{webhookUrl}</code>
        </div>
        {localError && <p className="text-[12px] text-danger">{localError}</p>}
        <div className="flex items-center gap-2">
          <Button type="submit" disabled={!dirty || updateOrg.isPending}>{updateOrg.isPending ? "Saving…" : "Save"}</Button>
          {saved && <span className="text-xs text-success">Saved</span>}
        </div>
      </form>
    </section>
  );
}

/** Each org brings its OWN BigBlueButton server and Zoom account for
 * Live Classes — same self-service pattern as RazorpayGatewayCard
 * above, same never-round-trips-the-secret convention. There's no
 * platform-wide shared credential; a provider only becomes choosable
 * on the "Schedule a live class" form once its own fields here are
 * filled in (see backend's live_class_service.available_providers). */
function LiveClassesCredentialsCard({ org }: { org: Org }) {
  const updateOrg = useUpdateMyOrg();
  const [bbbServerUrl, setBbbServerUrl] = useState(org.bbb_server_url ?? "");
  const [bbbSharedSecret, setBbbSharedSecret] = useState("");
  const [zoomAccountId, setZoomAccountId] = useState(org.zoom_account_id ?? "");
  const [zoomClientId, setZoomClientId] = useState(org.zoom_client_id ?? "");
  const [zoomClientSecret, setZoomClientSecret] = useState("");
  const [saved, setSaved] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const dirty = bbbServerUrl !== (org.bbb_server_url ?? "") || bbbSharedSecret.trim() !== ""
    || zoomAccountId !== (org.zoom_account_id ?? "") || zoomClientId !== (org.zoom_client_id ?? "") || zoomClientSecret.trim() !== "";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dirty) return;
    setLocalError(null);
    const body: {
      bbb_server_url?: string; bbb_shared_secret?: string;
      zoom_account_id?: string; zoom_client_id?: string; zoom_client_secret?: string;
    } = { bbb_server_url: bbbServerUrl.trim(), zoom_account_id: zoomAccountId.trim(), zoom_client_id: zoomClientId.trim() };
    if (bbbSharedSecret.trim() !== "") body.bbb_shared_secret = bbbSharedSecret.trim();
    if (zoomClientSecret.trim() !== "") body.zoom_client_secret = zoomClientSecret.trim();
    updateOrg.mutate(body, {
      onSuccess: () => {
        setBbbSharedSecret("");
        setZoomClientSecret("");
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
      },
      onError: (err) => setLocalError(err instanceof ApiError ? err.message : "Couldn't save."),
    });
  };

  return (
    <section className="mb-6 rounded-[14px] border border-line bg-surface p-5">
      <div className="mb-1 flex items-center gap-2">
        <Video size={15} className="text-ink-faint" />
        <h2 className="font-head text-[14.5px] text-ink">Live Classes (BigBlueButton / Zoom)</h2>
      </div>
      <p className="mb-4 text-[12px] text-ink-faint">
        Your own video provider credentials — live classes you schedule run on your own BigBlueButton server or
        Zoom account, not a shared one. A provider only shows up when scheduling a class once its own fields below
        are filled in.
      </p>

      <form onSubmit={submit} className="flex flex-col gap-4">
        <div>
          <h3 className="mb-2 text-[12.5px] font-medium text-ink">BigBlueButton</h3>
          <div className="flex flex-col gap-3">
            <div>
              <Label className="mb-1 block text-[11.5px] text-ink-soft">Server URL</Label>
              <Input value={bbbServerUrl} onChange={(e) => setBbbServerUrl(e.target.value)} placeholder="https://bbb.example.com/bigbluebutton/" />
            </div>
            <div>
              <Label className="mb-1 block text-[11.5px] text-ink-soft">
                Shared secret {org.bbb_shared_secret_set && <span className="text-ink-faint">(already set — leave blank to keep it)</span>}
              </Label>
              <Input type="password" value={bbbSharedSecret} onChange={(e) => setBbbSharedSecret(e.target.value)} placeholder={org.bbb_shared_secret_set ? "••••••••••••" : ""} />
            </div>
          </div>
        </div>

        <div>
          <h3 className="mb-2 text-[12.5px] font-medium text-ink">Zoom (Server-to-Server OAuth app)</h3>
          <div className="flex flex-col gap-3">
            <div>
              <Label className="mb-1 block text-[11.5px] text-ink-soft">Account ID</Label>
              <Input value={zoomAccountId} onChange={(e) => setZoomAccountId(e.target.value)} placeholder="Zoom account ID" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="mb-1 block text-[11.5px] text-ink-soft">Client ID</Label>
                <Input value={zoomClientId} onChange={(e) => setZoomClientId(e.target.value)} placeholder="Client ID" />
              </div>
              <div>
                <Label className="mb-1 block text-[11.5px] text-ink-soft">
                  Client secret {org.zoom_client_secret_set && <span className="text-ink-faint">(already set — leave blank to keep it)</span>}
                </Label>
                <Input type="password" value={zoomClientSecret} onChange={(e) => setZoomClientSecret(e.target.value)} placeholder={org.zoom_client_secret_set ? "••••••••••••" : ""} />
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-ink-faint">
          <KeyRound className="h-3 w-3" />
          A provider stays unavailable to schedule until all of its own fields above are set.
        </div>

        {localError && <p className="text-[12px] text-danger">{localError}</p>}
        <div className="flex items-center gap-2">
          <Button type="submit" disabled={!dirty || updateOrg.isPending}>{updateOrg.isPending ? "Saving…" : "Save"}</Button>
          {saved && <span className="text-xs text-success">Saved</span>}
        </div>
      </form>
    </section>
  );
}

const industryOptions = ["Manufacturing", "Automotive", "Logistics", "Retail", "Healthcare", "Technology", "Other"];
const timezoneOptions = ["Asia/Kolkata", "America/New_York", "America/Sao_Paulo", "Europe/London", "UTC"];

const planLabel: Record<string, string> = { starter: "Starter", growth: "Growth", enterprise: "Enterprise" };

type Draft = {
  name: string; slug: string; industry: string; timezone: string; contact_email: string;
  allow_custom_username: boolean;
};

export default function OrgSettingsPage() {
  const { data: org, isLoading } = useMyOrg();
  const updateOrg = useUpdateMyOrg();
  const deactivate = useDeactivateMyOrg();
  const uploadLogo = useUploadOrgLogo();
  const deleteLogo = useDeleteOrgLogo();
  const requestDeletion = useRequestOrgDeletion();
  const cancelDeletionRequest = useCancelOrgDeletionRequest();
  const finalizeDeletion = useFinalizeOrgDeletion();
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const router = useRouter();

  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState(false);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [deletionNote, setDeletionNote] = useState("");
  const [confirmRequestDeletion, setConfirmRequestDeletion] = useState(false);
  const [finalizeConfirmText, setFinalizeConfirmText] = useState("");

  // Seed the draft once the org loads — and again whenever a save
  // succeeds, so "dirty" goes back to false against the new saved values.
  useEffect(() => {
    if (org) {
      setDraft({
        name: org.name,
        slug: org.slug,
        industry: org.industry ?? industryOptions[0],
        timezone: org.timezone,
        contact_email: org.contact_email ?? "",
        allow_custom_username: org.allow_custom_username,
      });
    }
  }, [org]);

  if (isLoading || !org || !draft) {
    return <div className="p-8 text-sm text-ink-faint">Loading…</div>;
  }

  const dirty =
    draft.name !== org.name ||
    draft.slug !== org.slug ||
    draft.industry !== (org.industry ?? industryOptions[0]) ||
    draft.timezone !== org.timezone ||
    draft.contact_email !== (org.contact_email ?? "") ||
    draft.allow_custom_username !== org.allow_custom_username;

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dirty) return;
    // Backend's contact_email is EmailStr | None — "" is neither a valid
    // email nor null, and 422s. Send null when the field is empty.
    updateOrg.mutate(
      { ...draft, contact_email: draft.contact_email.trim() === "" ? null : draft.contact_email },
      {
        onSuccess: () => {
          setSaved(true);
          setTimeout(() => setSaved(false), 2000);
        },
      }
    );
  };

  const confirmedDeactivate = () => {
    deactivate.mutate(undefined, {
      onSuccess: () => {
        // Every session org-wide, including this one, just got revoked
        // server-side — the token in localStorage is already dead, so
        // there's nothing left to do here but send the admin to log back
        // in (which will now be blocked, same as any suspended org).
        localStorage.removeItem("access_token");
        localStorage.removeItem("refresh_token");
        router.push("/login");
      },
    });
  };

  return (
    <div className="max-w-[640px] overflow-auto p-5 md:p-8">
      <h1 className="mb-6 font-head text-xl text-ink">Org Settings</h1>

      {/* Plan / seats banner */}
      <div className="mb-5 flex items-center justify-between rounded-[10px] border border-line bg-surface p-4">
        <div>
          <div className="text-[11.5px] text-ink-faint">Plan</div>
          <div className="font-head text-base capitalize text-ink">{planLabel[org.plan] ?? org.plan}</div>
        </div>
        <div className="h-8 w-px bg-line-soft" />
        <div>
          <div className="text-[11.5px] text-ink-faint">Seats used</div>
          <div className="font-head text-base text-ink">
            {org.user_count} <span className="font-body text-[12.5px] font-normal text-ink-faint">of {org.user_limit}</span>
          </div>
        </div>
        <div className="max-w-[180px] text-right text-[11.5px] text-ink-faint">
          Need more seats? Contact Riosmart to raise your limit.
        </div>
      </div>

      {/* Domain restriction now lives on Users & Access — it's about who
       * can be invited/join, not the org's own profile. */}

      {/* Logo */}
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-[10px] border-2 border-dashed border-line">
          {org.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={org.logo_url} alt="" className="h-full w-full rounded-[10px] object-cover" />
          ) : (
            <Building2 className="h-5 w-5 text-ink-faint" />
          )}
        </div>
        <div>
          <input
            ref={logoInputRef} type="file" accept="image/png,image/svg+xml,.png,.svg" className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              setLogoError(null);
              uploadLogo.mutate(f, { onError: (err) => setLogoError(err instanceof ApiError ? err.message : "Couldn't upload logo.") });
            }}
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              disabled={uploadLogo.isPending}
              className="text-[12.5px] font-medium text-primary"
            >
              {uploadLogo.isPending ? "Uploading…" : org.logo_url ? "Replace logo" : "Upload logo"}
            </button>
            {org.logo_url && (
              <button
                type="button"
                onClick={() => deleteLogo.mutate()}
                disabled={deleteLogo.isPending}
                className="text-[12.5px] font-medium text-danger"
              >
                Remove
              </button>
            )}
          </div>
          <div className="text-[11px] text-ink-faint">PNG or SVG, shown on the learner login and reports</div>
          {logoError && <p className="mt-1 text-[11px] text-danger">{logoError}</p>}
        </div>
      </div>

      {/* Profile form */}
      <form onSubmit={save} className="mb-4 rounded-[10px] border border-line bg-surface p-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">Organization name</Label>
            <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </div>
          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">URL slug</Label>
            <Input
              value={draft.slug}
              onChange={(e) => setDraft({ ...draft, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })}
            />
          </div>
          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">Industry</Label>
            <select
              value={draft.industry}
              onChange={(e) => setDraft({ ...draft, industry: e.target.value })}
              className="h-10 w-full rounded-md border border-line bg-surface px-2.5 text-[13px] outline-none focus-visible:border-primary"
            >
              {industryOptions.map((i) => (
                <option key={i}>{i}</option>
              ))}
            </select>
          </div>
          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">Timezone</Label>
            <select
              value={draft.timezone}
              onChange={(e) => setDraft({ ...draft, timezone: e.target.value })}
              className="h-10 w-full rounded-md border border-line bg-surface px-2.5 text-[13px] outline-none focus-visible:border-primary"
            >
              {timezoneOptions.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4">
          <Label className="mb-1 block text-[11.5px] text-ink-soft">Billing/contact email</Label>
          <Input type="email" value={draft.contact_email} onChange={(e) => setDraft({ ...draft, contact_email: e.target.value })} />
        </div>

        <div className="mt-5 flex items-center justify-between gap-3 border-t border-line-soft pt-4">
          <div>
            <div className="mb-0.5 text-[13px] font-medium text-ink">Allow custom usernames</div>
            <p className="text-[12px] text-ink-soft">
              By default every user logs in with their email. Turn this on to let users set their own
              username from their profile — they can still log in with their email either way.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDraft({ ...draft, allow_custom_username: !draft.allow_custom_username })}
            className={`relative h-6 w-11 flex-shrink-0 rounded-full transition-colors ${draft.allow_custom_username ? "bg-primary" : "bg-line"}`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${draft.allow_custom_username ? "translate-x-5" : "translate-x-0.5"}`}
            />
          </button>
        </div>

        {updateOrg.isError && (
          <p className="mt-3 text-[12px] text-danger">
            {updateOrg.error instanceof ApiError ? updateOrg.error.message : "Couldn't save — try again."}
          </p>
        )}

        <div className="mt-5 flex items-center gap-3">
          <Button type="submit" disabled={!dirty || updateOrg.isPending}>
            {updateOrg.isPending ? "Saving…" : "Save changes"}
          </Button>
          {dirty && (
            <button
              type="button"
              onClick={() => setDraft({
                name: org.name, slug: org.slug, industry: org.industry ?? industryOptions[0],
                timezone: org.timezone, contact_email: org.contact_email ?? "", allow_custom_username: org.allow_custom_username,
              })}
              disabled={updateOrg.isPending}
              className="text-xs text-ink-faint"
            >
              Cancel
            </button>
          )}
          {saved && <span className="text-xs text-success">Saved</span>}
        </div>
      </form>

      <BillingDetailsCard org={org} />

      <RazorpayGatewayCard org={org} />

      <LiveClassesCredentialsCard org={org} />

      {/* Danger zone */}
      <div className="rounded-[10px] border border-danger/20 bg-danger-soft p-5">
        <div className="mb-1.5 font-head text-sm text-ink">Danger zone</div>
        {confirmDeactivate ? (
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] text-ink-soft">
              Deactivate {org.name}? Learners lose access immediately; data is kept and can be restored by Riosmart support.
            </span>
            <div className="flex flex-shrink-0 items-center gap-2">
              <button
                onClick={confirmedDeactivate}
                disabled={deactivate.isPending}
                className="rounded-md border border-danger px-3.5 py-2 text-xs font-medium text-danger"
              >
                {deactivate.isPending ? "Deactivating…" : "Confirm"}
              </button>
              <button onClick={() => setConfirmDeactivate(false)} className="text-xs text-ink-faint">
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] text-ink-soft">
              Deactivating pauses learner access without deleting any data. To permanently delete your organisation
              instead, use the section below.
            </span>
            <button
              onClick={() => setConfirmDeactivate(true)}
              className="ml-3 flex-shrink-0 rounded-md border border-danger px-3.5 py-2 text-xs font-medium text-danger"
            >
              Deactivate organization
            </button>
          </div>
        )}
        {deactivate.isError && (
          <p className="mt-3 flex items-center gap-1.5 text-[12px] text-danger">
            <AlertCircle className="h-3.5 w-3.5" />
            {deactivate.error instanceof ApiError ? deactivate.error.message : "Couldn't deactivate — try again."}
          </p>
        )}
      </div>

      {/* Delete organisation — a separate, Super-Admin-approved workflow
       * from plain Deactivate above. */}
      <div className="mt-5 rounded-[10px] border border-danger/20 bg-danger-soft p-5">
        <div className="mb-1.5 font-head text-sm text-ink">Delete organization</div>

        {!org.deletion_requested_at && (
          confirmRequestDeletion ? (
            <div>
              <Label className="mb-1 block text-[11.5px] text-ink-soft">Reason (optional, shown to the Super Admin)</Label>
              <textarea
                value={deletionNote}
                onChange={(e) => setDeletionNote(e.target.value)}
                rows={2}
                maxLength={1000}
                className="mb-3 w-full rounded-md border border-line bg-surface px-2.5 py-2 text-[13px] outline-none focus-visible:border-primary"
                placeholder="e.g. we're shutting down / moving to another tool"
              />
              <div className="flex items-center gap-2">
                <button
                  onClick={() =>
                    requestDeletion.mutate(deletionNote.trim() || undefined, {
                      onSuccess: () => setConfirmRequestDeletion(false),
                    })
                  }
                  disabled={requestDeletion.isPending}
                  className="rounded-md border border-danger px-3.5 py-2 text-xs font-medium text-danger"
                >
                  {requestDeletion.isPending ? "Sending…" : "Send deletion request"}
                </button>
                <button onClick={() => setConfirmRequestDeletion(false)} className="text-xs text-ink-faint">
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] text-ink-soft">
                Request permanent deletion. A Super Admin must approve it — once approved your organisation is
                suspended, and after a 15-day cooling-off period you can delete everything for good, yourself.
              </span>
              <button
                onClick={() => setConfirmRequestDeletion(true)}
                className="ml-3 flex-shrink-0 rounded-md border border-danger px-3.5 py-2 text-xs font-medium text-danger"
              >
                Request deletion
              </button>
            </div>
          )
        )}

        {org.deletion_requested_at && !org.deletion_approved_at && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] text-ink-soft">
              Deletion requested on {new Date(org.deletion_requested_at).toLocaleDateString()} — waiting on a Super
              Admin to approve it.
            </span>
            <button
              onClick={() => cancelDeletionRequest.mutate()}
              disabled={cancelDeletionRequest.isPending}
              className="ml-3 flex-shrink-0 rounded-md border border-line px-3.5 py-2 text-xs font-medium text-ink-soft"
            >
              {cancelDeletionRequest.isPending ? "Cancelling…" : "Cancel request"}
            </button>
          </div>
        )}

        {org.deletion_approved_at && (
          <div>
            {org.deletion_eligible_at && new Date(org.deletion_eligible_at) > new Date() ? (
              <p className="text-[12.5px] text-ink-soft">
                Approved — your organisation is suspended. You'll be able to permanently delete everything, including
                all users, courses and certificates, from{" "}
                <span className="font-medium text-ink">{new Date(org.deletion_eligible_at).toLocaleDateString()}</span> onward.
              </p>
            ) : (
              <div>
                <p className="mb-2 text-[12.5px] text-ink-soft">
                  You can now permanently delete everything in <span className="font-medium text-ink">{org.name}</span> —
                  all users, courses, enrolments and certificates. This cannot be undone. Type the organisation name to confirm.
                </p>
                <div className="flex items-center gap-2">
                  <Input
                    value={finalizeConfirmText}
                    onChange={(e) => setFinalizeConfirmText(e.target.value)}
                    placeholder={org.name}
                    className="max-w-[220px]"
                  />
                  <button
                    onClick={() =>
                      finalizeDeletion.mutate(undefined, {
                        onSuccess: () => {
                          localStorage.removeItem("access_token");
                          localStorage.removeItem("refresh_token");
                          router.push("/login");
                        },
                      })
                    }
                    disabled={finalizeConfirmText !== org.name || finalizeDeletion.isPending}
                    className="flex-shrink-0 rounded-md border border-danger bg-danger px-3.5 py-2 text-xs font-medium text-white disabled:opacity-50"
                  >
                    {finalizeDeletion.isPending ? "Deleting…" : "Delete everything permanently"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {(requestDeletion.isError || cancelDeletionRequest.isError || finalizeDeletion.isError) && (
          <p className="mt-3 flex items-center gap-1.5 text-[12px] text-danger">
            <AlertCircle className="h-3.5 w-3.5" />
            {[requestDeletion.error, cancelDeletionRequest.error, finalizeDeletion.error]
              .filter((e): e is ApiError => e instanceof ApiError)
              .map((e) => e.message)[0] ?? "Something went wrong — try again."}
          </p>
        )}
      </div>
    </div>
  );
}
