"use client";
import { useEffect, useRef, useState } from "react";
import { ExternalLink, ImagePlus, Type, LayoutPanelLeft, LogIn, UserPlus, Image as ImageIcon, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  useBranding, useUpdateBranding, useUploadBrandingAsset, useDeleteBrandingAsset,
} from "@/lib/hooks/use-branding";
import {
  PORTAL_FONT_CHOICES, PORTAL_PATTERN_CHOICES,
  type OrgBranding, type OrgBrandingUpdate, type BrandingUploadSlot,
} from "@/lib/branding";
import { useUIString } from "@/lib/hooks/use-ui-strings";
import { ApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";

type SubTab = "logo_colour" | "font_size" | "menu_footer" | "sign_in" | "registration" | "logo_banner_layout" | "pattern";

const SUB_TABS: { value: SubTab; labelKey: string; icon: typeof ImagePlus }[] = [
  { value: "logo_colour", labelKey: "settings.branding_tab_logo_colour", icon: ImagePlus },
  { value: "font_size", labelKey: "settings.branding_tab_font_size", icon: Type },
  { value: "menu_footer", labelKey: "settings.branding_tab_menu_footer", icon: LayoutPanelLeft },
  { value: "sign_in", labelKey: "settings.branding_tab_sign_in", icon: LogIn },
  { value: "registration", labelKey: "settings.branding_tab_registration", icon: UserPlus },
  { value: "logo_banner_layout", labelKey: "settings.branding_tab_logo_banner_layout", icon: ImageIcon },
  { value: "pattern", labelKey: "settings.branding_tab_pattern", icon: Sparkles },
];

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
        {tab === "menu_footer" && <MenuFooterTab draft={draft} set={set} />}
        {tab === "sign_in" && <SignInTab branding={branding} draft={draft} set={set} />}
        {tab === "registration" && <RegistrationTab branding={branding} draft={draft} set={set} />}
        {tab === "logo_banner_layout" && <LogoBannerLayoutTab draft={draft} set={set} />}
        {tab === "pattern" && <PatternTab draft={draft} set={set} />}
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
  slot, label, previewUrl, accept, isLogo = false,
}: { slot: BrandingUploadSlot; label: string; previewUrl: string | null; accept: string; isLogo?: boolean }) {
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
            upload.mutate({ slot, file: f }, { onError: (err) => setError(err instanceof ApiError ? err.message : "Couldn't upload.") });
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

function ToggleRow({ label, desc, checked, onChange }: { label: string; desc?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <div className="text-[13px] font-medium text-ink">{label}</div>
        {desc && <p className="text-[12px] text-ink-soft">{desc}</p>}
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={cn("relative h-6 w-11 flex-shrink-0 rounded-full transition-colors", checked ? "bg-primary" : "bg-line")}
      >
        <span className={cn("absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform", checked ? "translate-x-5" : "translate-x-0.5")} />
      </button>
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
  return (
    <div className="flex flex-col gap-5">
      <div>
        <Label className="mb-2 block text-[11.5px] text-ink-soft">Font</Label>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {PORTAL_FONT_CHOICES.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => set("portal_font_choice", f.value)}
              className={cn(
                "rounded-lg border p-3 text-left transition-colors",
                draft.portal_font_choice === f.value ? "border-primary bg-primary/5" : "border-line hover:bg-line-soft",
              )}
            >
              <div className="text-[13px] font-medium text-ink">{f.label}</div>
              <div className="mt-0.5 text-[15px] text-ink-soft">The quick brown fox</div>
            </button>
          ))}
        </div>
        {draft.portal_font_choice === "custom" && (
          <div className="mt-3">
            <AssetSlot slot="custom_font" label="Your own font (.ttf, .otf, .woff, .woff2)" previewUrl={branding.portal_custom_font_url} accept=".ttf,.otf,.woff,.woff2" />
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Admin and report pages (px)">
          <select
            value={draft.portal_text_size_admin ?? 14}
            onChange={(e) => set("portal_text_size_admin", Number(e.target.value))}
            className="h-9 w-full rounded-md border border-line bg-surface px-2.5 text-[13px]"
          >
            {[12, 13, 14, 15, 16, 18, 20].map((px) => <option key={px} value={px}>{px}px</option>)}
          </select>
        </Field>
        <Field label="Pages of learners (px)">
          <select
            value={draft.portal_text_size_learner ?? 15}
            onChange={(e) => set("portal_text_size_learner", Number(e.target.value))}
            className="h-9 w-full rounded-md border border-line bg-surface px-2.5 text-[13px]"
          >
            {[12, 13, 14, 15, 16, 18, 20].map((px) => <option key={px} value={px}>{px}px</option>)}
          </select>
        </Field>
      </div>
    </div>
  );
}

function MenuFooterTab({ draft, set }: { draft: Draft; set: <K extends keyof Draft>(key: K, value: Draft[K]) => void }) {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <Label className="mb-1.5 block text-[11.5px] text-ink-soft">Menu and footer show</Label>
        <RadioRow
          value={draft.portal_menu_footer_display ?? "logo"}
          onChange={(v) => set("portal_menu_footer_display", v)}
          options={[{ value: "logo", label: "The logo" }, { value: "text", label: "The organisation's name" }]}
        />
      </div>

      {draft.portal_menu_footer_display === "logo" && (
        <div>
          <Label className="mb-1 block text-[11.5px] text-ink-soft">Logo size — {draft.portal_menu_logo_size ?? 100}%</Label>
          <input
            type="range" min={0} max={200} step={5}
            value={draft.portal_menu_logo_size ?? 100}
            onChange={(e) => set("portal_menu_logo_size", Number(e.target.value))}
            className="w-full"
          />
        </div>
      )}

      <ToggleRow
        label="Show a copyright line in the footer"
        checked={draft.portal_footer_copyright_enabled ?? true}
        onChange={(v) => set("portal_footer_copyright_enabled", v)}
      />
      {draft.portal_footer_copyright_enabled && (
        <Field label="Copyright text" hint={'Use "{year}" to insert the current year — e.g. "© {year} — all rights reserved."'}>
          <Input value={draft.portal_footer_copyright_text ?? ""} onChange={(e) => set("portal_footer_copyright_text", e.target.value)} maxLength={300} />
        </Field>
      )}
    </div>
  );
}

