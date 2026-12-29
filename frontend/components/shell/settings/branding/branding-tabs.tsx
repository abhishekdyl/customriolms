"use client";
import { useEffect, useRef, useState } from "react";
import { ExternalLink, ImagePlus, Type } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useBranding, useUpdateBranding, useUploadBrandingAsset, useDeleteBrandingAsset,
} from "@/lib/hooks/use-branding";
import {
  PORTAL_FONT_CHOICES,
  type OrgBranding, type OrgBrandingUpdate, type BrandingUploadSlot,
} from "@/lib/branding";
import { useUIString } from "@/lib/hooks/use-ui-strings";
import { ApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";

// Only these two tabs for now — the other 5 (Menu and footer / Sign-in
// page / Registration page / Logo and banner layout / Pattern) are
// deliberately hidden until a follow-up pass; their fields already
// exist on the backend (Org.portal_* / OrgBrandingOut) and the draft
// object below still carries them untouched, so turning them back on
// later is just re-adding their tab + sub-component, no data migration.
type SubTab = "logo_colour" | "font_size";

const SUB_TABS: { value: SubTab; labelKey: string; icon: typeof ImagePlus }[] = [
  { value: "logo_colour", labelKey: "settings.branding_tab_logo_colour", icon: ImagePlus },
  { value: "font_size", labelKey: "settings.branding_tab_font_size", icon: Type },
];

// One Google Fonts request covering every picker option, so the font
// grid (and anywhere else these are used) renders in the ACTUAL
// typeface, not just a label — loaded once, high up, rather than once
// per card.
const GOOGLE_FONTS_HREF =
  "https://fonts.googleapis.com/css2?" +
  [
    "family=Schibsted+Grotesk:wght@400;600",
    "family=Inter:wght@400;600",
    "family=Open+Sans:wght@400;600",
    "family=Roboto:wght@400;700",
    "family=Source+Sans+3:wght@400;600",
    "family=Noto+Sans:wght@400;600",
    "family=Poppins:wght@400;600",
    "family=Mukta:wght@400;600",
  ].join("&") +
  "&display=swap";

const FONT_CSS_FAMILY: Record<string, string> = {
  schibsted_grotesk: "'Schibsted Grotesk', sans-serif",
  inter: "'Inter', sans-serif",
  open_sans: "'Open Sans', sans-serif",
  roboto: "'Roboto', sans-serif",
  source_sans: "'Source Sans 3', sans-serif",
  noto_sans: "'Noto Sans', sans-serif",
  poppins: "'Poppins', sans-serif",
  mukta: "'Mukta', sans-serif",
  custom: "'OrgCustomFont', sans-serif",
};

// Every text/dropdown/toggle field this page edits, as one draft object
// PATCHed together via "Save branding" — uploads (handled separately,
// below) take effect immediately on choosing a file, same convention as
// the org logo upload on the General tab.
type Draft = OrgBrandingUpdate;

function draftFrom(b: OrgBranding): Draft {
  const {
    portal_logo_dark_url, portal_favicon_url, portal_custom_font_url,
    portal_sign_in_banner_image_url, portal_sign_in_banner_image_phone_url,
    portal_registration_banner_image_url, portal_registration_banner_image_phone_url,
    ...rest
  } = b;
  return { ...rest };
}

export function BrandingTabs() {
  const { data: branding, isLoading } = useBranding();
  const update = useUpdateBranding();
  const [tab, setTab] = useState<SubTab>("logo_colour");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState(false);
  const heading = useUIString("settings.branding_heading");
  const seeSignInLabel = useUIString("settings.branding_see_sign_in_page");

  useEffect(() => {
    if (branding) setDraft(draftFrom(branding));
  }, [branding]);

  if (isLoading || !branding || !draft) {
    return <div className="p-8 text-sm text-ink-faint">Loading…</div>;
  }

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => (d ? { ...d, [key]: value } : d));
  const dirty = JSON.stringify(draft) !== JSON.stringify(draftFrom(branding));

  const save = () => {
    update.mutate(draft, {
      onSuccess: () => {
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
      },
    });
  };

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="font-head text-xl text-ink">{heading}</h1>
        <a href="/login" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-[12.5px] font-medium text-primary">
          {seeSignInLabel} <ExternalLink size={13} />
        </a>
      </div>

      <div className="mb-5 flex flex-wrap gap-1.5 border-b border-line-soft pb-3">
        {SUB_TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.value}
              type="button"
              onClick={() => setTab(t.value)}
              className={cn(
                "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-medium transition-colors",
                tab === t.value ? "bg-ink text-white" : "text-ink-soft hover:bg-line-soft",
              )}
            >
              <Icon size={13} />
              <SubTabLabel labelKey={t.labelKey} />
            </button>
          );
        })}
      </div>

      <div className="rounded-[14px] border border-line bg-surface p-5">
        {tab === "logo_colour" && <LogoColourTab branding={branding} draft={draft} set={set} />}
        {tab === "font_size" && <FontSizeTab branding={branding} draft={draft} set={set} />}
      </div>

      {update.isError && (
        <p className="mt-3 text-[12px] text-danger">
          {update.error instanceof ApiError ? update.error.message : "Couldn't save — try again."}
        </p>
      )}
      <div className="sticky bottom-4 mt-5 flex items-center gap-3 rounded-[10px] border border-line bg-surface p-3 shadow-sm">
        <Button type="button" disabled={!dirty || update.isPending} onClick={save}>
          {update.isPending ? "Saving…" : "Save branding"}
        </Button>
        {saved && <span className="text-xs text-success">Saved</span>}
      </div>
    </div>
  );
}

