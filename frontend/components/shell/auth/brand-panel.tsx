"use client";
import { Check } from "lucide-react";
import { usePlatformStatus } from "@/lib/hooks/use-orgs";

// Exactly today's hardcoded copy — the fallback whenever a Super Admin
// hasn't customized a field on Platform Settings' Branding tab (null on
// the wire, see PlatformSettings model's docstring on this convention).
const DEFAULT_NAME = "Riosmart LMS";
const DEFAULT_TAGLINE = "Training built around how your team actually works.";
const DEFAULT_FEATURES = ["AI-generated content and quizzes", "Real-time team performance insights", "Enterprise-grade access controls"];
const DEFAULT_COPYRIGHT = "© 2026 Solara Industries";

/** The dark brand panel next to the login form — and, since this
 * session's Branding tab added a toggle for it, optionally next to the
 * registration form too. Both pages read the same public, unauthenticated
 * /platform-status branding data (see usePlatformStatus) so this renders
 * identically, and correctly, before anyone has signed in. */
export function BrandPanel() {
  const { data: status } = usePlatformStatus();
  const b = status?.branding;
  const name = b?.brand_name ?? DEFAULT_NAME;
  const tagline = b?.brand_tagline ?? DEFAULT_TAGLINE;
  const features = b?.brand_features ?? DEFAULT_FEATURES;
  const copyright = b?.brand_copyright ?? DEFAULT_COPYRIGHT;

  return (
    <div className="hidden md:flex w-[440px] flex-col justify-between p-10 text-white bg-gradient-to-br from-rail to-[#241B5C]">
      <div className="flex items-center gap-2.5">
        {b?.brand_logo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={b.brand_logo_url} alt={name} className="h-[30px] w-[30px] rounded-lg object-contain" />
        ) : (
          <div className="flex h-[30px] w-[30px] items-center justify-center rounded-lg bg-primary font-head font-bold">
            {name.charAt(0) || "S"}
          </div>
        )}
        <span className="font-head text-lg">{name}</span>
      </div>
      <div>
        <h1 className="font-head text-2xl leading-snug mb-6">{tagline}</h1>
        {features.map((f) => (
          <div key={f} className="flex items-center gap-2.5 mb-3">
            <div className="flex h-5 w-5 items-center justify-center rounded-full bg-white/10 flex-shrink-0">
              <Check className="h-2.5 w-2.5" />
            </div>
            <span className="text-sm text-white/75">{f}</span>
          </div>
        ))}
      </div>
      <span className="text-xs text-white/40">{copyright}</span>
    </div>
  );
}

/** Which side the panel sits on — "left" (today's default) or "right",
 * per the Super Admin's Branding tab setting. Returns a flex order class
 * pair so callers can apply it to the panel and the form side. */
export function usePanelPosition(): "left" | "right" {
  const { data: status } = usePlatformStatus();
  return status?.branding?.brand_panel_position ?? "left";
}

/** Whether the registration page should show the brand panel at all —
 * off by default, since /register has never had one. */
export function useShowPanelOnRegister(): boolean {
  const { data: status } = usePlatformStatus();
  return status?.branding?.show_brand_panel_on_register ?? false;
}
