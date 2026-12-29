"use client";
import { use, useEffect, useRef, useState } from "react";
import { Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMyOrg, useUpdateMyOrg, useUploadOrgLogo, useDeleteOrgLogo } from "@/lib/hooks/use-orgs";
import { OrgSettingsTabs } from "@/components/shell/settings/org-settings-tabs";
import { useResolvedUIStrings, useUIString } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";
import { ApiError } from "@/lib/api-client";
import { industryOptions, timezoneOptions, planLabel } from "@/components/shell/settings/cards";

/** Advisory only — the backend only checks file type (PNG/SVG) and a 2MB
 * size cap (see storage_service.validate_logo_upload), nothing about
 * dimensions. A non-square logo still uploads fine; it just gets
 * cropped wherever the app shows it at a fixed square size (the
 * sidebar, learner nav, the favicon) — this warns about that upfront
 * rather than the admin discovering it after the fact. Resolves null
 * for a file whose intrinsic size can't be read (e.g. a malformed or
 * dimension-less SVG) rather than guessing. */
function checkLogoAspectRatio(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const { naturalWidth: w, naturalHeight: h } = img;
      if (!w || !h) return resolve(null);
      const ratio = w / h;
      if (Math.abs(ratio - 1) > 0.15) {
        resolve("This logo isn't square — it'll be cropped in the sidebar, navigation, and favicon. A square image (e.g. 256×256) looks best.");
      } else {
        resolve(null);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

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
export default function OrgSettingsPage({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = use(params);
  const str = useStr();
  const pageTitle = useUIString("nav.org_settings");
  const { data: org, isLoading } = useMyOrg();
  const updateOrg = useUpdateMyOrg();
  const uploadLogo = useUploadOrgLogo();
  const deleteLogo = useDeleteOrgLogo();
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [logoWarning, setLogoWarning] = useState<string | null>(null);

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
      <OrgSettingsTabs org={orgSlug} />
      <h1 className="mb-6 font-head text-xl text-ink">{pageTitle}</h1>

      {/* Plan / seats banner */}
      <div className="mb-5 flex items-center justify-between rounded-[10px] border border-line bg-surface p-4">
        <div>
          <div className="text-[11.5px] text-ink-faint">{str("settings.plan_label")}</div>
          <div className="font-head text-base capitalize text-ink">{planLabel[org.plan] ?? org.plan}</div>
        </div>
        <div className="h-8 w-px bg-line-soft" />
        <div>
          <div className="text-[11.5px] text-ink-faint">{str("settings.seats_used_label")}</div>
          <div className="font-head text-base text-ink">
            {org.user_count} <span className="font-body text-[12.5px] font-normal text-ink-faint">{str("settings.seats_of", { limit: org.user_limit })}</span>
          </div>
        </div>
        <div className="max-w-[180px] text-right text-[11.5px] text-ink-faint">
          {str("settings.need_more_seats")}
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
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              setLogoError(null);
              setLogoWarning(await checkLogoAspectRatio(f));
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
              {uploadLogo.isPending ? str("settings.uploading_logo") : org.logo_url ? str("settings.replace_logo") : str("settings.upload_logo")}
            </button>
            {org.logo_url && (
              <button
                type="button"
                onClick={() => deleteLogo.mutate()}
                disabled={deleteLogo.isPending}
                className="text-[12.5px] font-medium text-danger"
              >
                {str("settings.remove_logo")}
              </button>
            )}
          </div>
          <div className="text-[11px] text-ink-faint">{str("settings.logo_hint")}</div>
          {logoError && <p className="mt-1 text-[11px] text-danger">{logoError}</p>}
          {!logoError && logoWarning && <p className="mt-1 text-[11px] text-amber">{logoWarning}</p>}
        </div>
      </div>

      {/* Profile form */}
      <form onSubmit={save} className="mb-4 rounded-[10px] border border-line bg-surface p-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("settings.org_name_label")}</Label>
            <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </div>
          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("settings.url_slug_label")}</Label>
            <Input
              value={draft.slug}
              onChange={(e) => setDraft({ ...draft, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })}
            />
          </div>
          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("settings.industry_label")}</Label>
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
            <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("settings.timezone_label")}</Label>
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
          <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("settings.contact_email_label")}</Label>
          <Input type="email" value={draft.contact_email} onChange={(e) => setDraft({ ...draft, contact_email: e.target.value })} />
        </div>

        <div className="mt-5 flex items-center justify-between gap-3 border-t border-line-soft pt-4">
          <div>
            <div className="mb-0.5 text-[13px] font-medium text-ink">{str("settings.custom_username_label")}</div>
            <p className="text-[12px] text-ink-soft">{str("settings.custom_username_desc")}</p>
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
            {updateOrg.isPending ? str("common.saving") : str("settings.save_changes_button")}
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
              {str("admin_courses.cancel")}
            </button>
          )}
          {saved && <span className="text-xs text-success">{str("common.saved")}</span>}
        </div>
      </form>
    </div>
  );
}