function SignInTab({ branding, draft, set }: TabProps) {
  return (
    <div className="flex flex-col gap-4">
      <Field label="Heading">
        <Input value={draft.portal_sign_in_heading ?? ""} onChange={(e) => set("portal_sign_in_heading", e.target.value)} maxLength={200} placeholder="Welcome back" />
      </Field>
      <Field label="Subtext">
        <Input value={draft.portal_sign_in_subtext ?? ""} onChange={(e) => set("portal_sign_in_subtext", e.target.value)} maxLength={500} placeholder="Sign in to continue learning" />
      </Field>
      <Field label="Banner headline">
        <Input value={draft.portal_sign_in_banner_headline ?? ""} onChange={(e) => set("portal_sign_in_banner_headline", e.target.value)} maxLength={200} />
      </Field>
      <Field label="Banner message">
        <Textarea value={draft.portal_sign_in_banner_message ?? ""} onChange={(e) => set("portal_sign_in_banner_message", e.target.value)} maxLength={500} rows={3} />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <AssetSlot slot="sign_in_banner" label="Banner image (computer)" previewUrl={branding.portal_sign_in_banner_image_url} accept="image/png,image/jpeg,image/webp" />
        <AssetSlot slot="sign_in_banner_phone" label="Banner image (phone)" previewUrl={branding.portal_sign_in_banner_image_phone_url} accept="image/png,image/jpeg,image/webp" />
      </div>
    </div>
  );
}

function RegistrationTab({ branding, draft, set }: TabProps) {
  const same = draft.portal_registration_same_as_sign_in ?? true;
  return (
    <div className="flex flex-col gap-4">
      <ToggleRow
        label="Same as the sign-in page"
        desc="Reuse the sign-in page's heading, subtext and banner on registration too."
        checked={same}
        onChange={(v) => set("portal_registration_same_as_sign_in", v)}
      />
      {!same && (
        <>
          <Field label="Heading">
            <Input value={draft.portal_registration_heading ?? ""} onChange={(e) => set("portal_registration_heading", e.target.value)} maxLength={200} />
          </Field>
          <Field label="Subtext">
            <Input value={draft.portal_registration_subtext ?? ""} onChange={(e) => set("portal_registration_subtext", e.target.value)} maxLength={500} />
          </Field>
          <Field label="Banner headline">
            <Input value={draft.portal_registration_banner_headline ?? ""} onChange={(e) => set("portal_registration_banner_headline", e.target.value)} maxLength={200} />
          </Field>
          <Field label="Banner message">
            <Textarea value={draft.portal_registration_banner_message ?? ""} onChange={(e) => set("portal_registration_banner_message", e.target.value)} maxLength={500} rows={3} />
          </Field>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <AssetSlot slot="registration_banner" label="Banner image (computer)" previewUrl={branding.portal_registration_banner_image_url} accept="image/png,image/jpeg,image/webp" />
            <AssetSlot slot="registration_banner_phone" label="Banner image (phone)" previewUrl={branding.portal_registration_banner_image_phone_url} accept="image/png,image/jpeg,image/webp" />
          </div>
        </>
      )}
      {same && (
        <p className="rounded-md border border-line-soft bg-bg-soft px-3 py-2.5 text-[12px] text-ink-faint">
          Showing: "{branding.portal_sign_in_heading || "Welcome back"}" — turn this off to set registration-page text of its own.
        </p>
      )}
    </div>
  );
}

