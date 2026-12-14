"use client";
import { useEffect, useRef, useState } from "react";
import { Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMyOrg, useUpdateMyOrg, useUploadOrgLogo, useDeleteOrgLogo } from "@/lib/hooks/use-orgs";
import { useUIString } from "@/lib/hooks/use-ui-strings";
import { ApiError } from "@/lib/api-client";
import { industryOptions, timezoneOptions, planLabel } from "@/components/shell/settings/cards";

type Draft = {
  name: string; slug: string; industry: string; timezone: string; contact_email: string;
  allow_custom_username: boolean;
};

// Org Settings' default/index page — just the org profile (name, slug,
// logo, industry, timezone, contact email, custom-username toggle) and
// the plan/seats banner. Everything else that used to live on this one
// long-scrolling page (Billing details, Payment gateway, Live Classes,
// Language customisation, Danger zone) now has its own sub-page under
// /settings/*, reached via the sidebar's WordPress-admin-style submenu
// under "Org Settings" (see components/shell/sidebar.tsx) — see that
// file's comment for why this was split out.
export default function OrgSettingsPage() {
  const pageTitle = useUIString("nav.org_settings");
  const { data: org, isLoading } = useMyOrg();
  const updateOrg = useUpdateMyOrg();
  const uploadLogo = useUploadOrgLogo();
  const deleteLogo = useDeleteOrgLogo();
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [logoError, setLogoError] = useState<string | null>(null);

  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState(false);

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

  return (
    <div className="max-w-[640px] overflow-auto p-5 md:p-8">
      <h1 className="mb-6 font-head text-xl text-ink">{pageTitle}</h1>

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
    </div>
  );
}
