"use client";
import { useEffect, useState } from "react";
import { AlertCircle, CreditCard, Video, KeyRound, Languages, Search, ChevronDown, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useUpdateMyOrg, useRequestOrgDeletion, useCancelOrgDeletionRequest,
} from "@/lib/hooks/use-orgs";
import { useOrgUIStrings, useResolvedUIStrings, useUpdateOrgUIStrings, useUIString } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";
import { useCurrentUser, useUpdatePreferredLanguage } from "@/lib/hooks/use-auth";
import type { Org } from "@/lib/types";
import { API_URL, ApiError } from "@/lib/api-client";
import { ALL_COUNTRIES } from "@/lib/countries";
import { SUPPORTED_LANGUAGES } from "@/lib/languages";
import { cn } from "@/lib/utils";

// Shared constants/types every Org Settings sub-page can import, moved
// here alongside the cards so neither the General page nor any other
// sub-page has to re-declare them.
export const industryOptions = ["Manufacturing", "Automotive", "Logistics", "Retail", "Healthcare", "Technology", "Other"];
export const timezoneOptions = ["Asia/Kolkata", "America/New_York", "America/Sao_Paulo", "Europe/London", "UTC"];
export const planLabel: Record<string, string> = { starter: "Starter", growth: "Growth", enterprise: "Enterprise" };

function useStr() {
  const { data: resolvedStrings } = useResolvedUIStrings();
  return (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
}

export function BillingDetailsCard({ org }: { org: Org }) {
  const str = useStr();
  const heading = useUIString("settings.billing_details");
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
        onError: (err) => setLocalError(err instanceof ApiError ? err.message : str("settings.save_error_generic")),
      }
    );
  };

  return (
    <section className="mb-6 rounded-[14px] border border-line bg-surface p-5">
      <h2 className="mb-1 font-head text-[14.5px] text-ink">{heading}</h2>
      <p className="mb-4 text-[12px] text-ink-faint">{str("settings.billing_desc")}</p>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <div>
          <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("settings.billing_location_label")}</Label>
          <Input value={billingAddress} onChange={(e) => setBillingAddress(e.target.value)} placeholder={str("settings.billing_location_placeholder")} />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("settings.billing_city_label")}</Label>
            <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Bengaluru" />
          </div>
          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("settings.billing_pincode_label")}</Label>
            <Input value={pincode} onChange={(e) => setPincode(e.target.value)} placeholder="e.g. 560001" />
          </div>
          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("settings.billing_country_label")}</Label>
            <select
              className="h-9 w-full rounded-md border border-line-soft bg-surface px-2.5 text-[13px]"
              value={country}
              onChange={(e) => { setCountry(e.target.value); if (e.target.value !== "India") setBillingState(""); }}
            >
              <option value="">{str("profile_common.select_country")}</option>
              {ALL_COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("settings.billing_gstin_label")}</Label>
            <Input value={gstin} onChange={(e) => setGstin(e.target.value)} placeholder="29ABCDE1234F1Z5" />
          </div>
          {country === "India" && (
            <div>
              <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("settings.billing_state_label")}</Label>
              <Input value={billingState} onChange={(e) => setBillingState(e.target.value)} placeholder="e.g. Karnataka" />
            </div>
          )}
        </div>
        <p className="text-[11px] text-ink-faint">{str("settings.billing_tax_note")}</p>
        {localError && <p className="text-[12px] text-danger">{localError}</p>}
        <div className="flex items-center gap-2">
          <Button type="submit" disabled={!dirty || updateOrg.isPending}>{updateOrg.isPending ? str("common.saving") : str("settings.save_button")}</Button>
          {saved && <span className="text-xs text-success">{str("common.saved")}</span>}
        </div>
      </form>
    </section>
  );
}