function LogoBannerLayoutTab({ draft, set }: { draft: Draft; set: <K extends keyof Draft>(key: K, value: Draft[K]) => void }) {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <Label className="mb-1.5 block text-[11.5px] text-ink-soft">Banner panel position</Label>
        <div className="flex gap-3">
          {(["left", "right"] as const).map((pos) => (
            <button
              key={pos}
              type="button"
              onClick={() => set("portal_banner_panel_position", pos)}
              className={cn(
                "flex h-16 w-28 overflow-hidden rounded-lg border-2 transition-colors",
                draft.portal_banner_panel_position === pos ? "border-primary" : "border-line-soft",
              )}
            >
              {pos === "left" ? (
                <>
                  <span className="h-full w-1/2 bg-ink/80" /><span className="h-full w-1/2 bg-surface" />
                </>
              ) : (
                <>
                  <span className="h-full w-1/2 bg-surface" /><span className="h-full w-1/2 bg-ink/80" />
                </>
              )}
            </button>
          ))}
        </div>
      </div>
      <ToggleRow
        label="Show the banner on the registration page"
        desc="Turn off to show a plain registration form with no side banner."
        checked={draft.portal_show_banner_on_registration ?? true}
        onChange={(v) => set("portal_show_banner_on_registration", v)}
      />
    </div>
  );
}

function PatternTab({ draft, set }: { draft: Draft; set: <K extends keyof Draft>(key: K, value: Draft[K]) => void }) {
  const style = draft.portal_pattern_style ?? "large_single";
  return (
    <div className="flex flex-col gap-5">
      <div>
        <Label className="mb-2 block text-[11.5px] text-ink-soft">Pattern</Label>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {PORTAL_PATTERN_CHOICES.map((p) => (
            <button
              key={p.value}
              type="button"
              onClick={() => set("portal_pattern_choice", p.value)}
              className={cn(
                "flex flex-col items-center gap-1 rounded-lg border p-2.5 transition-colors",
                draft.portal_pattern_choice === p.value ? "border-primary bg-primary/5" : "border-line hover:bg-line-soft",
              )}
            >
              <Sparkles size={16} className="text-ink-faint" />
              <span className="text-[11px] text-ink-soft">{p.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <Label className="mb-1.5 block text-[11.5px] text-ink-soft">Style</Label>
        <RadioRow
          value={style}
          onChange={(v) => set("portal_pattern_style", v)}
          options={[
            { value: "large_single", label: "One large picture" },
            { value: "small_repeated", label: "Small, repeated" },
            { value: "words", label: "Made of your own words" },
          ]}
        />
      </div>

      <div>
        <Label className="mb-1.5 block text-[11.5px] text-ink-soft">Movement</Label>
        <RadioRow
          value={draft.portal_pattern_movement ?? "still"}
          onChange={(v) => set("portal_pattern_movement", v)}
          options={[
            { value: "still", label: "Still" },
            { value: "twinkle", label: "Twinkle" },
            { value: "moving", label: "Moving" },
          ]}
        />
      </div>

      {style === "words" && (
        <Field label="Your words" hint="Comma-separated — e.g. Learn, Grow, Achieve, Excel">
          <Textarea value={draft.portal_pattern_words ?? ""} onChange={(e) => set("portal_pattern_words", e.target.value)} maxLength={2000} rows={2} />
        </Field>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Text around the wheels">
          <Input value={draft.portal_pattern_text_around_wheels ?? ""} onChange={(e) => set("portal_pattern_text_around_wheels", e.target.value)} maxLength={100} />
        </Field>
        <Field label="In the middle of the wheels">
          <Input value={draft.portal_pattern_text_middle_of_wheels ?? ""} onChange={(e) => set("portal_pattern_text_middle_of_wheels", e.target.value)} maxLength={100} />
        </Field>
      </div>
    </div>
  );
}