function SubTabLabel({ labelKey }: { labelKey: string }) {
  return <>{useUIString(labelKey)}</>;
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <Label className="mb-1 block text-[11.5px] text-ink-soft">{label}</Label>
      {children}
      {hint && <p className="mt-1 text-[11px] text-ink-faint">{hint}</p>}
    </div>
  );
}

/** One upload "slot" shown as a small square dropzone-button with a
 * preview + Replace/Remove — same shape as the org logo uploader on
 * the General tab, reused across every image/font slot on this page. */
function AssetSlot({
  slot, label, previewUrl, accept, isLogo = false, onUploaded,
}: { slot: BrandingUploadSlot; label: string; previewUrl: string | null; accept: string; isLogo?: boolean; onUploaded?: () => void }) {
  const upload = useUploadBrandingAsset();
  const del = useDeleteBrandingAsset();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = upload.isPending || del.isPending;

  return (
    <div>
      <Label className="mb-1 block text-[11.5px] text-ink-soft">{label}</Label>
      <div className="flex items-center gap-3">
        <div className={cn("flex h-14 w-20 flex-shrink-0 items-center justify-center overflow-hidden rounded-[8px] border-2 border-dashed border-line bg-bg-soft", isLogo && "bg-ink")}>
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previewUrl} alt="" className="h-full w-full object-contain" />
          ) : (
            <ImagePlus size={16} className="text-ink-faint" />
          )}
        </div>
        <input
          ref={inputRef} type="file" accept={accept} className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            setError(null);
            upload.mutate({ slot, file: f }, {
              onSuccess: () => onUploaded?.(),
              onError: (err) => setError(err instanceof ApiError ? err.message : "Couldn't upload."),
            });
          }}
        />
        <div className="flex flex-col gap-1">
          <button type="button" disabled={busy} onClick={() => inputRef.current?.click()} className="text-left text-[12.5px] font-medium text-primary">
            {upload.isPending ? "Uploading…" : previewUrl ? "Replace" : "Upload"}
          </button>
          {previewUrl && (
            <button type="button" disabled={busy} onClick={() => del.mutate(slot)} className="text-left text-[12.5px] font-medium text-danger">
              {del.isPending ? "Removing…" : "Remove"}
            </button>
          )}
        </div>
      </div>
      {error && <p className="mt-1 text-[11px] text-danger">{error}</p>}
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <Label className="mb-1 block text-[11.5px] text-ink-soft">{label}</Label>
      <div className="flex items-center gap-2">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-9 w-9 flex-shrink-0 cursor-pointer rounded-md border border-line bg-transparent p-0.5" />
        <Input value={value} onChange={(e) => onChange(e.target.value)} className="font-mono uppercase" maxLength={7} />
      </div>
    </div>
  );
}

function RadioRow<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-md border px-3 py-1.5 text-[12px] font-medium transition-colors",
            value === o.value ? "border-primary bg-primary/10 text-primary" : "border-line text-ink-soft hover:bg-line-soft",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

type TabProps = { branding: OrgBranding; draft: Draft; set: <K extends keyof Draft>(key: K, value: Draft[K]) => void };

function LogoColourTab({ branding, draft, set }: TabProps) {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <ColorField label="Brand colour" value={draft.portal_brand_color ?? "#4F46E5"} onChange={(v) => set("portal_brand_color", v)} />
        <ColorField label="Button colour" value={draft.portal_button_color ?? "#4F46E5"} onChange={(v) => set("portal_button_color", v)} />
      </div>

      <div>
        <Label className="mb-1.5 block text-[11.5px] text-ink-soft">Logo on the dark menu</Label>
        <RadioRow
          value={draft.portal_logo_dark_mode ?? "as_is"}
          onChange={(v) => set("portal_logo_dark_mode", v)}
          options={[
            { value: "as_is", label: "As it is" },
            { value: "white", label: "In white" },
            { value: "white_box", label: "On a white box" },
            { value: "custom", label: "Another file" },
          ]}
        />
        {draft.portal_logo_dark_mode === "custom" && (
          <div className="mt-3">
            <AssetSlot slot="logo_dark" label="Logo for the dark menu" previewUrl={branding.portal_logo_dark_url} accept="image/png,image/jpeg,image/webp,image/svg+xml" isLogo />
          </div>
        )}
      </div>

      <div>
        <Label className="mb-1.5 block text-[11.5px] text-ink-soft">Browser-tab icon (favicon)</Label>
        <RadioRow
          value={draft.portal_favicon_source ?? "logo"}
          onChange={(v) => set("portal_favicon_source", v)}
          options={[
            { value: "logo", label: "Use the logo" },
            { value: "sign_in_pattern", label: "Use the sign-in pattern" },
            { value: "custom", label: "Own file" },
          ]}
        />
        {draft.portal_favicon_source === "custom" && (
          <div className="mt-3">
            <AssetSlot slot="favicon" label="Favicon" previewUrl={branding.portal_favicon_url} accept="image/png,image/x-icon,image/svg+xml" />
          </div>
        )}
      </div>
    </div>
  );
}