export function RazorpayGatewayCard({ org }: { org: Org }) {
  const str = useStr();
  const heading = useUIString("settings.razorpay_gateway");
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
      onError: (err) => setLocalError(err instanceof ApiError ? err.message : str("settings.save_error_generic")),
    });
  };

  return (
    <section className="mb-6 rounded-[14px] border border-line bg-surface p-5">
      <div className="mb-1 flex items-center gap-2">
        <CreditCard size={15} className="text-ink-faint" />
        <h2 className="font-head text-[14.5px] text-ink">{heading}</h2>
      </div>
      <p className="mb-4 text-[12px] text-ink-faint">{str("settings.razorpay_desc")}</p>

      <form onSubmit={submit} className="flex flex-col gap-3">
        <div>
          <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("settings.razorpay_key_id_label")}</Label>
          <Input value={keyId} onChange={(e) => setKeyId(e.target.value)} placeholder="rzp_live_xxxxxxxxxxxx" />
        </div>
        <div>
          <Label className="mb-1 block text-[11.5px] text-ink-soft">
            {str("settings.razorpay_key_secret_label")} {org.razorpay_key_secret_set && <span className="text-ink-faint">{str("settings.razorpay_already_set_suffix")}</span>}
          </Label>
          <Input type="password" value={keySecret} onChange={(e) => setKeySecret(e.target.value)} placeholder={org.razorpay_key_secret_set ? "••••••••••••" : ""} />
        </div>
        <div>
          <Label className="mb-1 block text-[11.5px] text-ink-soft">
            {str("settings.razorpay_webhook_secret_label")} {org.razorpay_webhook_secret_set && <span className="text-ink-faint">{str("settings.razorpay_already_set_suffix")}</span>}
          </Label>
          <Input type="password" value={webhookSecret} onChange={(e) => setWebhookSecret(e.target.value)} placeholder={org.razorpay_webhook_secret_set ? "••••••••••••" : ""} />
        </div>
        <div className="rounded-md border border-line-soft bg-bg-soft px-3 py-2.5">
          <div className="mb-0.5 text-[11px] text-ink-faint">{str("settings.razorpay_webhook_url_note")}</div>
          <code className="break-all text-[11.5px] text-ink">{webhookUrl}</code>
        </div>
        {localError && <p className="text-[12px] text-danger">{localError}</p>}
        <div className="flex items-center gap-2">
          <Button type="submit" disabled={!dirty || updateOrg.isPending}>{updateOrg.isPending ? str("common.saving") : str("settings.save_button")}</Button>
          {saved && <span className="text-xs text-success">{str("common.saved")}</span>}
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
export function LiveClassesCredentialsCard({ org }: { org: Org }) {
  const str = useStr();
  const heading = useUIString("settings.live_classes_heading");
  const bbbHeading = useUIString("settings.bigbluebutton_heading");
  const zoomHeading = useUIString("settings.zoom_heading");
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
      onError: (err) => setLocalError(err instanceof ApiError ? err.message : str("settings.save_error_generic")),
    });
  };

  return (
    <section className="mb-6 rounded-[14px] border border-line bg-surface p-5">
      <div className="mb-1 flex items-center gap-2">
        <Video size={15} className="text-ink-faint" />
        <h2 className="font-head text-[14.5px] text-ink">{heading}</h2>
      </div>
      <p className="mb-4 text-[12px] text-ink-faint">{str("settings.live_classes_desc")}</p>

      <form onSubmit={submit} className="flex flex-col gap-4">
        <div>
          <h3 className="mb-2 text-[12.5px] font-medium text-ink">{bbbHeading}</h3>
          <div className="flex flex-col gap-3">
            <div>
              <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("settings.live_classes_server_url_label")}</Label>
              <Input value={bbbServerUrl} onChange={(e) => setBbbServerUrl(e.target.value)} placeholder="https://bbb.example.com/bigbluebutton/" />
            </div>
            <div>
              <Label className="mb-1 block text-[11.5px] text-ink-soft">
                {str("settings.live_classes_shared_secret_label")} {org.bbb_shared_secret_set && <span className="text-ink-faint">{str("settings.razorpay_already_set_suffix")}</span>}
              </Label>
              <Input type="password" value={bbbSharedSecret} onChange={(e) => setBbbSharedSecret(e.target.value)} placeholder={org.bbb_shared_secret_set ? "••••••••••••" : ""} />
            </div>
          </div>
        </div>

        <div>
          <h3 className="mb-2 text-[12.5px] font-medium text-ink">{zoomHeading}</h3>
          <div className="flex flex-col gap-3">
            <div>
              <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("settings.live_classes_account_id_label")}</Label>
              <Input value={zoomAccountId} onChange={(e) => setZoomAccountId(e.target.value)} placeholder="Zoom account ID" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("settings.live_classes_client_id_label")}</Label>
                <Input value={zoomClientId} onChange={(e) => setZoomClientId(e.target.value)} placeholder="Client ID" />
              </div>
              <div>
                <Label className="mb-1 block text-[11.5px] text-ink-soft">
                  {str("settings.live_classes_client_secret_label")} {org.zoom_client_secret_set && <span className="text-ink-faint">{str("settings.razorpay_already_set_suffix")}</span>}
                </Label>
                <Input type="password" value={zoomClientSecret} onChange={(e) => setZoomClientSecret(e.target.value)} placeholder={org.zoom_client_secret_set ? "••••••••••••" : ""} />
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-ink-faint">
          <KeyRound className="h-3 w-3" />
          {str("settings.live_classes_provider_note")}
        </div>

        {localError && <p className="text-[12px] text-danger">{localError}</p>}
        <div className="flex items-center gap-2">
          <Button type="submit" disabled={!dirty || updateOrg.isPending}>{updateOrg.isPending ? str("common.saving") : str("settings.save_button")}</Button>
          {saved && <span className="text-xs text-success">{str("common.saved")}</span>}
        </div>
      </form>
    </section>
  );
}

