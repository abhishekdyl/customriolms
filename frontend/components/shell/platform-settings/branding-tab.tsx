"use client";
import { useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2, PanelLeft, PanelRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  usePlatformSettings, useUpdatePlatformSettings, useUploadPlatformLogo, useDeletePlatformLogo,
} from "@/lib/hooks/use-orgs";
import { useDraft } from "@/lib/hooks/use-draft";
import { SaveBar } from "@/components/ui/save-bar";

// Every default below is EXACTLY today's hardcoded copy on /login and
// /register, so a Super Admin opening this tab for the first time on an
// unconfigured platform sees the real current text, not a blank form —
// and typing nothing + Save genuinely changes nothing (same null-means-
// unconfigured convention the backend uses, see PlatformSettings model).
const DEFAULTS = {
  brand_name: "Riosmart LMS",
  brand_tagline: "Training built around how your team actually works.",
  brand_features: ["AI-generated content and quizzes", "Real-time team performance insights", "Enterprise-grade access controls"],
  brand_copyright: "© 2026 Solara Industries",
  login_headline: "Log in",
  login_subtext: "Welcome back — enter your work email to continue.",
  login_email_label: "Work email",
  login_email_placeholder: "you@solara.com",
  login_password_label: "Password",
  login_password_placeholder: "Enter your password",
  login_button_text: "Log in",
  login_footer_prompt: "New org?",
  login_footer_link_text: "Create an account",
  register_org_headline: "Create your organization",
  register_org_subtext: "You'll be the first Org Admin — invite your team afterward.",
  register_org_button_text: "Create organization",
  register_user_headline: "Join an organisation",
  register_user_subtext: "Ask your organisation's admin for its code, then fill in your details.",
  register_user_button_text: "Register",
  register_footer_prompt: "Already have an account?",
  register_footer_link_text: "Log in",
};

type Draft = {
  brand_name: string;
  brand_panel_position: "left" | "right";
  brand_tagline: string;
  brand_features: string; // one bullet per line in the textarea, joined/split on save/load
  brand_copyright: string;
  show_brand_panel_on_register: boolean;
  login_headline: string;
  login_subtext: string;
  login_email_label: string;
  login_email_placeholder: string;
  login_password_label: string;
  login_password_placeholder: string;
  login_button_text: string;
  login_footer_prompt: string;
  login_footer_link_text: string;
  register_org_headline: string;
  register_org_subtext: string;
  register_org_button_text: string;
  register_user_headline: string;
  register_user_subtext: string;
  register_user_button_text: string;
  register_footer_prompt: string;
  register_footer_link_text: string;
};

function textareaClass() {
  return "flex min-h-[72px] w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus-visible:border-primary";
}