function FontSizeTab({ branding, draft, set }: TabProps) {
  const hasCustomFont = !!branding.portal_custom_font_url;

  return (
    <div className="flex flex-col gap-5">
      {/* Loads the real web-font files so every tile below (and the
       * live preview text) renders in its actual typeface, not just a
       * label — and, when this org has uploaded its own font, registers
       * it as "OrgCustomFont" via @font-face so the "Your own font"
       * tile previews in THAT font too, immediately after upload. */}
      <link rel="stylesheet" href={GOOGLE_FONTS_HREF} />
      {hasCustomFont && (
        <style>{`@font-face { font-family: "OrgCustomFont"; src: url("${branding.portal_custom_font_url}"); font-display: swap; }`}</style>
      )}

      <div>
        <Label className="mb-2 block text-[11.5px] text-ink-soft">Font</Label>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {PORTAL_FONT_CHOICES.map((f) => {
            const disabled = f.value === "custom" && !hasCustomFont;
            return (
              <button
                key={f.value}
                type="button"
                disabled={disabled}
                onClick={() => set("portal_font_choice", f.value)}
                className={cn(
                  "rounded-lg border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                  draft.portal_font_choice === f.value ? "border-primary bg-primary/5" : "border-line hover:bg-line-soft",
                )}
              >
                <div className="text-[13px] font-medium text-ink">{f.label}</div>
                <div className="mt-0.5 text-[16px] text-ink-soft" style={{ fontFamily: FONT_CSS_FAMILY[f.value] }}>
                  The quick brown fox
                </div>
                {f.value === "custom" && !hasCustomFont && (
                  <div className="mt-0.5 text-[10.5px] text-ink-faint">Upload a font file below to use this</div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Always visible, regardless of which tile is selected — uploading
       * here both sets the font file AND switches the picker to "Your
       * own font" automatically, so there's no separate hidden step. */}
      <div className="rounded-lg border border-line-soft bg-bg-soft p-3">
        <AssetSlot
          slot="custom_font"
          label="Upload a new font family (.ttf, .otf, .woff, .woff2)"
          previewUrl={null}
          accept=".ttf,.otf,.woff,.woff2"
          onUploaded={() => set("portal_font_choice", "custom")}
        />
        {hasCustomFont && (
          <p className="mt-2 text-[11.5px] text-ink-soft" style={{ fontFamily: FONT_CSS_FAMILY.custom }}>
            Uploaded — preview: The quick brown fox jumps over the lazy dog
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Admin and report pages (px)">
          <select
            value={draft.portal_text_size_admin ?? 14}
            onChange={(e) => set("portal_text_size_admin", Number(e.target.value))}
            className="h-9 w-full rounded-md border border-line bg-surface px-2.5 text-[13px]"
            style={{ fontFamily: FONT_CSS_FAMILY[draft.portal_font_choice ?? "inter"] }}
          >
            {[12, 13, 14, 15, 16, 18, 20].map((px) => <option key={px} value={px}>{px}px</option>)}
          </select>
        </Field>
        <Field label="Pages of learners (px)">
          <select
            value={draft.portal_text_size_learner ?? 15}
            onChange={(e) => set("portal_text_size_learner", Number(e.target.value))}
            className="h-9 w-full rounded-md border border-line bg-surface px-2.5 text-[13px]"
            style={{ fontFamily: FONT_CSS_FAMILY[draft.portal_font_choice ?? "inter"] }}
          >
            {[12, 13, 14, 15, 16, 18, 20].map((px) => <option key={px} value={px}>{px}px</option>)}
          </select>
        </Field>
      </div>

      <div
        className="rounded-lg border border-line-soft bg-bg-soft p-4"
        style={{ fontFamily: FONT_CSS_FAMILY[draft.portal_font_choice ?? "inter"] }}
      >
        <p className="mb-1 text-[11px] uppercase tracking-wide text-ink-faint">Live preview</p>
        <p style={{ fontSize: draft.portal_text_size_learner ?? 15 }} className="text-ink">
          This is how body text looks to your learners in {PORTAL_FONT_CHOICES.find((f) => f.value === (draft.portal_font_choice ?? "inter"))?.label}.
        </p>
      </div>
    </div>
  );
}