/** Moodle-"Language customisation"-style editor — per-language overrides
 * of the pilot's renameable main-nav labels / page headings / buttons
 * (see backend/app/core/ui_strings.py's docstring for the registry and
 * why the scope is this narrow, and lib/mlang.ts for the SEPARATE
 * content-translation system this is not). Switching the language picker
 * loads a fresh set of fields for that language — each org keeps its own
 * independent set of overrides per language, exactly the Moodle model
 * the conversation that designed this confirmed.
 *
 * Moodle's own "Language customisation" screen (Site admin → Language)
 * is built for an app with thousands of strings: a language picker, a
 * search box that filters by component, and the strings themselves
 * grouped into collapsible per-component sections rather than one long
 * scroll — because rendering and scanning every string at once doesn't
 * hold up once there are more than a handful. This mirrors that same
 * shape (search + collapsible per-section groups + a customised-count
 * badge) even though this org's registry is still small today — the
 * layout is the part that has to scale as more keys get added, the
 * registry itself can grow independently (app/core/ui_strings.py /
 * lib/ui-strings.ts) without this component changing. */
export function LanguageCustomisationCard() {
  const str = useStr();
  const heading = useUIString("settings.language_customisation");
  // "Preview in my account" below — this editor's own Language dropdown
  // only picks which language's override TABLE you're editing (saving
  // here never changes what any particular viewer sees). What a viewer
  // actually sees is their own Preferred language (profile page). An
  // org admin testing this by switching the dropdown above and reloading
  // keeps seeing English because their OWN account's Preferred language
  // is still English — not a bug, just easy to mix up with "site
  // language" — so this button lets them flip their own account's
  // Preferred language to match, to see the save take effect immediately
  // without leaving this page.
  const { data: me } = useCurrentUser();
  // The dropdown's own starting point — defaults to whatever language
  // THIS viewer is already seeing the app in (their own Preferred
  // language), not a hardcoded "English", so an admin whose own account
  // is set to Hindi opens this editor and immediately sees "Hindi"
  // selected with Hindi content below, instead of it resetting to
  // English on every reload/navigation until they manually re-pick
  // Hindi from the dropdown. Only seeds ONCE, the first time `me` loads
  // — after that the admin is free to switch languages here to edit a
  // different one without this snapping back.
  const [lang, setLang] = useState("en");
  const [langSeeded, setLangSeeded] = useState(false);
  useEffect(() => {
    if (!langSeeded && me) {
      setLang(me.preferred_language || "en");
      setLangSeeded(true);
    }
  }, [me, langSeeded]);
  const { data, isLoading } = useOrgUIStrings(lang);
  const update = useUpdateOrgUIStrings();
  const updateMyLanguage = useUpdatePreferredLanguage();
  const [values, setValues] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [search, setSearch] = useState("");
  const [onlyCustomised, setOnlyCustomised] = useState(false);
  // Which sections the admin has explicitly collapsed/expanded — absent
  // = default (expanded while there's a search match or few items, same
  // as Moodle opening only the components with hits).
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  // Resyncs local editable state whenever the language switches (or the
  // fetch for it lands) — each language's fields are independent, so
  // switching must never carry over the previous language's edits.
  useEffect(() => {
    if (data) setValues(Object.fromEntries(data.items.map((i) => [i.key, i.value])));
  }, [data]);

  const allItems = data?.items ?? [];
  const isCustomised = (key: string, fallbackDefault: string) => {
    const v = (values[key] ?? "").trim();
    return v !== "" && v !== fallbackDefault;
  };
  const customisedCount = allItems.filter((i) => isCustomised(i.key, i.default)).length;

  const q = search.trim().toLowerCase();
  const visibleItems = allItems.filter((i) => {
    if (onlyCustomised && !isCustomised(i.key, i.default)) return false;
    if (!q) return true;
    return i.default.toLowerCase().includes(q) || i.key.toLowerCase().includes(q) || i.section.toLowerCase().includes(q);
  });
  const sections = Array.from(new Set(visibleItems.map((i) => i.section)));
  // A section with an active search match auto-expands even if the
  // admin had collapsed it earlier — same reasoning as Moodle only
  // opening the components a search actually hits.
  const isOpen = (section: string) => (q ? true : collapsed[section] !== true);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    update.mutate({ lang, overrides: values }, {
      onSuccess: () => { setSaved(true); setTimeout(() => setSaved(false), 2000); },
    });
  };

  return (
    <section className="mb-6 rounded-[14px] border border-line bg-surface p-5">
      <div className="mb-1 flex items-center gap-2">
        <Languages size={15} className="text-ink-faint" />
        <h2 className="font-head text-[14.5px] text-ink">{heading}</h2>
      </div>
      <p className="mb-1 text-[12px] text-ink-faint">{str("settings.lang_custom_desc_1")}</p>
      <p className="mb-4 text-[12px] text-ink-faint">{str("settings.lang_custom_desc_2")}</p>

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div>
          <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("settings.lang_custom_language_label")}</Label>
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value)}
            className="h-8 rounded-md border border-line px-2 text-[12.5px]"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>{l.label}</option>
            ))}
          </select>
        </div>
        <div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={(me?.preferred_language || "en") === lang || updateMyLanguage.isPending}
            onClick={() => updateMyLanguage.mutate(lang)}
          >
            {updateMyLanguage.isPending
              ? str("settings.lang_custom_switching")
              : (me?.preferred_language || "en") === lang
                ? str("settings.lang_custom_current_language")
                : str("settings.lang_custom_preview_button", { lang: SUPPORTED_LANGUAGES.find((l) => l.code === lang)?.label ?? lang })}
          </Button>
        </div>
        <div className="min-w-[200px] flex-1">
          <Label className="mb-1 block text-[11.5px] text-ink-soft">{str("settings.lang_custom_search_label")}</Label>
          <div className="relative">
            <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={str("settings.lang_custom_search_placeholder")}
              className="h-8 w-full rounded-md border border-line bg-surface pl-7 pr-2.5 text-[12.5px]"
            />
          </div>
        </div>
        <label className="mb-1.5 flex h-8 items-center gap-1.5 text-[12px] text-ink-soft">
          <input type="checkbox" checked={onlyCustomised} onChange={(e) => setOnlyCustomised(e.target.checked)} />
          {str("settings.lang_custom_only_customised")}
        </label>
        <span className="mb-1.5 text-[11.5px] text-ink-faint">
          {str("settings.lang_custom_count_of_total", { count: customisedCount, total: allItems.length })}
        </span>
      </div>

      {isLoading ? (
        <div className="h-24 animate-pulse rounded-lg bg-line-soft" />
      ) : sections.length === 0 ? (
        <p className="py-6 text-center text-[12.5px] text-ink-faint">{str("settings.lang_custom_no_match", { search })}</p>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-3">
          {sections.map((section) => {
            const rows = visibleItems.filter((i) => i.section === section);
            const open = isOpen(section);
            const sectionCustomisedCount = rows.filter((i) => isCustomised(i.key, i.default)).length;
            return (
              <div key={section} className="overflow-hidden rounded-lg border border-line-soft">
                <button
                  type="button"
                  onClick={() => setCollapsed((c) => ({ ...c, [section]: !isOpen(section) }))}
                  className="flex w-full items-center justify-between gap-2 bg-line-soft/40 px-3 py-2 text-left"
                >
                  <span className="text-[12.5px] font-medium text-ink">{section}</span>
                  <span className="flex items-center gap-2">
                    {sectionCustomisedCount > 0 && (
                      <span className="rounded-full bg-amber/15 px-1.5 py-0.5 text-[10.5px] font-medium text-amber">
                        {str("settings.lang_custom_section_customised_badge", { count: sectionCustomisedCount })}
                      </span>
                    )}
                    <span className="text-[11px] text-ink-faint">{rows.length}</span>
                    <ChevronDown size={14} className={cn("text-ink-faint transition-transform", open && "rotate-180")} />
                  </span>
                </button>
                {open && (
                  <div className="divide-y divide-line-soft">
                    {rows.map((item) => {
                      const customised = isCustomised(item.key, item.default);
                      return (
                        <div key={item.key} className="grid grid-cols-1 gap-2 px-3 py-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-start sm:gap-4">
                          <div className="min-w-0">
                            <p className="truncate text-[12.5px] text-ink" title={item.default}>{item.default}</p>
                            <p className="truncate font-mono text-[10.5px] text-ink-faint" title={item.key}>{item.key}</p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Input
                              value={values[item.key] ?? ""}
                              onChange={(e) => setValues((v) => ({ ...v, [item.key]: e.target.value }))}
                              placeholder={item.default}
                              className={customised ? "border-amber/50" : undefined}
                            />
                            {customised && (
                              <button
                                type="button"
                                title={str("settings.lang_custom_reset_tooltip")}
                                onClick={() => setValues((v) => ({ ...v, [item.key]: "" }))}
                                className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md text-ink-faint hover:bg-line-soft hover:text-ink"
                              >
                                <RotateCcw size={13} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {update.isError && (
            <p className="text-[12px] text-danger">
              {update.error instanceof ApiError ? update.error.message : str("settings.save_error_generic")}
            </p>
          )}

          <div className="flex items-center gap-2 border-t border-line-soft pt-4">
            <Button type="submit" disabled={update.isPending}>{update.isPending ? str("common.saving") : str("settings.save_button")}</Button>
            {saved && <span className="text-[12px] text-success">{str("settings.lang_custom_saved")}</span>}
          </div>
        </form>
      )}
    </section>
  );
}

/** Danger zone — one button covers both deactivate and delete; which
 * one actually happens is the Super Admin's call once the request
 * lands on their side (see the Organizations page). */
export function DangerZoneCard({ org }: { org: Org }) {
  const dangerZoneHeading = useUIString("settings.danger_zone");
  const requestDeletion = useRequestOrgDeletion();
  const cancelDeletionRequest = useCancelOrgDeletionRequest();
  const [deletionNote, setDeletionNote] = useState("");
  const [confirmRequestDeletion, setConfirmRequestDeletion] = useState(false);

  return (
    <div className="rounded-[10px] border border-danger/20 bg-danger-soft p-5">
      <div className="mb-1.5 font-head text-sm text-ink">{dangerZoneHeading}</div>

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
                {requestDeletion.isPending ? "Sending…" : "Send Deactivate / Delete organization"}
              </button>
              <button onClick={() => setConfirmRequestDeletion(false)} className="text-xs text-ink-faint">
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] text-ink-soft">
              Sends a request to a Super Admin. Once approved your organisation is suspended right away; whether and
              when it's permanently deleted afterward is then up to Riosmart.
            </span>
            <button
              onClick={() => setConfirmRequestDeletion(true)}
              className="ml-3 flex-shrink-0 rounded-md border border-danger px-3.5 py-2 text-xs font-medium text-danger"
            >
              Deactivate / Delete organization
            </button>
          </div>
        )
      )}

      {org.deletion_requested_at && !org.deletion_approved_at && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12.5px] text-ink-soft">
            Request sent on {new Date(org.deletion_requested_at).toLocaleDateString()} — waiting on a Super Admin to
            approve it.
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
        <p className="text-[12.5px] text-ink-soft">
          Approved — your organisation has been suspended. You'll need to contact your Riosmart representative from
          here on.
        </p>
      )}

      {(requestDeletion.isError || cancelDeletionRequest.isError) && (
        <p className="mt-3 flex items-center gap-1.5 text-[12px] text-danger">
          <AlertCircle className="h-3.5 w-3.5" />
          {[requestDeletion.error, cancelDeletionRequest.error]
            .filter((e): e is ApiError => e instanceof ApiError)
            .map((e) => e.message)[0] ?? "Something went wrong — try again."}
        </p>
      )}
    </div>
  );
}