export function BrandingTab() {
  const { data: settings, isLoading } = usePlatformSettings();
  const updateSettings = useUpdatePlatformSettings();
  const uploadLogo = useUploadPlatformLogo();
  const deleteLogo = useDeletePlatformLogo();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [saved, setSaved] = useState(false);

  const serverValue: Draft | undefined = settings
    ? {
        brand_name: settings.brand_name ?? DEFAULTS.brand_name,
        brand_panel_position: settings.brand_panel_position,
        brand_tagline: settings.brand_tagline ?? DEFAULTS.brand_tagline,
        brand_features: (settings.brand_features ?? DEFAULTS.brand_features).join("\n"),
        brand_copyright: settings.brand_copyright ?? DEFAULTS.brand_copyright,
        show_brand_panel_on_register: settings.show_brand_panel_on_register,
        login_headline: settings.login_headline ?? DEFAULTS.login_headline,
        login_subtext: settings.login_subtext ?? DEFAULTS.login_subtext,
        login_email_label: settings.login_email_label ?? DEFAULTS.login_email_label,
        login_email_placeholder: settings.login_email_placeholder ?? DEFAULTS.login_email_placeholder,
        login_password_label: settings.login_password_label ?? DEFAULTS.login_password_label,
        login_password_placeholder: settings.login_password_placeholder ?? DEFAULTS.login_password_placeholder,
        login_button_text: settings.login_button_text ?? DEFAULTS.login_button_text,
        login_footer_prompt: settings.login_footer_prompt ?? DEFAULTS.login_footer_prompt,
        login_footer_link_text: settings.login_footer_link_text ?? DEFAULTS.login_footer_link_text,
        register_org_headline: settings.register_org_headline ?? DEFAULTS.register_org_headline,
        register_org_subtext: settings.register_org_subtext ?? DEFAULTS.register_org_subtext,
        register_org_button_text: settings.register_org_button_text ?? DEFAULTS.register_org_button_text,
        register_user_headline: settings.register_user_headline ?? DEFAULTS.register_user_headline,
        register_user_subtext: settings.register_user_subtext ?? DEFAULTS.register_user_subtext,
        register_user_button_text: settings.register_user_button_text ?? DEFAULTS.register_user_button_text,
        register_footer_prompt: settings.register_footer_prompt ?? DEFAULTS.register_footer_prompt,
        register_footer_link_text: settings.register_footer_link_text ?? DEFAULTS.register_footer_link_text,
      }
    : undefined;
  const { draft, setDraft, dirty, cancel } = useDraft(serverValue);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => (d ? { ...d, [key]: value } : d));

  const doSave = () => {
    if (!draft) return;
    updateSettings.mutate(
      {
        brand_name: draft.brand_name,
        brand_panel_position: draft.brand_panel_position,
        brand_tagline: draft.brand_tagline,
        brand_features: draft.brand_features.split("\n").map((s) => s.trim()).filter(Boolean),
        brand_copyright: draft.brand_copyright,
        show_brand_panel_on_register: draft.show_brand_panel_on_register,
        login_headline: draft.login_headline,
        login_subtext: draft.login_subtext,
        login_email_label: draft.login_email_label,
        login_email_placeholder: draft.login_email_placeholder,
        login_password_label: draft.login_password_label,
        login_password_placeholder: draft.login_password_placeholder,
        login_button_text: draft.login_button_text,
        login_footer_prompt: draft.login_footer_prompt,
        login_footer_link_text: draft.login_footer_link_text,
        register_org_headline: draft.register_org_headline,
        register_org_subtext: draft.register_org_subtext,
        register_org_button_text: draft.register_org_button_text,
        register_user_headline: draft.register_user_headline,
        register_user_subtext: draft.register_user_subtext,
        register_user_button_text: draft.register_user_button_text,
        register_footer_prompt: draft.register_footer_prompt,
        register_footer_link_text: draft.register_footer_link_text,
      },
      { onSuccess: () => { setSaved(true); setTimeout(() => setSaved(false), 2000); } }
    );
  };

  const onPickLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) uploadLogo.mutate(file);
    e.target.value = "";
  };

  if (isLoading || !draft) {
    return <p className="text-sm text-ink-faint">Loading…</p>;
  }

  return (
    <div className="max-w-2xl">
      <section className="mb-5 rounded-xl border border-line bg-surface p-5">
        <h2 className="mb-3.5 font-head text-sm text-ink">Brand panel</h2>
        <p className="mb-3.5 text-xs text-ink-faint">
          The dark panel shown next to the login form (and, if turned on below, the registration form too).
        </p>

        <div className="mb-3.5 flex items-center gap-4">
          <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-paper">
            {settings?.brand_logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={settings.brand_logo_url} alt="Platform logo" className="h-full w-full object-contain" />
            ) : (
              <span className="font-head text-lg text-ink-faint">{draft.brand_name.charAt(0) || "S"}</span>
            )}
          </div>
          <div className="flex gap-2">
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={onPickLogo} />
            <Button type="button" variant="secondary" onClick={() => fileInputRef.current?.click()} disabled={uploadLogo.isPending}>
              {uploadLogo.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
              Upload logo
            </Button>
            {settings?.brand_logo_url && (
              <Button type="button" variant="secondary" onClick={() => deleteLogo.mutate()} disabled={deleteLogo.isPending}>
                <Trash2 className="h-4 w-4" /> Remove
              </Button>
            )}
          </div>
        </div>

        <div className="mb-3.5">
          <Label className="mb-1.5 block">Brand name</Label>
          <Input value={draft.brand_name} onChange={(e) => set("brand_name", e.target.value)} />
        </div>
        <div className="mb-3.5">
          <Label className="mb-1.5 block">Tagline</Label>
          <Input value={draft.brand_tagline} onChange={(e) => set("brand_tagline", e.target.value)} />
        </div>
        <div className="mb-3.5">
          <Label className="mb-1.5 block">Feature bullets <span className="text-ink-faint font-normal">(one per line)</span></Label>
          <textarea className={textareaClass()} rows={3} value={draft.brand_features} onChange={(e) => set("brand_features", e.target.value)} />
        </div>
        <div className="mb-3.5">
          <Label className="mb-1.5 block">Copyright line</Label>
          <Input value={draft.brand_copyright} onChange={(e) => set("brand_copyright", e.target.value)} />
        </div>

        <div className="mb-3.5">
          <Label className="mb-1.5 block">Panel position</Label>
          <div className="flex rounded-lg border border-line bg-paper p-1">
            <button
              type="button"
              onClick={() => set("brand_panel_position", "left")}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${draft.brand_panel_position === "left" ? "bg-primary text-white" : "text-ink-faint"}`}
            >
              <PanelLeft className="h-3.5 w-3.5" /> Left
            </button>
            <button
              type="button"
              onClick={() => set("brand_panel_position", "right")}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${draft.brand_panel_position === "right" ? "bg-primary text-white" : "text-ink-faint"}`}
            >
              <PanelRight className="h-3.5 w-3.5" /> Right
            </button>
          </div>
          <p className="mt-1.5 text-xs text-ink-faint">Which side the brand panel sits on, on both the login and registration pages.</p>
        </div>

        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-medium text-ink">Show the brand panel on the registration page too</div>
            <div className="mt-0.5 text-xs text-ink-faint">Off by default — today&apos;s registration page is a single centered form with no side panel.</div>
          </div>
          <Switch checked={draft.show_brand_panel_on_register} onCheckedChange={(v) => set("show_brand_panel_on_register", v)} />
        </div>
      </section>

      <section className="mb-5 rounded-xl border border-line bg-surface p-5">
        <h2 className="mb-3.5 font-head text-sm text-ink">Login page text</h2>
        <div className="mb-3.5">
          <Label className="mb-1.5 block">Headline</Label>
          <Input value={draft.login_headline} onChange={(e) => set("login_headline", e.target.value)} />
        </div>
        <div className="mb-3.5">
          <Label className="mb-1.5 block">Subtext</Label>
          <Input value={draft.login_subtext} onChange={(e) => set("login_subtext", e.target.value)} />
        </div>
        <div className="mb-3.5 grid grid-cols-2 gap-3">
          <div>
            <Label className="mb-1.5 block">Email field label</Label>
            <Input value={draft.login_email_label} onChange={(e) => set("login_email_label", e.target.value)} />
          </div>
          <div>
            <Label className="mb-1.5 block">Email placeholder</Label>
            <Input value={draft.login_email_placeholder} onChange={(e) => set("login_email_placeholder", e.target.value)} />
          </div>
          <div>
            <Label className="mb-1.5 block">Password field label</Label>
            <Input value={draft.login_password_label} onChange={(e) => set("login_password_label", e.target.value)} />
          </div>
          <div>
            <Label className="mb-1.5 block">Password placeholder</Label>
            <Input value={draft.login_password_placeholder} onChange={(e) => set("login_password_placeholder", e.target.value)} />
          </div>
        </div>
        <div className="mb-3.5">
          <Label className="mb-1.5 block">Button text</Label>
          <Input value={draft.login_button_text} onChange={(e) => set("login_button_text", e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label className="mb-1.5 block">Footer prompt</Label>
            <Input value={draft.login_footer_prompt} onChange={(e) => set("login_footer_prompt", e.target.value)} />
          </div>
          <div>
            <Label className="mb-1.5 block">Footer link text</Label>
            <Input value={draft.login_footer_link_text} onChange={(e) => set("login_footer_link_text", e.target.value)} />
          </div>
        </div>
      </section>

      <section className="mb-5 rounded-xl border border-line bg-surface p-5">
        <h2 className="mb-3.5 font-head text-sm text-ink">Registration page text</h2>
        <p className="mb-3.5 text-xs text-ink-faint">Covers both tabs on /register — registering a new organisation, and joining one as a learner/user.</p>

        <div className="mb-4 rounded-lg border border-line-soft p-3.5">
          <div className="mb-2.5 text-xs font-semibold text-ink-faint">Register organisation</div>
          <div className="mb-3">
            <Label className="mb-1.5 block">Headline</Label>
            <Input value={draft.register_org_headline} onChange={(e) => set("register_org_headline", e.target.value)} />
          </div>
          <div className="mb-3">
            <Label className="mb-1.5 block">Subtext</Label>
            <Input value={draft.register_org_subtext} onChange={(e) => set("register_org_subtext", e.target.value)} />
          </div>
          <div>
            <Label className="mb-1.5 block">Button text</Label>
            <Input value={draft.register_org_button_text} onChange={(e) => set("register_org_button_text", e.target.value)} />
          </div>
        </div>

        <div className="mb-4 rounded-lg border border-line-soft p-3.5">
          <div className="mb-2.5 text-xs font-semibold text-ink-faint">Register as a user</div>
          <div className="mb-3">
            <Label className="mb-1.5 block">Headline</Label>
            <Input value={draft.register_user_headline} onChange={(e) => set("register_user_headline", e.target.value)} />
          </div>
          <div className="mb-3">
            <Label className="mb-1.5 block">Subtext</Label>
            <Input value={draft.register_user_subtext} onChange={(e) => set("register_user_subtext", e.target.value)} />
          </div>
          <div>
            <Label className="mb-1.5 block">Button text</Label>
            <Input value={draft.register_user_button_text} onChange={(e) => set("register_user_button_text", e.target.value)} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label className="mb-1.5 block">Footer prompt</Label>
            <Input value={draft.register_footer_prompt} onChange={(e) => set("register_footer_prompt", e.target.value)} />
          </div>
          <div>
            <Label className="mb-1.5 block">Footer link text</Label>
            <Input value={draft.register_footer_link_text} onChange={(e) => set("register_footer_link_text", e.target.value)} />
          </div>
        </div>
      </section>

      <SaveBar
        dirty={dirty}
        saving={updateSettings.isPending}
        savedFlash={saved}
        onCancel={cancel}
        onSave={doSave}
        className="mt-4 rounded-xl border-t-0"
      />
    </div>
  );
}
