"use client";
/**
 * Org Admin's landing-page builder. A landing page is an ordered list of
 * "sections" (see LandingPageSection in lib/types.ts) — the Org Admin adds
 * as many as they like, of any of the 12 predefined types, each filled in
 * with its own content, then reorders and enables them. The public,
 * unauthenticated render of the result lives at /{org_slug} (see
 * app/[org_slug]/page.tsx) once `enabled` is on.
 *
 * Every section's `data` is a free-form JSON object — the shapes used here
 * (documented per-editor below) are the contract the public page's
 * renderer also follows. Any field ending in "_key" is an uploaded-image
 * reference; the API resolves it to a fresh "_url" sibling on every read
 * (see landing_page_service.resolve_image_urls on the backend), so this
 * page always has a previewable URL for whatever key it stored.
 */
import { useState } from "react";
import Link from "next/link";
import {
  Globe, Plus, Trash2, ChevronUp, ChevronDown, Pencil, ImagePlus, X, ExternalLink,
  Bold, Italic, Video as VideoIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { PageLoader } from "@/components/ui/loading";
import {
  useMyLandingPage, useSetLandingPageEnabled, useAddLandingPageSection, useUpdateLandingPageSection,
  useDeleteLandingPageSection, useReorderLandingPageSections, useUploadLandingPageImage, useUploadLandingPageVideo,
} from "@/lib/hooks/use-landing-page";
import { useMyOrg } from "@/lib/hooks/use-orgs";
import type { LandingPageSection, LandingPageSectionType } from "@/lib/types";
import { ApiError } from "@/lib/api-client";
import {
  SectionRenderer, normalizeHeroData, normalizeNavbarData, normalizeFeatureData, normalizeCtaData, normalizeTestimonialsData, normalizeStatsData, normalizeLayout, LAYOUT_DEFAULTS,
  normalizeImageBox, IMAGE_SECTION_TYPES, sectionDomId, normalizeButtonStyle, STATS_MAX_BUTTONS, STATS_MAX_ITEMS,
  normalizeLogoCloudData, LOGO_CLOUD_CAROUSEL_THRESHOLD, normalizeFaqData, normalizeGalleryData, GALLERY_TEMPLATES, normalizeVideoData, normalizeTeamData,
  normalizeFooterData, FOOTER_TEMPLATES, normalizeCurriculumData, CURRICULUM_MAX_TRACKS,
} from "@/components/landing-page/section-renderer";
import type { HeroImage, TextStyle, ButtonStyle, BlockPosition, SectionLayout, ImageBox, FooterColumnKind } from "@/components/landing-page/section-renderer";
import { RichTextField } from "@/components/landing-page/rich-text-field";

const SECTION_LABELS: Record<LandingPageSectionType, string> = {
  navbar: "Navbar / Header",
  hero: "Hero Banner",
  feature: "Feature / Content block",
  cta: "Call-to-Action banner",
  footer: "Footer links",
  stats: "Stats band",
  testimonials: "Testimonials",
  logo_cloud: "Logo cloud",
  faq: "FAQ accordion",
  gallery: "Image gallery",
  video: "Video section",
  team: "Team / About cards",
  curriculum: "Curriculum (toggle tracks)",
};

// What a brand-new section of each type starts out with — just enough
// that the editor below has something to render immediately.
const DEFAULT_DATA: Record<LandingPageSectionType, Record<string, unknown>> = {
  navbar: { links: [], layout: "logo-left", logo_size: "md", link_size: "md", background_color: "#FFFFFF", text_color: "#4E4B66" },
  // One image behaves as a static banner; two or more auto-rotate as a
  // carousel (see HeroCarousel in section-renderer.tsx) — there's no
  // separate "mode" to pick, it just follows from how many are uploaded.
  // Heading/subheading/button are each independently optional (an Org
  // Admin who only wants an image with a click-through link can disable
  // all three and set a link on the image itself instead).
  hero: {
    images: [],
    heading: { enabled: true, text: "", font_size: 36, color: "#14142B" },
    subheading: { enabled: true, text: "", font_size: 16, color: "#4E4B66" },
    button: { enabled: true, text: "", url: "", font_size: 15, color: "#FFFFFF", bg_color: "#3D5AFE", radius: 10, padding: "md" },
    position: { preset: "center-center", offset_x: 0, offset_y: 0 },
    overlay: 30,
    autoslide: true,
    slide_seconds: 5,
  },
  feature: {
    heading: { enabled: true, text: "", font_size: 36, color: "#14142B" },
    description: { enabled: true, text: "", font_size: 16, color: "#4E4B66" },
    button: { enabled: false, text: "", url: "", font_size: 15, color: "#FFFFFF", bg_color: "#3D5AFE", radius: 10, padding: "md" },
    layout: "image-top", image_size: "md", background_color: "#FFFFFF", items: [],
  },
  cta: { heading: "", subheading: "", button_text: "", button_url: "" },
  footer: { text: "", links: [] },
  stats: { items: [] },
  testimonials: { items: [] },
  logo_cloud: { heading: "", logos: [] },
  faq: { items: [] },
  gallery: { images: [] },
  video: { heading: "", video_url: "" },
  team: { heading: "", members: [] },
  curriculum: {
    heading: { enabled: true, text: "The Curriculum", font_size: 32, color: "#14142B" },
    subheading: { enabled: true, text: "", font_size: 16, color: "#4E4B66" },
    tracks: [
      { label: "Track 1", steps: [{ title: "", description: "" }, { title: "", description: "" }, { title: "", description: "" }] },
      { label: "Track 2", steps: [{ title: "", description: "" }, { title: "", description: "" }, { title: "", description: "" }] },
    ],
  },
};

function field(data: Record<string, unknown>, key: string): string {
  const v = data[key];
  return typeof v === "string" ? v : "";
}

/** JSON.stringify with every object's keys sorted first. Postgres JSONB
 * does NOT preserve the key order a JS object was saved with, so after
 * one round-trip through the backend, a freshly-fetched section's `data`
 * can come back with its keys in a different order than the draft that
 * was sent — same content, different string. Plain JSON.stringify would
 * then see those as different and call the section "dirty" (unsaved
 * changes) forever after the very first save, even with nothing actually
 * changed. Used instead of JSON.stringify wherever two copies of a
 * section's data are compared for equality. */
function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const keys = Object.keys(value as Record<string, unknown>).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify((value as Record<string, unknown>)[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

// ---------------------------------------------------------------- generic bits

function TextField({ label, value, onChange, placeholder, multiline }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; multiline?: boolean;
}) {
  return (
    <div>
      <Label className="mb-1 block text-[11.5px] text-ink-soft">{label}</Label>
      {multiline ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={3}
          className="w-full rounded-md border border-line bg-surface px-2.5 py-2 text-[13px] outline-none focus-visible:border-primary"
        />
      ) : (
        <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
      )}
    </div>
  );
}

/** One uploaded image: shows a thumbnail when a key/url is already set,
 * else an upload button. Stores only the permanent key in `data` — the
 * `_url` fields come back from the API on every read (see this file's
 * header comment), so there's nothing durable to keep here but the key. */
/** `onChange` gets both the new key AND the upload response's own fresh
 * presigned url (or undefined/"" on Remove) — not just the key — so the
 * thumbnail here can show the just-uploaded image immediately, before
 * Save/refetch. Every call site must set both its own `_key` and `_url`
 * fields from these two values (not just `_key`); leaving the old `_url`
 * in place would make a stale image stick around in the live preview
 * until the next full refetch. */
function ImageField({ label, imageKey, imageUrl, onChange }: {
  label: string; imageKey: string; imageUrl?: string; onChange: (key: string, url?: string) => void;
}) {
  const upload = useUploadLandingPageImage();
  const [error, setError] = useState<string | null>(null);

  return (
    <div>
      <Label className="mb-1 block text-[11.5px] text-ink-soft">{label}</Label>
      <div className="flex items-center gap-3">
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt="" className="h-14 w-14 rounded-md border border-line object-cover" />
        ) : (
          <div className="flex h-14 w-14 items-center justify-center rounded-md border border-dashed border-line text-ink-faint">
            <ImagePlus className="h-5 w-5" />
          </div>
        )}
        <div className="flex flex-col gap-1">
          <label className="cursor-pointer text-xs font-medium text-primary">
            {upload.isPending ? "Uploading…" : imageKey ? "Replace" : "Upload image"}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              disabled={upload.isPending}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setError(null);
                upload.mutate(file, {
                  onSuccess: (res) => onChange(res.key, res.url),
                  onError: (err) => setError(err instanceof ApiError ? err.message : "Upload failed."),
                });
                e.target.value = "";
              }}
            />
          </label>
          {imageKey && (
            <button type="button" onClick={() => onChange("", "")} className="text-left text-xs text-ink-faint">
              Remove
            </button>
          )}
          {error && <span className="text-[11px] text-danger">{error}</span>}
        </div>
      </div>
    </div>
  );
}

/** Same upload mechanics as ImageField above, for the Video section's
 * own uploaded file — sets both `video_key` (what the backend resolves
 * to a fresh `video_url` on every read, same "_key"/"_url" pattern as
 * every image) and `source_type: "mp4"` (an upload is always a direct
 * playable file, whatever the previous source type was). */
function VideoField({ videoKey, videoUrl, onChange }: {
  videoKey: string; videoUrl?: string; onChange: (key: string, url?: string) => void;
}) {
  const upload = useUploadLandingPageVideo();
  const [error, setError] = useState<string | null>(null);

  return (
    <div>
      <Label className="mb-1 block text-[11.5px] text-ink-soft">Upload a video file</Label>
      <div className="flex items-center gap-3">
        {videoUrl ? (
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <video src={videoUrl} className="h-14 w-20 rounded-md border border-line bg-ink object-cover" muted />
        ) : (
          <div className="flex h-14 w-20 items-center justify-center rounded-md border border-dashed border-line text-ink-faint">
            <VideoIcon className="h-5 w-5" />
          </div>
        )}
        <div className="flex flex-col gap-1">
          <label className="cursor-pointer text-xs font-medium text-primary">
            {upload.isPending ? "Uploading…" : videoKey ? "Replace" : "Upload video"}
            <input
              type="file"
              accept="video/mp4,video/webm,video/quicktime,video/x-matroska"
              className="hidden"
              disabled={upload.isPending}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setError(null);
                upload.mutate(file, {
                  onSuccess: (res) => onChange(res.key, res.url),
                  onError: (err) => setError(err instanceof ApiError ? err.message : "Upload failed."),
                });
                e.target.value = "";
              }}
            />
          </label>
          {videoKey && (
            <button type="button" onClick={() => onChange("", "")} className="text-left text-xs text-ink-faint">
              Remove
            </button>
          )}
          {error && <span className="text-[11px] text-danger">{error}</span>}
          <span className="text-[10.5px] text-ink-faint">MP4, WEBM, MOV or MKV — up to 500 MB.</span>
        </div>
      </div>
    </div>
  );
}

/** A repeating list of small objects (links, FAQ entries, testimonials…).
 * `renderRow` gets one item + a setter that patches just that item. */
function RepeatingList<T extends object>({
  items, empty, addLabel, onChange, renderRow, maxItems,
}: {
  items: T[]; empty: T; addLabel: string; onChange: (items: T[]) => void;
  renderRow: (item: T, setItem: (patch: Partial<T>) => void) => React.ReactNode;
  maxItems?: number;
}) {
  return (
    <div className="flex flex-col gap-2">
      {items.map((item, i) => (
        <div key={i} className="flex items-start gap-2 rounded-md border border-line-soft p-2.5">
          <div className="flex-1">{renderRow(item, (patch) => onChange(items.map((it, j) => (j === i ? { ...it, ...patch } : it))))}</div>
          <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} className="mt-1 text-ink-faint hover:text-danger">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
      {(!maxItems || items.length < maxItems) && (
        <button
          type="button"
          onClick={() => onChange([...items, empty])}
          className="flex items-center gap-1 self-start text-xs font-medium text-primary"
        >
          <Plus className="h-3.5 w-3.5" /> {addLabel}
        </button>
      )}
    </div>
  );
}

function SelectField({ label, value, onChange, options }: {
  label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[];
}) {
  return (
    <div>
      <Label className="mb-1 block text-[11.5px] text-ink-soft">{label}</Label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full rounded-md border border-line bg-surface px-2 text-[13px] outline-none focus-visible:border-primary"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <Label className="mb-1 block text-[11.5px] text-ink-soft">{label}</Label>
      <div className="flex items-center gap-2">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-9 w-9 cursor-pointer rounded-md border border-line bg-surface p-0.5" />
        <Input value={value} onChange={(e) => onChange(e.target.value)} className="h-9" />
      </div>
    </div>
  );
}

const POSITION_OPTIONS = [
  "top-left", "top-center", "top-right",
  "center-left", "center-center", "center-right",
  "bottom-left", "bottom-center", "bottom-right",
];

function PositionGrid({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <Label className="mb-1 block text-[11.5px] text-ink-soft">Anchor</Label>
      <div className="grid w-24 grid-cols-3 gap-1 rounded-md border border-line bg-paper p-1.5">
        {POSITION_OPTIONS.map((pos) => (
          <button
            key={pos}
            type="button"
            onClick={() => onChange(pos)}
            className={`h-6 w-6 rounded ${pos === value ? "bg-primary" : "bg-line hover:bg-line-soft"}`}
            aria-label={pos}
          />
        ))}
      </div>
    </div>
  );
}

/** A pair of px-nudge sliders, left/right and up/down — the fine-position
 * half of PositionField below, and reused as-is for ButtonStyleFields'
 * own "Button position" control, so a button can be nudged away from
 * wherever it landed in the text flow the exact same way the whole
 * heading/subheading block can be nudged from its anchor point. */
/** The slider's own min/max is just a comfortable drag range for the
 * common case — it used to be the ONLY way to set this (capped at
 * ±150px), which left no way to nudge a button further than that even
 * when the gap it actually needed to close (e.g. an independently-
 * positioned button anchored center/bottom that needs to reach all the
 * way over to a left-aligned heading on a wide banner) was bigger than
 * that. The number field next to each slider takes any value — drag
 * for the common case, type for anything the slider's range doesn't
 * reach. */
function NudgeSliders({ offsetX, offsetY, onChange, range = 300 }: {
  offsetX: number; offsetY: number; onChange: (patch: { offset_x?: number; offset_y?: number }) => void; range?: number;
}) {
  return (
    <div className="flex flex-1 flex-col gap-2">
      <div>
        <Label className="mb-1 block text-[11px] text-ink-faint">Nudge left / right</Label>
        <div className="flex items-center gap-2">
          <input
            type="range" min={-range} max={range} value={Math.max(-range, Math.min(range, offsetX))}
            onChange={(e) => onChange({ offset_x: Number(e.target.value) })} className="w-full"
          />
          <Input
            type="number" value={offsetX} onChange={(e) => onChange({ offset_x: e.target.value === "" ? 0 : Number(e.target.value) })}
            className="h-8 w-20 shrink-0 text-[12px]"
          />
        </div>
      </div>
      <div>
        <Label className="mb-1 block text-[11px] text-ink-faint">Nudge up / down</Label>
        <div className="flex items-center gap-2">
          <input
            type="range" min={-range} max={range} value={Math.max(-range, Math.min(range, offsetY))}
            onChange={(e) => onChange({ offset_y: Number(e.target.value) })} className="w-full"
          />
          <Input
            type="number" value={offsetY} onChange={(e) => onChange({ offset_y: e.target.value === "" ? 0 : Number(e.target.value) })}
            className="h-8 w-20 shrink-0 text-[12px]"
          />
        </div>
      </div>
    </div>
  );
}

/** A 9-way preset anchor plus a small pixel nudge in either direction —
 * "mostly bottom-left, but a bit further right" instead of being stuck
 * exactly on one of the 9 points. */
function PositionField({ value, onChange }: { value: BlockPosition; onChange: (patch: Partial<BlockPosition>) => void }) {
  return (
    <div>
      <Label className="mb-1 block text-[11.5px] text-ink-soft">Text position on the banner</Label>
      <div className="flex flex-wrap items-start gap-4 rounded-md border border-line-soft p-3">
        <PositionGrid value={value.preset ?? "center-center"} onChange={(preset) => onChange({ preset })} />
        <NudgeSliders offsetX={value.offset_x ?? 0} offsetY={value.offset_y ?? 0} onChange={onChange} />
      </div>
    </div>
  );
}

function ToggleIconButton({ active, onClick, icon: Icon, label }: { active: boolean; onClick: () => void; icon: typeof Bold; label: string }) {
  return (
    <button
      type="button" onClick={onClick} aria-label={label}
      className={`flex h-8 w-8 items-center justify-center rounded-md border ${active ? "border-primary bg-primary/10 text-primary" : "border-line text-ink-faint hover:bg-line-soft"}`}
    >
      <Icon className="h-3.5 w-3.5" />
    </button>
  );
}

function NumberField({ label, value, onChange, min, max, suffix, title, compact }: {
  label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; suffix?: string; title?: string; compact?: boolean;
}) {
  return (
    <div title={title}>
      <Label className="mb-1 block text-[11.5px] text-ink-soft">{label}</Label>
      <div className="flex items-center gap-1">
        <Input
          type="number" value={value} min={min} max={max} className={`h-9 ${compact ? "w-16" : "w-20"}`}
          onChange={(e) => onChange(e.target.value === "" ? 0 : Number(e.target.value))}
        />
        {suffix && <span className="text-[11.5px] text-ink-faint">{suffix}</span>}
      </div>
    </div>
  );
}

/** A MiniTextStyle's three controls (font size, color, bold) as one row,
 * under a labeled heading — the shared block used for every section's
 * "style applies to every item the same way" text (Feature's item
 * title/description, Stats' value/label/description, Testimonials'
 * quote/name/role, Logo cloud's card name/role, FAQ's category/question/
 * answer). Meant to sit inside a `grid grid-cols-2 gap-3` wrapper the
 * caller already provides, same as before this was factored out. */
function MiniStyleRow({ title, value, onChange }: {
  title: string; value: { font_size: number; color: string; bold: boolean };
  onChange: (patch: Partial<{ font_size: number; color: string; bold: boolean }>) => void;
}) {
  return (
    <>
      <div className="col-span-2 mt-1 flex items-center justify-between">
        <span className="text-[10.5px] font-medium uppercase tracking-wide text-ink-faint">{title}</span>
        <label className="flex items-center gap-1.5 text-[11px] text-ink-soft">
          Bold <Switch checked={value.bold} onCheckedChange={(v) => onChange({ bold: v })} />
        </label>
      </div>
      <NumberField label="Font size" compact value={value.font_size} onChange={(v) => onChange({ font_size: v })} min={8} max={96} suffix="px" />
      <ColorField label="Color" value={value.color} onChange={(v) => onChange({ color: v })} />
    </>
  );
}

/** One optional text element (heading, subheading, a label…) — an
 * enable switch, the text itself, a real pixel font size, color, its
 * own text alignment, and bold/italic. Reuse this for any new section's
 * text instead of a one-off field set. */
/** Escapes the few characters that would otherwise be read as markup
 * when dropping a plain string into an HTML attribute/text position —
 * just enough for the one-time seed below, not a general sanitizer. */
function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function TextStyleFields({ label, value, onChange }: {
  label: string; value: TextStyle; onChange: (patch: Partial<TextStyle>) => void;
}) {
  // A section saved before this editor was TinyMCE (plain text + the old
  // separate font-size/color/align/bold/italic fields) has no `html` yet
  // — seed the editor with that old styling baked into one inline-styled
  // <p>, so opening it for the first time shows exactly what's already
  // rendering instead of a blank box. Nothing is written back (and the
  // plain fields aren't touched) until the Org Admin actually edits here
  // and it saves as `html`/`use_html` — same on-the-fly-migration pattern
  // as every other normalize* in this builder.
  const seedHtml =
    value.html ||
    (value.text
      ? `<p style="font-size:${value.font_size ?? 16}px;color:${value.color ?? "#14142B"};text-align:${value.align ?? "left"};font-weight:${value.bold ? "bold" : "normal"};font-style:${value.italic ? "italic" : "normal"};">${escapeHtml(value.text)}</p>`
      : "");

  return (
    <div className="rounded-md border border-line-soft p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[12.5px] font-medium text-ink">{label}</span>
        <Switch checked={value.enabled !== false} onCheckedChange={(v) => onChange({ enabled: v })} />
      </div>
      {value.enabled !== false && (
        <RichTextField value={seedHtml} onChange={(html) => onChange({ html, use_html: true })} />
      )}
    </div>
  );
}

/** A button is a TextStyle plus a link, its own background color, and a
 * corner radius (0 = square corners, a large number = a pill). Drop
 * this into any section that needs an optional CTA — that's the whole
 * mechanism for "add a button here", no new per-section system needed. */
function ButtonStyleFields({ label = "Button", value, onChange, allowIndependentPosition, showPosition = true }: {
  label?: string; value: ButtonStyle; onChange: (patch: Partial<ButtonStyle>) => void; allowIndependentPosition?: boolean; showPosition?: boolean;
}) {
  return (
    <div className="rounded-md border border-line-soft p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[12.5px] font-medium text-ink">{label}</span>
        <Switch checked={value.enabled !== false} onCheckedChange={(v) => onChange({ enabled: v })} />
      </div>
      {value.enabled !== false && (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2">
            <Input value={value.text ?? ""} onChange={(e) => onChange({ text: e.target.value })} placeholder="Button text" />
            <Input value={value.url ?? ""} onChange={(e) => onChange({ url: e.target.value })} placeholder="Link — e.g. /login" />
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <NumberField label="Font size" value={value.font_size ?? 15} onChange={(v) => onChange({ font_size: v })} min={8} max={60} suffix="px" />
            <ColorField label="Text color" value={value.color ?? "#FFFFFF"} onChange={(v) => onChange({ color: v })} />
            <ColorField label="Background" value={value.bg_color ?? "#3D5AFE"} onChange={(v) => onChange({ bg_color: v })} />
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <SelectField
              label="Padding" value={value.padding ?? "md"} onChange={(v) => onChange({ padding: v as ButtonStyle["padding"] })}
              options={[{ value: "sm", label: "Small" }, { value: "md", label: "Medium" }, { value: "lg", label: "Large" }, { value: "xl", label: "Extra large" }]}
            />
            <NumberField label="Corner radius" value={value.radius ?? 10} onChange={(v) => onChange({ radius: v })} min={0} max={999} suffix="px" />
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ radius: 999 })}>Make pill</Button>
            <div>
              <Label className="mb-1 block text-[11.5px] text-ink-soft">Style</Label>
              <div className="flex gap-1">
                <ToggleIconButton active={!!value.bold} onClick={() => onChange({ bold: !value.bold })} icon={Bold} label="Bold" />
                <ToggleIconButton active={!!value.italic} onClick={() => onChange({ italic: !value.italic })} icon={Italic} label="Italic" />
              </div>
            </div>
          </div>

          {/* Border — width 0 (default) renders no border at all, same
              as before this existed; set a width to get an outline/
              bordered look (e.g. a white button with just a colored
              ring around it). */}
          <div className="flex flex-wrap items-end gap-3">
            <NumberField label="Border width" value={value.border_width ?? 0} onChange={(v) => onChange({ border_width: v })} min={0} max={8} suffix="px" />
            <ColorField label="Border color" value={value.border_color ?? "#3D5AFE"} onChange={(v) => onChange({ border_color: v })} />
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ border_width: 1, border_color: value.bg_color ?? "#3D5AFE", bg_color: "#FFFFFF", color: value.bg_color ?? "#3D5AFE" })}>
              Make outline
            </Button>
          </div>

          {/* Hover — left blank, the button looks exactly as above with
              no hover change at all. Set either to get a hover swap
              (e.g. an outline button that becomes solid on hover). */}
          <div className="rounded-md border border-line-soft p-3">
            <div className="mb-2 flex items-center justify-between">
              <Label className="text-[11.5px] text-ink-soft">On hover (optional)</Label>
              {(value.hover_bg_color || value.hover_color) && (
                <button type="button" onClick={() => onChange({ hover_bg_color: undefined, hover_color: undefined })} className="text-[11px] text-ink-faint hover:text-danger">
                  Clear
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <ColorField label="Hover background" value={value.hover_bg_color ?? value.bg_color ?? "#3D5AFE"} onChange={(v) => onChange({ hover_bg_color: v })} />
              <ColorField label="Hover text color" value={value.hover_color ?? value.color ?? "#FFFFFF"} onChange={(v) => onChange({ hover_color: v })} />
              <Button
                type="button" variant="ghost" size="sm"
                onClick={() => onChange({ hover_bg_color: value.color ?? "#FFFFFF", hover_color: value.bg_color ?? "#3D5AFE" })}
              >
                Invert on hover
              </Button>
            </div>
          </div>

          {showPosition && (allowIndependentPosition ? (
            <div className="rounded-md border border-line-soft p-3">
              <div className="mb-1 flex items-center justify-between">
                <Label className="text-[11.5px] text-ink-soft">Follow heading/subheading position</Label>
                <Switch checked={value.follow_text !== false} onCheckedChange={(v) => onChange({ follow_text: v })} />
              </div>
              <p className="mb-2 text-[11px] text-ink-faint">
                On: the button sits right after the subheading, in the same column — it starts at exactly the
                same left/right position as the heading and subheading with no nudge needed. Off: the button gets
                its own independent anchor anywhere on the banner, which may need a bigger nudge to reach a
                position the heading/subheading block isn't at.
              </p>
              {value.follow_text !== false ? (
                <NudgeSliders
                  offsetX={value.offset_x ?? 0} offsetY={value.offset_y ?? 0}
                  onChange={(patch) => onChange(patch)}
                />
              ) : (
                // Off: the button leaves the text block entirely and gets
                // its own anchor on the banner — the only way to put it
                // somewhere the text isn't (e.g. bottom-right while the
                // heading sits top-left), which a small nudge relative to
                // its spot right after the subheading can't reach.
                <div className="flex flex-wrap items-start gap-4">
                  <PositionGrid
                    value={value.position?.preset ?? "bottom-center"}
                    onChange={(preset) => onChange({ position: { ...value.position, preset } })}
                  />
                  <NudgeSliders
                    offsetX={value.position?.offset_x ?? 0} offsetY={value.position?.offset_y ?? 0}
                    onChange={(patch) => onChange({ position: { ...value.position, ...patch } })}
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-md border border-line-soft p-3">
              <Label className="mb-1 block text-[11.5px] text-ink-soft">Button position (relative to the text)</Label>
              <NudgeSliders
                offsetX={value.offset_x ?? 0} offsetY={value.offset_y ?? 0}
                onChange={(patch) => onChange(patch)}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** One box-model row (padding or margin): a short row label, then one
 * compact px input per side it names — a few (Section's padding is just
 * Top/Bottom/Sides) or all four (an Image's padding/margin) — side by
 * side instead of one labeled column per field. Each side has its own
 * independent onChange, so (unlike a shared T/R/B/L tuple) a field that
 * doesn't apply to a given box is simply left out rather than silently
 * ignored. */
function BoxField({ label, fields, min, max }: {
  label: string; fields: { side: string; value: number; onChange: (v: number) => void }[]; min?: number; max?: number;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-14 shrink-0 text-[11.5px] text-ink-soft">{label}</span>
      {fields.map((f, i) => (
        <div key={i} className="flex items-center gap-1">
          <Input
            type="number" value={f.value} min={min} max={max} className="h-8 w-14 px-1.5 text-[12.5px]"
            onChange={(e) => f.onChange(e.target.value === "" ? 0 : Number(e.target.value))}
          />
          <span className="text-[10px] text-ink-faint">{f.side}</span>
        </div>
      ))}
    </div>
  );
}

/** One combined, compact box for everything about a section's spacing and
 * size — both the section's own outer box (padding/margin/content-width/
 * min-max-height, same controls for all 12 types) and, for any section
 * that takes an uploaded image (IMAGE_SECTION_TYPES), that image's own
 * independent padding/margin/width-height. Shown as two short rows per
 * sub-section, in one bordered panel, rather than two separate full-size
 * cards — each used to take up a lot of vertical space on its own. */
function SpacingSizeFields({ type, data, onChange }: {
  type: LandingPageSectionType; data: Record<string, unknown>; onChange: (patch: Record<string, unknown>) => void;
}) {
  const defaults = type === "feature"
    ? { ...LAYOUT_DEFAULTS.feature, maxWidth: (data.layout === "image-left" || data.layout === "image-right") ? 1024 : 896 }
    : LAYOUT_DEFAULTS[type];
  const box = normalizeLayout(data._layout, defaults);
  const setBox = (patch: Partial<SectionLayout>) =>
    onChange({ _layout: { ...((data._layout as Record<string, unknown>) ?? {}), ...patch } });

  const imgBox = normalizeImageBox(data._image_layout);
  const setImg = (patch: Partial<ImageBox>) =>
    onChange({ _image_layout: { ...((data._image_layout as Record<string, unknown>) ?? {}), ...patch } });
  const hasImage = IMAGE_SECTION_TYPES.has(type);

  return (
    <div className="rounded-md border border-line-soft p-3">
      <div className="mb-2 text-[12.5px] font-medium text-ink">Spacing &amp; size</div>

      <div className="flex flex-col gap-1.5">
        <div className="text-[10.5px] font-medium uppercase tracking-wide text-ink-faint">Section</div>
        <BoxField
          label="Padding" min={0} max={300}
          fields={[
            { side: "T", value: box.padding_top, onChange: (v) => setBox({ padding_top: v }) },
            { side: "R", value: box.padding_right, onChange: (v) => setBox({ padding_right: v }) },
            { side: "B", value: box.padding_bottom, onChange: (v) => setBox({ padding_bottom: v }) },
            { side: "L", value: box.padding_left, onChange: (v) => setBox({ padding_left: v }) },
          ]}
        />
        <BoxField
          label="Margin" min={-200} max={300}
          fields={[
            { side: "T", value: box.margin_top, onChange: (v) => setBox({ margin_top: v }) },
            { side: "R", value: box.margin_right, onChange: (v) => setBox({ margin_right: v }) },
            { side: "B", value: box.margin_bottom, onChange: (v) => setBox({ margin_bottom: v }) },
            { side: "L", value: box.margin_left, onChange: (v) => setBox({ margin_left: v }) },
          ]}
        />
        <div className="flex flex-wrap gap-3 pt-1">
          <NumberField label="Content width" compact value={box.max_width} onChange={(v) => setBox({ max_width: v })} min={0} max={1600} suffix="px" title="0 = full width" />
          <NumberField label="Min height" compact value={box.min_height ?? 0} onChange={(v) => setBox({ min_height: v })} min={0} max={1200} suffix="px" title="0 = default" />
          <NumberField label="Max height" compact value={box.max_height ?? 0} onChange={(v) => setBox({ max_height: v })} min={0} max={1200} suffix="px" title="0 = none, crops content" />
        </div>
      </div>

      {hasImage && (
        <div className="mt-3 flex flex-col gap-1.5 border-t border-line-soft pt-3">
          <div className="text-[10.5px] font-medium uppercase tracking-wide text-ink-faint">Image</div>
          <BoxField
            label="Padding" min={0} max={300}
            fields={[
              { side: "T", value: imgBox.padding_top, onChange: (v) => setImg({ padding_top: v }) },
              { side: "R", value: imgBox.padding_right, onChange: (v) => setImg({ padding_right: v }) },
              { side: "B", value: imgBox.padding_bottom, onChange: (v) => setImg({ padding_bottom: v }) },
              { side: "L", value: imgBox.padding_left, onChange: (v) => setImg({ padding_left: v }) },
            ]}
          />
          <BoxField
            label="Margin" min={-200} max={300}
            fields={[
              { side: "T", value: imgBox.margin_top, onChange: (v) => setImg({ margin_top: v }) },
              { side: "R", value: imgBox.margin_right, onChange: (v) => setImg({ margin_right: v }) },
              { side: "B", value: imgBox.margin_bottom, onChange: (v) => setImg({ margin_bottom: v }) },
              { side: "L", value: imgBox.margin_left, onChange: (v) => setImg({ margin_left: v }) },
            ]}
          />
          <div className="flex flex-nowrap items-end gap-2 overflow-x-auto pt-1">
            <NumberField label="Width" compact value={imgBox.width} onChange={(v) => setImg({ width: v })} min={0} max={2000} suffix="px" title="0 = fit content" />
            <NumberField label="Min-width" compact value={imgBox.min_width} onChange={(v) => setImg({ min_width: v })} min={0} max={2000} suffix="px" title="0 = none" />
            <NumberField label="Height" compact value={imgBox.height} onChange={(v) => setImg({ height: v })} min={0} max={2000} suffix="px" title="0 = fit content" />
            <NumberField label="Min-height" compact value={imgBox.min_height} onChange={(v) => setImg({ min_height: v })} min={0} max={2000} suffix="px" title="0 = none" />
          </div>
          <BoxField
            label="Border radius" min={0} max={300}
            fields={[
              { side: "TL", value: imgBox.radius_tl, onChange: (v) => setImg({ radius_tl: v }) },
              { side: "TR", value: imgBox.radius_tr, onChange: (v) => setImg({ radius_tr: v }) },
              { side: "BR", value: imgBox.radius_br, onChange: (v) => setImg({ radius_br: v }) },
              { side: "BL", value: imgBox.radius_bl, onChange: (v) => setImg({ radius_bl: v }) },
            ]}
          />
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- per-type editors

function SectionFields({ type, data, onChange }: {
  type: LandingPageSectionType; data: Record<string, unknown>; onChange: (patch: Record<string, unknown>) => void;
}) {
  const url = (key: string) => (typeof data[`${key}_url`] === "string" ? (data[`${key}_url`] as string) : undefined);

  switch (type) {
    case "navbar": {
      // Normalized so a navbar saved before these controls existed still
      // shows its real current layout/colors here — see
      // normalizeNavbarData's own comment.
      const nav = normalizeNavbarData(data);
      return (
        <div className="flex flex-col gap-3">
          <ImageField label="Logo" imageKey={nav.logo_image_key ?? ""} imageUrl={nav.logo_image_url} onChange={(k, url) => onChange({ logo_image_key: k, logo_image_url: url })} />

          <SelectField
            label="Layout" value={nav.layout} onChange={(v) => onChange({ layout: v })}
            options={[
              { value: "logo-left", label: "Logo left, links right" },
              { value: "logo-center", label: "Logo centered above links" },
              { value: "logo-right", label: "Logo right, links left" },
            ]}
          />

          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Logo size" value={nav.logo_size} onChange={(v) => onChange({ logo_size: v })} min={12} max={120} suffix="px" />
            <NumberField label="Link text size" value={nav.link_size} onChange={(v) => onChange({ link_size: v })} min={8} max={40} suffix="px" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <ColorField label="Background color" value={nav.background_color} onChange={(v) => onChange({ background_color: v })} />
            <ColorField label="Link text color" value={nav.text_color} onChange={(v) => onChange({ text_color: v })} />
          </div>

          <div className="rounded-md border border-line-soft p-3">
            <Label className="mb-2 block text-[11.5px] text-ink-soft">On hover (menu links, dropdown trigger &amp; submenu items)</Label>
            <div className="grid grid-cols-2 gap-3">
              <ColorField label="Hover background" value={nav.link_hover_background_color} onChange={(v) => onChange({ link_hover_background_color: v })} />
              <ColorField label="Hover text color" value={nav.link_hover_text_color} onChange={(v) => onChange({ link_hover_text_color: v })} />
            </div>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <NumberField label="Hover shape (corner radius)" value={nav.link_hover_radius} onChange={(v) => onChange({ link_hover_radius: v })} min={0} max={999} suffix="px" />
              <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ link_hover_radius: 999 })}>Pill</Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ link_hover_radius: 8 })}>Rounded box</Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ link_hover_radius: 0 })}>Square</Button>
            </div>
          </div>

          <div className="rounded-md border border-line-soft p-3">
            <Label className="mb-1 block text-[11.5px] text-ink-soft">Submenu (dropdown) panel background</Label>
            <ColorField label="Background" value={nav.dropdown_background_color} onChange={(v) => onChange({ dropdown_background_color: v })} />
          </div>

          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">Nav links</Label>
            <RepeatingList
              items={nav.links}
              empty={{ label: "", url: "" }}
              addLabel="Add link"
              onChange={(links) => onChange({ links })}
              renderRow={(item, setItem) => (
                <div className="flex flex-col gap-2">
                  <div className="grid grid-cols-2 gap-2">
                    <Input value={item.label} onChange={(e) => setItem({ label: e.target.value })} placeholder="Label" />
                    <Input value={item.url} onChange={(e) => setItem({ url: e.target.value })} placeholder="/courses or https://…" />
                  </div>
                  <div>
                    <Label className="mb-1 block text-[11px] text-ink-faint">Submenu (optional — shows a ▼ when it has items)</Label>
                    <RepeatingList
                      items={item.children ?? []}
                      empty={{ label: "", url: "" }}
                      addLabel="Add submenu link"
                      onChange={(children) => setItem({ children })}
                      renderRow={(child, setChild) => (
                        <div className="grid grid-cols-2 gap-2">
                          <Input value={child.label} onChange={(e) => setChild({ label: e.target.value })} placeholder="Label" />
                          <Input value={child.url} onChange={(e) => setChild({ url: e.target.value })} placeholder="/courses or https://…" />
                        </div>
                      )}
                    />
                  </div>
                </div>
              )}
            />
          </div>

          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">Corner buttons (Login, Sign up, etc.)</Label>
            <RepeatingList
              items={nav.buttons}
              empty={{ text: "Login", url: "/login" }}
              addLabel="Add button"
              onChange={(buttons) => onChange({ buttons })}
              renderRow={(item, setItem) => (
                <ButtonStyleFields label="Button" value={item} onChange={(patch) => setItem(patch)} showPosition={false} />
              )}
            />
          </div>
        </div>
      );
    }

    case "hero": {
      // Normalized so a section saved before this editor existed (plain
      // heading/subheading/button_text strings, a single
      // background_image_key) still shows its real current content here
      // instead of a blank form — see normalizeHeroData's own comment.
      const { images, heading, subheading, button, position, overlay, autoslide, slideSeconds } = normalizeHeroData(data);
      return (
        <div className="flex flex-col gap-4">
          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">
              Banner image{images.length > 1 ? "s (rotates as a carousel)" : ""}
            </Label>
            <RepeatingList
              items={images}
              empty={{}}
              addLabel={images.length === 0 ? "Add image" : "Add another slide"}
              onChange={(imgs) => onChange({ images: imgs })}
              renderRow={(item, setItem) => (
                <div className="flex flex-col gap-2">
                  <ImageField label="Image" imageKey={item.image_key ?? ""} imageUrl={item.image_url} onChange={(k, url) => setItem({ image_key: k, image_url: url })} />
                  <ImageField
                    label="Mobile image (optional — shown below ~620px wide instead of the image above)"
                    imageKey={item.mobile_image_key ?? ""} imageUrl={item.mobile_image_url}
                    onChange={(k, url) => setItem({ mobile_image_key: k, mobile_image_url: url })}
                  />
                  <Input
                    value={item.link_url ?? ""} onChange={(e) => setItem({ link_url: e.target.value })}
                    placeholder="Link when this image is clicked (optional) — e.g. /login"
                  />
                </div>
              )}
            />
          </div>

          {images.length > 1 && (
            <div className="flex flex-wrap items-end gap-3 rounded-md border border-line-soft p-3">
              <div className="flex items-center gap-2">
                <Switch checked={autoslide} onCheckedChange={(v) => onChange({ autoslide: v })} />
                <Label className="text-[11.5px] text-ink-soft">Auto-slide</Label>
              </div>
              {autoslide && (
                <NumberField
                  label="Slide duration" value={slideSeconds} onChange={(v) => onChange({ slide_seconds: Math.max(1, v) })}
                  min={1} max={30} suffix="sec"
                />
              )}
            </div>
          )}

          <PositionField value={position} onChange={(patch) => onChange({ position: { ...position, ...patch } })} />

          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">Darken image (for text readability)</Label>
            <input
              type="range" min={0} max={80} value={overlay}
              onChange={(e) => onChange({ overlay: Number(e.target.value) })}
              className="w-full"
            />
          </div>

          <TextStyleFields label="Heading" value={heading} onChange={(patch) => onChange({ heading: { ...heading, ...patch } })} />
          <TextStyleFields label="Subheading" value={subheading} onChange={(patch) => onChange({ subheading: { ...subheading, ...patch } })} />
          <ButtonStyleFields value={button} onChange={(patch) => onChange({ button: { ...button, ...patch } })} allowIndependentPosition />
        </div>
      );
    }

    case "feature": {
      // Normalized so a feature section saved before layout/size/color
      // controls existed still shows its real current content here —
      // see normalizeFeatureData's own comment.
      const feat = normalizeFeatureData(data);
      return (
        <div className="flex flex-col gap-4">
          <ImageField label="Image" imageKey={feat.image_key ?? ""} imageUrl={feat.image_url} onChange={(k, url) => onChange({ image_key: k, image_url: url })} />

          <SelectField
            label="Layout" value={feat.layout} onChange={(v) => onChange({ layout: v })}
            options={[
              { value: "image-top", label: "Image on top, text below" },
              { value: "image-bottom", label: "Text on top, image below" },
              { value: "image-left", label: "Image left, text right" },
              { value: "image-right", label: "Text left, image right" },
            ]}
          />

          <div className="grid grid-cols-2 gap-3">
            <SelectField
              label="Image size" value={feat.image_size} onChange={(v) => onChange({ image_size: v })}
              options={[{ value: "sm", label: "Small" }, { value: "md", label: "Medium" }, { value: "lg", label: "Large" }]}
            />
            <ColorField label="Background color" value={feat.background_color} onChange={(v) => onChange({ background_color: v })} />
          </div>

          <TextStyleFields label="Heading" value={feat.heading} onChange={(patch) => onChange({ heading: { ...feat.heading, ...patch } })} />
          <TextStyleFields label="Description" value={feat.description} onChange={(patch) => onChange({ description: { ...feat.description, ...patch } })} />
          <ButtonStyleFields label="Button (optional)" value={feat.button} onChange={(patch) => onChange({ button: { ...feat.button, ...patch } })} />

          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">Feature items (optional)</Label>
            <RepeatingList
              items={feat.items}
              empty={{ title: "", description: "" }}
              addLabel="Add item"
              onChange={(items) => onChange({ items })}
              renderRow={(item, setItem) => (
                <div className="flex flex-col gap-2">
                  <Input value={item.title} onChange={(e) => setItem({ title: e.target.value })} placeholder="Title" />
                  <Input value={item.description} onChange={(e) => setItem({ description: e.target.value })} placeholder="Description" />
                </div>
              )}
            />
            {/* One shared style per field (title / description) for every
             * item, not one per item — same pattern as the section's own
             * shared Image box above. */}
            <div className="mt-2 grid grid-cols-2 gap-3 rounded-md border border-line-soft p-3">
              <MiniStyleRow title="Item title" value={feat.item_title_style} onChange={(patch) => onChange({ item_title_style: { ...feat.item_title_style, ...patch } })} />
              <MiniStyleRow title="Item description" value={feat.item_description_style} onChange={(patch) => onChange({ item_description_style: { ...feat.item_description_style, ...patch } })} />
            </div>
          </div>
        </div>
      );
    }

    case "cta": {
      const cta = normalizeCtaData(data);
      return (
        <div className="flex flex-col gap-4">
          <TextStyleFields label="Heading" value={cta.heading} onChange={(patch) => onChange({ heading: { ...cta.heading, ...patch } })} />
          <TextStyleFields label="Subheading" value={cta.subheading} onChange={(patch) => onChange({ subheading: { ...cta.subheading, ...patch } })} />
          <ButtonStyleFields value={cta.button} onChange={(patch) => onChange({ button: { ...cta.button, ...patch } })} />
        </div>
      );
    }

    case "footer": {
      const ft = normalizeFooterData(data);
      return (
        <div className="flex flex-col gap-4">
          <SelectField label="Template" value={ft.template} onChange={(v) => onChange({ template: v })} options={FOOTER_TEMPLATES} />
          <ColorField label="Footer background" value={ft.background_color} onChange={(v) => onChange({ background_color: v })} />
          {/* MiniStyleRow's own markup (a title row spanning both
              columns, then the two fields filling them) is built for a
              2-column grid specifically — 3 of them side by side in a
              3-column grid broke that (a title row meant to span 2
              columns instead spanning 3, fields landing a column off
              from their own title). One 2-column grid per row instead,
              same as every other section that uses MiniStyleRow
              (Stats, Testimonials, Logo cloud, FAQ). */}
          <div className="flex flex-col gap-3 rounded-md border border-line-soft p-3">
            <div className="grid grid-cols-2 gap-2"><MiniStyleRow title="Headings" value={ft.heading_style} onChange={(patch) => onChange({ heading_style: { ...ft.heading_style, ...patch } })} /></div>
            <div className="grid grid-cols-2 gap-2"><MiniStyleRow title="Body text" value={ft.text_style} onChange={(patch) => onChange({ text_style: { ...ft.text_style, ...patch } })} /></div>
            <div className="grid grid-cols-2 gap-2"><MiniStyleRow title="Links" value={ft.link_style} onChange={(patch) => onChange({ link_style: { ...ft.link_style, ...patch } })} /></div>
            <div className="grid grid-cols-2 gap-2"><MiniStyleRow title="Contact info (email/phone)" value={ft.contact_style} onChange={(patch) => onChange({ contact_style: { ...ft.contact_style, ...patch } })} /></div>
          </div>

          {ft.template === "simple" && (
            <>
              <div className="flex items-end gap-2">
                <div className="flex-1"><ImageField label="Logo (optional)" imageKey={ft.simple_logo_key ?? ""} imageUrl={ft.simple_logo_url} onChange={(k, url) => onChange({ simple_logo_key: k, simple_logo_url: url })} /></div>
                <NumberField label="Size" compact value={ft.simple_logo_size} onChange={(v) => onChange({ simple_logo_size: v })} min={12} max={120} suffix="px" />
              </div>
              <TextField label="Copyright / footer text" value={ft.text} onChange={(v) => onChange({ text: v })} placeholder="© 2026 Acme Academy" />
              <div>
                <Label className="mb-1 block text-[11.5px] text-ink-soft">Links</Label>
                <RepeatingList
                  items={ft.links} empty={{ label: "", url: "" }} addLabel="Add link"
                  onChange={(links) => onChange({ links })}
                  renderRow={(item, setItem) => (
                    <div className="grid grid-cols-2 gap-2">
                      <Input value={item.label} onChange={(e) => setItem({ label: e.target.value })} placeholder="Label" />
                      <Input value={item.url} onChange={(e) => setItem({ url: e.target.value })} placeholder="URL" />
                    </div>
                  )}
                />
              </div>
            </>
          )}

          {ft.template === "centered" && (
            <>
              <div className="flex items-center justify-between rounded-md border border-line-soft p-3">
                <Label className="text-[11.5px] text-ink-soft">Scroll-to-top bar</Label>
                <Switch checked={ft.show_scroll_top} onCheckedChange={(v) => onChange({ show_scroll_top: v })} />
              </div>
              {ft.show_scroll_top && (
                <div className="grid grid-cols-2 gap-2">
                  <TextField label="Bar text" value={ft.scroll_top_text} onChange={(v) => onChange({ scroll_top_text: v })} />
                  <ColorField label="Bar background" value={ft.scroll_top_background_color} onChange={(v) => onChange({ scroll_top_background_color: v })} />
                </div>
              )}
              <div className="flex items-end gap-2">
                <div className="flex-1"><ImageField label="Center logo (optional)" imageKey={ft.center_logo_key ?? ""} imageUrl={ft.center_logo_url} onChange={(k, url) => onChange({ center_logo_key: k, center_logo_url: url })} /></div>
                <NumberField label="Size" compact value={ft.center_logo_size} onChange={(v) => onChange({ center_logo_size: v })} min={12} max={160} suffix="px" />
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <Label className="text-[11.5px] text-ink-soft">Brand logos</Label>
                  <NumberField label="Size" compact value={ft.brand_logos_size} onChange={(v) => onChange({ brand_logos_size: v })} min={12} max={120} suffix="px" />
                </div>
                <RepeatingList
                  items={ft.brand_logos} empty={{ alt: "" }} addLabel="Add logo"
                  onChange={(brand_logos) => onChange({ brand_logos })}
                  renderRow={(item, setItem) => (
                    <ImageField label="Logo" imageKey={item.image_key ?? ""} imageUrl={item.image_url} onChange={(k, url) => setItem({ image_key: k, image_url: url })} />
                  )}
                />
              </div>
            </>
          )}

          {ft.template === "columns" && (
            <>
              <div className="flex items-end gap-2">
                <div className="flex-1"><ImageField label="Brand logo" imageKey={ft.brand_logo_key ?? ""} imageUrl={ft.brand_logo_url} onChange={(k, url) => onChange({ brand_logo_key: k, brand_logo_url: url })} /></div>
                <NumberField label="Size" compact value={ft.brand_logo_size} onChange={(v) => onChange({ brand_logo_size: v })} min={12} max={120} suffix="px" />
              </div>
              <TextField label="Tagline" value={ft.tagline} onChange={(v) => onChange({ tagline: v })} placeholder="First-of-its-kind virtual certification program…" />
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <Label className="text-[11.5px] text-ink-soft">Logos under tagline</Label>
                  <NumberField label="Size" compact value={ft.tagline_logos_size} onChange={(v) => onChange({ tagline_logos_size: v })} min={12} max={100} suffix="px" />
                </div>
                <RepeatingList
                  items={ft.tagline_logos} empty={{ alt: "" }} addLabel="Add logo"
                  onChange={(tagline_logos) => onChange({ tagline_logos })}
                  renderRow={(item, setItem) => (
                    <ImageField label="Logo" imageKey={item.image_key ?? ""} imageUrl={item.image_url} onChange={(k, url) => setItem({ image_key: k, image_url: url })} />
                  )}
                />
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <Label className="text-[11.5px] text-ink-soft">Columns</Label>
                  <NumberField label="Logo-column size" compact value={ft.column_logo_size} onChange={(v) => onChange({ column_logo_size: v })} min={12} max={120} suffix="px" />
                </div>
                <RepeatingList
                  items={ft.columns} empty={{ heading: "", kind: "links", links: [] }} addLabel="Add column"
                  onChange={(columns) => onChange({ columns })}
                  renderRow={(col, setCol) => (
                    <div className="flex flex-col gap-2">
                      <div className="grid grid-cols-2 gap-2">
                        <Input value={col.heading} onChange={(e) => setCol({ heading: e.target.value })} placeholder="Column heading" />
                        <SelectField
                          label="Column type" value={col.kind} onChange={(v) => setCol({ kind: v as FooterColumnKind })}
                          options={[
                            { value: "links", label: "Links list" },
                            { value: "contact", label: "Contact (email/phone)" },
                            { value: "logo", label: "Single logo" },
                          ]}
                        />
                      </div>
                      {col.kind === "links" && (
                        <RepeatingList
                          items={col.links ?? []} empty={{ label: "", url: "" }} addLabel="Add link"
                          onChange={(links) => setCol({ links })}
                          renderRow={(item, setItem) => (
                            <div className="grid grid-cols-2 gap-2">
                              <Input value={item.label} onChange={(e) => setItem({ label: e.target.value })} placeholder="Label" />
                              <Input value={item.url} onChange={(e) => setItem({ url: e.target.value })} placeholder="URL" />
                            </div>
                          )}
                        />
                      )}
                      {col.kind === "contact" && (
                        <div className="grid grid-cols-2 gap-2">
                          <Input value={col.email ?? ""} onChange={(e) => setCol({ email: e.target.value })} placeholder="support@org.com" />
                          <Input value={col.phone ?? ""} onChange={(e) => setCol({ phone: e.target.value })} placeholder="+1 555 0100" />
                        </div>
                      )}
                      {col.kind === "logo" && (
                        <ImageField label="Logo" imageKey={col.logo_key ?? ""} imageUrl={col.logo_url} onChange={(k, url) => setCol({ logo_key: k, logo_url: url })} />
                      )}
                    </div>
                  )}
                />
              </div>
            </>
          )}

          {(ft.template === "simple" || ft.template === "centered" || ft.template === "columns") && (
            <div className="flex flex-col gap-2 rounded-md border border-line-soft p-3">
              <Label className="text-[11.5px] text-ink-soft">Bottom bar</Label>
              <TextField label="Copyright" value={ft.copyright} onChange={(v) => onChange({ copyright: v })} placeholder="© 2026 Acme Academy. All rights reserved." />
              <div className="grid grid-cols-3 gap-2">
                <TextField label="Sponsor badge label (optional)" value={ft.sponsor_label} onChange={(v) => onChange({ sponsor_label: v })} placeholder="Supported by" />
                <ImageField label="Sponsor badge logo (optional)" imageKey={ft.sponsor_logo_key ?? ""} imageUrl={ft.sponsor_logo_url} onChange={(k, url) => onChange({ sponsor_logo_key: k, sponsor_logo_url: url })} />
                <NumberField label="Logo size" compact value={ft.sponsor_logo_size} onChange={(v) => onChange({ sponsor_logo_size: v })} min={10} max={80} suffix="px" />
              </div>
            </div>
          )}
        </div>
      );
    }

    case "stats": {
      const st = normalizeStatsData(data);
      return (
        <div className="flex flex-col gap-4">
          <TextStyleFields label="Heading (optional)" value={st.heading} onChange={(patch) => onChange({ heading: { ...st.heading, ...patch } })} />
          <TextStyleFields label="Subheading (optional)" value={st.subheading} onChange={(patch) => onChange({ subheading: { ...st.subheading, ...patch } })} />

          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">Buttons (optional, up to {STATS_MAX_BUTTONS})</Label>
            <RepeatingList
              items={st.buttons}
              empty={normalizeButtonStyle(undefined, 14, "#FFFFFF")}
              addLabel="Add button"
              maxItems={STATS_MAX_BUTTONS}
              onChange={(buttons) => onChange({ buttons })}
              renderRow={(btn, setBtn) => <ButtonStyleFields value={btn} onChange={setBtn} />}
            />
          </div>

          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">Stats — 3 to {STATS_MAX_ITEMS}, always shown in one row</Label>
            <RepeatingList
              items={st.items}
              empty={{ value: "", label: "", description: "" }}
              addLabel="Add stat"
              maxItems={STATS_MAX_ITEMS}
              onChange={(items) => onChange({ items })}
              renderRow={(item, setItem) => (
                <div className="flex flex-col gap-2">
                  <div className="grid grid-cols-2 gap-2">
                    <Input value={item.value} onChange={(e) => setItem({ value: e.target.value })} placeholder="420%" />
                    <Input value={item.label} onChange={(e) => setItem({ label: e.target.value })} placeholder="More Speed" />
                  </div>
                  <Input value={item.description ?? ""} onChange={(e) => setItem({ description: e.target.value })} placeholder="Short description (optional)" />
                </div>
              )}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <ColorField label="Card background" value={st.card_background_color} onChange={(v) => onChange({ card_background_color: v })} />
            <ColorField label="Section background" value={st.background_color} onChange={(v) => onChange({ background_color: v })} />
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-md border border-line-soft p-3">
            <MiniStyleRow title="Value" value={st.value_style} onChange={(patch) => onChange({ value_style: { ...st.value_style, ...patch } })} />
            <MiniStyleRow title="Label" value={st.label_style} onChange={(patch) => onChange({ label_style: { ...st.label_style, ...patch } })} />
            <MiniStyleRow title="Description" value={st.description_style} onChange={(patch) => onChange({ description_style: { ...st.description_style, ...patch } })} />
          </div>
        </div>
      );
    }

    case "testimonials": {
      const tst = normalizeTestimonialsData(data);
      return (
        <div className="flex flex-col gap-4">
          <RepeatingList
            items={tst.items}
            empty={{ quote: "", name: "", role: "" }}
            addLabel="Add testimonial"
            onChange={(items) => onChange({ items })}
            renderRow={(item, setItem) => (
              <div className="flex flex-col gap-2">
                <ImageField label="Photo" imageKey={item.avatar_key ?? ""} imageUrl={item.avatar_url} onChange={(k, url) => setItem({ avatar_key: k, avatar_url: url })} />
                <Input value={item.quote} onChange={(e) => setItem({ quote: e.target.value })} placeholder="Quote" />
                <div className="grid grid-cols-2 gap-2">
                  <Input value={item.name} onChange={(e) => setItem({ name: e.target.value })} placeholder="Name" />
                  <Input value={item.role} onChange={(e) => setItem({ role: e.target.value })} placeholder="Role / company" />
                </div>
              </div>
            )}
          />
          <p className="text-[11px] text-ink-faint">More than 3 testimonials automatically show as a carousel instead of one long grid.</p>

          <SelectField
            label="Quote position" value={tst.quote_position}
            onChange={(v) => onChange({ quote_position: v })}
            options={[
              { value: "top", label: "Quote on top, photo/name/role below" },
              { value: "bottom", label: "Photo/name/role on top, quote below" },
            ]}
          />

          <div className="grid grid-cols-2 gap-3">
            <ColorField label="Card background" value={tst.card_background_color} onChange={(v) => onChange({ card_background_color: v })} />
            <ColorField label="Carousel/section background" value={tst.background_color} onChange={(v) => onChange({ background_color: v })} />
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-md border border-line-soft p-3">
            <MiniStyleRow title="Quote text" value={tst.quote_style} onChange={(patch) => onChange({ quote_style: { ...tst.quote_style, ...patch } })} />
            <MiniStyleRow title="Name" value={tst.name_style} onChange={(patch) => onChange({ name_style: { ...tst.name_style, ...patch } })} />
            <MiniStyleRow title="Role / company" value={tst.role_style} onChange={(patch) => onChange({ role_style: { ...tst.role_style, ...patch } })} />
          </div>
        </div>
      );
    }

    case "logo_cloud": {
      const lc = normalizeLogoCloudData(data);
      return (
        <div className="flex flex-col gap-4">
          <TextStyleFields label="Heading (optional)" value={lc.heading} onChange={(patch) => onChange({ heading: { ...lc.heading, ...patch } })} />
          <RepeatingList
            items={lc.logos}
            empty={{ alt: "" }}
            addLabel="Add logo"
            onChange={(logos) => onChange({ logos })}
            renderRow={(item, setItem) => (
              <div className="flex flex-col gap-2">
                <ImageField label="Logo" imageKey={item.image_key ?? ""} imageUrl={item.image_url} onChange={(k, url) => setItem({ image_key: k, image_url: url })} />
                <Input value={item.alt} onChange={(e) => setItem({ alt: e.target.value })} placeholder="Company name" />
              </div>
            )}
          />
          <p className="text-[11px] text-ink-faint">{LOGO_CLOUD_CAROUSEL_THRESHOLD} or more logos automatically scroll as a smooth, continuous carousel (no dots) instead of a static row.</p>
          <ColorField label="Section background" value={lc.background_color} onChange={(v) => onChange({ background_color: v })} />

          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">People cards (optional, shown below the logos)</Label>
            <RepeatingList
              items={lc.cards}
              empty={{ name: "", role: "", background_color: "#FFFFFF" }}
              addLabel="Add card"
              onChange={(cards) => onChange({ cards })}
              renderRow={(card, setCard) => (
                <div className="flex flex-col gap-2">
                  <ImageField label="Photo" imageKey={card.avatar_key ?? ""} imageUrl={card.avatar_url} onChange={(k, url) => setCard({ avatar_key: k, avatar_url: url })} />
                  <div className="grid grid-cols-2 gap-2">
                    <Input value={card.name} onChange={(e) => setCard({ name: e.target.value })} placeholder="Name" />
                    <Input value={card.role} onChange={(e) => setCard({ role: e.target.value })} placeholder="Role, company" />
                  </div>
                  <ColorField label="Card fill" value={card.background_color ?? "#FFFFFF"} onChange={(v) => setCard({ background_color: v })} />
                </div>
              )}
            />
          </div>

          <div className="grid grid-cols-3 gap-3 rounded-md border border-line-soft p-3">
            <NumberField label="Avatar size" compact value={lc.card_avatar_size} onChange={(v) => onChange({ card_avatar_size: v })} min={16} max={160} suffix="px" />
            <NumberField label="Card padding" compact value={lc.card_padding} onChange={(v) => onChange({ card_padding: v })} min={0} max={80} suffix="px" />
            <NumberField label="Card min-width" compact value={lc.card_min_width} onChange={(v) => onChange({ card_min_width: v })} min={0} max={600} suffix="px" />

            <div className="col-span-3 mt-1 text-[10.5px] font-medium uppercase tracking-wide text-ink-faint">Name</div>
            <NumberField label="Font size" compact value={lc.card_name_style.font_size} onChange={(v) => onChange({ card_name_style: { ...lc.card_name_style, font_size: v } })} min={8} max={72} suffix="px" />
            <ColorField label="Color" value={lc.card_name_style.color} onChange={(v) => onChange({ card_name_style: { ...lc.card_name_style, color: v } })} />
            <label className="flex items-center gap-1.5 self-end pb-2 text-[11px] text-ink-soft">
              Bold <Switch checked={lc.card_name_style.bold} onCheckedChange={(v) => onChange({ card_name_style: { ...lc.card_name_style, bold: v } })} />
            </label>

            <div className="col-span-3 mt-1 text-[10.5px] font-medium uppercase tracking-wide text-ink-faint">Role</div>
            <NumberField label="Font size" compact value={lc.card_role_style.font_size} onChange={(v) => onChange({ card_role_style: { ...lc.card_role_style, font_size: v } })} min={8} max={72} suffix="px" />
            <ColorField label="Color" value={lc.card_role_style.color} onChange={(v) => onChange({ card_role_style: { ...lc.card_role_style, color: v } })} />
            <label className="flex items-center gap-1.5 self-end pb-2 text-[11px] text-ink-soft">
              Bold <Switch checked={lc.card_role_style.bold} onCheckedChange={(v) => onChange({ card_role_style: { ...lc.card_role_style, bold: v } })} />
            </label>
          </div>
        </div>
      );
    }

    case "faq": {
      const fq = normalizeFaqData(data);
      return (
        <div className="flex flex-col gap-4">
          <TextStyleFields label="Heading" value={fq.heading} onChange={(patch) => onChange({ heading: { ...fq.heading, ...patch } })} />

          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">Categories</Label>
            <RepeatingList
              items={fq.categories}
              empty={{ title: "", questions: [] }}
              addLabel="Add category"
              onChange={(categories) => onChange({ categories })}
              renderRow={(cat, setCat) => (
                <div className="flex flex-col gap-2">
                  <Input value={cat.title} onChange={(e) => setCat({ title: e.target.value })} placeholder="Category title (leave blank to hide the bar)" />
                  <ColorField label="Category bar background" value={cat.background_color ?? "#EFEFFB"} onChange={(v) => setCat({ background_color: v })} />
                  <RepeatingList
                    items={cat.questions}
                    empty={{ question: "", answer: "" }}
                    addLabel="Add question"
                    onChange={(questions) => setCat({ questions })}
                    renderRow={(q, setQ) => (
                      <div className="flex flex-col gap-2">
                        <Input value={q.question} onChange={(e) => setQ({ question: e.target.value })} placeholder="Question" />
                        <textarea
                          value={q.answer}
                          onChange={(e) => setQ({ answer: e.target.value })}
                          placeholder="Answer"
                          rows={2}
                          className="w-full rounded-md border border-line bg-surface px-2.5 py-2 text-[13px] outline-none focus-visible:border-primary"
                        />
                      </div>
                    )}
                  />
                </div>
              )}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-md border border-line-soft p-3">
            <MiniStyleRow title="Category bar" value={fq.category_style} onChange={(patch) => onChange({ category_style: { ...fq.category_style, ...patch } })} />
            <MiniStyleRow title="Question" value={fq.question_style} onChange={(patch) => onChange({ question_style: { ...fq.question_style, ...patch } })} />
            <MiniStyleRow title="Answer" value={fq.answer_style} onChange={(patch) => onChange({ answer_style: { ...fq.answer_style, ...patch } })} />
          </div>
        </div>
      );
    }

    case "gallery": {
      const gal = normalizeGalleryData(data);
      return (
        <div className="flex flex-col gap-4">
          <SelectField
            label="Template" value={gal.template}
            onChange={(v) => onChange({ template: v })}
            options={GALLERY_TEMPLATES}
          />

          <TextStyleFields label="Heading (optional)" value={gal.heading} onChange={(patch) => onChange({ heading: { ...gal.heading, ...patch } })} />
          <TextStyleFields label="Subheading (optional)" value={gal.subheading} onChange={(patch) => onChange({ subheading: { ...gal.subheading, ...patch } })} />
          <ButtonStyleFields label="Button (optional)" value={gal.button} onChange={(patch) => onChange({ button: { ...gal.button, ...patch } })} />

          <div className="flex items-center justify-between rounded-md border border-line-soft p-3">
            <div>
              <Label className="block text-[11.5px] text-ink-soft">Auto-slide</Label>
              <p className="text-[11px] text-ink-faint">Off lets visitors drag with the cursor/finger to move between images instead.</p>
            </div>
            <Switch checked={gal.autoslide} onCheckedChange={(v) => onChange({ autoslide: v })} />
          </div>
          {gal.autoslide && (
            <NumberField label="Seconds per slide" compact value={gal.slide_seconds} onChange={(v) => onChange({ slide_seconds: v })} min={1} max={15} suffix="s" />
          )}

          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">Images</Label>
            <RepeatingList
              items={gal.images}
              empty={{ caption: "", author: "" }}
              addLabel="Add image"
              onChange={(images) => onChange({ images })}
              renderRow={(item, setItem) => (
                <div className="flex flex-col gap-2">
                  <ImageField label="Image" imageKey={item.image_key ?? ""} imageUrl={item.image_url} onChange={(k, url) => setItem({ image_key: k, image_url: url })} />
                  <div className="grid grid-cols-2 gap-2">
                    <Input value={item.caption ?? ""} onChange={(e) => setItem({ caption: e.target.value })} placeholder="Caption / title (optional)" />
                    <Input value={item.author ?? ""} onChange={(e) => setItem({ author: e.target.value })} placeholder="Author / handle (optional)" />
                  </div>
                </div>
              )}
            />
          </div>
        </div>
      );
    }

    case "video": {
      const vd = normalizeVideoData(data);
      const sourceHint =
        vd.source_type === "mp4" ? "Upload a file below, or paste a direct video file URL (your own storage/CDN)." :
        vd.source_type === "hls" ? "A live or recorded ABR/HLS stream's .m3u8 manifest URL (e.g. a Wowza-style .../abr_live/ngrp:streamname_all/playlist.m3u8 path)." :
        vd.source_type === "youtube" ? "A normal YouTube link — watch, youtu.be, or shorts all work, not just an /embed/ URL." :
        "Any other embeddable player URL (Vimeo, etc. — must be its \"embed\" link, not a regular watch-page link).";
      // An upload always wins over whatever's in video_url (see
      // resolve_image_urls on the backend — "video_key" present means a
      // fresh "video_url" overwrites it on every read), so typing a URL
      // by hand only actually takes effect once any previous upload's
      // key is cleared here too.
      const setManualUrl = (url: string) => onChange({ video_url: url, video_key: "" });
      return (
        <div className="flex flex-col gap-3">
          <TextStyleFields label="Heading (optional)" value={vd.heading} onChange={(patch) => onChange({ heading: { ...vd.heading, ...patch } })} />
          <TextStyleFields label="Subheading (optional)" value={vd.subheading} onChange={(patch) => onChange({ subheading: { ...vd.subheading, ...patch } })} />
          <ButtonStyleFields label="Button (optional)" value={vd.button} onChange={(patch) => onChange({ button: { ...vd.button, ...patch } })} />
          <SelectField
            label="Layout" value={vd.layout} onChange={(v) => onChange({ layout: v })}
            options={[
              { value: "video-top", label: "Text above video" },
              { value: "video-left", label: "Video left, text right" },
              { value: "video-right", label: "Video right, text left" },
            ]}
          />
          <SelectField
            label="Source type" value={vd.source_type} onChange={(v) => onChange({ source_type: v })}
            options={[
              { value: "mp4", label: "Uploaded / direct video file" },
              { value: "hls", label: "Live / recorded stream (HLS .m3u8)" },
              { value: "youtube", label: "YouTube link" },
              { value: "embed", label: "Other embed link (Vimeo, etc.)" },
            ]}
          />
          {vd.source_type === "mp4" ? (
            <div className="flex flex-col gap-2 rounded-md border border-line-soft p-3">
              <VideoField videoKey={vd.video_key ?? ""} videoUrl={vd.video_url} onChange={(k, url) => onChange({ video_key: k, video_url: url, source_type: "mp4" })} />
              <div className="flex items-center gap-2">
                <div className="h-px flex-1 bg-line-soft" />
                <span className="text-[10.5px] text-ink-faint">or</span>
                <div className="h-px flex-1 bg-line-soft" />
              </div>
              <TextField label="Direct file URL" value={vd.video_key ? "" : vd.video_url} onChange={setManualUrl} placeholder="https://…/video.mp4" />
            </div>
          ) : (
            <div>
              <TextField label="Video URL" value={vd.video_url} onChange={(v) => onChange({ video_url: v })} placeholder={vd.source_type === "youtube" ? "https://www.youtube.com/watch?v=…" : "https://…"} />
              <p className="mt-1 text-[11px] text-ink-faint">{sourceHint}</p>
            </div>
          )}
          {vd.source_type !== "embed" && (
            <>
              <ImageField label="Poster / thumbnail (optional)" imageKey={vd.poster_key ?? ""} imageUrl={vd.poster_url} onChange={(k, url) => onChange({ poster_key: k, poster_url: url })} />
              <div className="flex flex-wrap items-center gap-4 rounded-md border border-line-soft p-3">
                <label className="flex items-center gap-1.5 text-[12px] text-ink-soft">
                  Autoplay <Switch checked={vd.autoplay} onCheckedChange={(v) => onChange({ autoplay: v, muted: v ? true : vd.muted })} />
                </label>
                <label className="flex items-center gap-1.5 text-[12px] text-ink-soft">
                  Muted <Switch checked={vd.autoplay || vd.muted} disabled={vd.autoplay} onCheckedChange={(v) => onChange({ muted: v })} />
                </label>
                <label className="flex items-center gap-1.5 text-[12px] text-ink-soft">
                  Loop <Switch checked={vd.loop} onCheckedChange={(v) => onChange({ loop: v })} />
                </label>
                <label className="flex items-center gap-1.5 text-[12px] text-ink-soft">
                  Show controls <Switch checked={vd.controls} onCheckedChange={(v) => onChange({ controls: v })} />
                </label>
              </div>
              {vd.autoplay && <p className="text-[11px] text-ink-faint">Browsers only allow autoplay when the video is muted, so Muted is locked on while Autoplay is on.</p>}
            </>
          )}
          <ColorField label="Section background" value={vd.background_color ?? "#FFFFFF"} onChange={(v) => onChange({ background_color: v })} />
        </div>
      );
    }

    case "team": {
      const tm = normalizeTeamData(data);
      return (
        <div className="flex flex-col gap-3">
          <TextStyleFields label="Heading (optional)" value={tm.heading} onChange={(patch) => onChange({ heading: { ...tm.heading, ...patch } })} />
          <TextStyleFields label="Subheading (optional)" value={tm.subheading} onChange={(patch) => onChange({ subheading: { ...tm.subheading, ...patch } })} />
          <MiniStyleRow title="Name" value={tm.name_style} onChange={(patch) => onChange({ name_style: { ...tm.name_style, ...patch } })} />
          <MiniStyleRow title="Role" value={tm.role_style} onChange={(patch) => onChange({ role_style: { ...tm.role_style, ...patch } })} />
          <div className="grid grid-cols-3 gap-2">
            <NumberField label="Photo size" compact value={tm.avatar_size} onChange={(v) => onChange({ avatar_size: v })} min={40} max={200} suffix="px" />
            <NumberField label="Card padding" compact value={tm.card_padding} onChange={(v) => onChange({ card_padding: v })} min={0} max={64} suffix="px" />
            <NumberField label="Card min width" compact value={tm.card_min_width} onChange={(v) => onChange({ card_min_width: v })} min={100} max={400} suffix="px" />
          </div>
          <ColorField label="Section background" value={tm.background_color ?? "#FFFFFF"} onChange={(v) => onChange({ background_color: v })} />
          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">Members</Label>
            <RepeatingList
              items={tm.members} empty={{ name: "", role: "" }} addLabel="Add member"
              onChange={(members) => onChange({ members })}
              renderRow={(item, setItem) => (
                <div className="flex flex-col gap-2">
                  <ImageField label="Photo" imageKey={item.photo_key ?? ""} imageUrl={item.photo_url} onChange={(k, url) => setItem({ photo_key: k, photo_url: url })} />
                  <div className="grid grid-cols-2 gap-2">
                    <Input value={item.name} onChange={(e) => setItem({ name: e.target.value })} placeholder="Name" />
                    <Input value={item.role} onChange={(e) => setItem({ role: e.target.value })} placeholder="Role" />
                  </div>
                  <ColorField label="Card accent color" value={item.accent_color ?? "#E8669E"} onChange={(v) => setItem({ accent_color: v })} />
                </div>
              )}
            />
          </div>
        </div>
      );
    }

    case "curriculum": {
      const cur = normalizeCurriculumData(data);
      const alignOptions = [{ value: "left", label: "Left" }, { value: "center", label: "Center" }, { value: "right", label: "Right" }];
      return (
        <div className="flex flex-col gap-4">
          <TextStyleFields label="Heading" value={cur.heading} onChange={(patch) => onChange({ heading: { ...cur.heading, ...patch } })} />
          <TextStyleFields label="Subheading" value={cur.subheading} onChange={(patch) => onChange({ subheading: { ...cur.subheading, ...patch } })} />

          <div className="grid grid-cols-2 gap-3">
            <ColorField label="Section background" value={cur.background_color} onChange={(v) => onChange({ background_color: v })} />
            <ColorField label="Card background" value={cur.card_background_color} onChange={(v) => onChange({ card_background_color: v })} />
            <ColorField label="Card border color" value={cur.card_border_color} onChange={(v) => onChange({ card_border_color: v })} />
          </div>

          <div className="rounded-md border border-line-soft p-3">
            <Label className="mb-2 block text-[11.5px] text-ink-soft">Toggle buttons</Label>
            <div className="grid grid-cols-2 gap-3">
              <SelectField label="Position" value={cur.toggle_align} onChange={(v) => onChange({ toggle_align: v })} options={alignOptions} />
              <NumberField label="Font size" value={cur.toggle_font_size} onChange={(v) => onChange({ toggle_font_size: v })} min={8} max={40} suffix="px" />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <ColorField label="Active background" value={cur.toggle_active_bg_color} onChange={(v) => onChange({ toggle_active_bg_color: v })} />
              <ColorField label="Active text" value={cur.toggle_active_text_color} onChange={(v) => onChange({ toggle_active_text_color: v })} />
              <ColorField label="Inactive background" value={cur.toggle_inactive_bg_color} onChange={(v) => onChange({ toggle_inactive_bg_color: v })} />
              <ColorField label="Inactive text / border" value={cur.toggle_inactive_text_color} onChange={(v) => onChange({ toggle_inactive_text_color: v })} />
            </div>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <ColorField label="Border color (inactive)" value={cur.toggle_border_color} onChange={(v) => onChange({ toggle_border_color: v })} />
              <NumberField label="Shape (corner radius)" value={cur.toggle_radius} onChange={(v) => onChange({ toggle_radius: v })} min={0} max={999} suffix="px" />
              <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ toggle_radius: 999 })}>Pill</Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ toggle_radius: 0 })}>Square</Button>
            </div>
          </div>

          <div className="rounded-md border border-line-soft p-3">
            <Label className="mb-2 block text-[11.5px] text-ink-soft">Steps (each track shows its own 3 steps)</Label>
            <div className="grid grid-cols-2 gap-3">
              <SelectField label="Text alignment" value={cur.steps_align} onChange={(v) => onChange({ steps_align: v })} options={alignOptions} />
              <SelectField label="Number badge alignment" value={cur.number_align} onChange={(v) => onChange({ number_align: v })} options={alignOptions} />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <MiniStyleRow title="Step title" value={cur.step_title_style} onChange={(patch) => onChange({ step_title_style: { ...cur.step_title_style, ...patch } })} />
              <MiniStyleRow title="Step description" value={cur.step_description_style} onChange={(patch) => onChange({ step_description_style: { ...cur.step_description_style, ...patch } })} />
            </div>
          </div>

          <div>
            <Label className="mb-1 block text-[11.5px] text-ink-soft">
              Tracks ({cur.tracks.length}/{CURRICULUM_MAX_TRACKS}) — each is one toggle button, with its own 3 steps
            </Label>
            <RepeatingList
              items={cur.tracks}
              empty={{ label: "", steps: [{ title: "", description: "" }, { title: "", description: "" }, { title: "", description: "" }] }}
              addLabel="Add track" maxItems={CURRICULUM_MAX_TRACKS}
              onChange={(tracks) => onChange({ tracks })}
              renderRow={(track, setTrack) => (
                <div className="flex flex-col gap-2">
                  <Input value={track.label} onChange={(e) => setTrack({ label: e.target.value })} placeholder="Toggle button label — e.g. Physician track" />
                  <RepeatingList
                    items={track.steps}
                    empty={{ title: "", description: "" }}
                    addLabel="Add step"
                    onChange={(steps) => setTrack({ steps })}
                    renderRow={(step, setStep) => (
                      <div className="flex flex-col gap-2">
                        <Input value={step.title} onChange={(e) => setStep({ title: e.target.value })} placeholder="Step title" />
                        <textarea
                          value={step.description}
                          onChange={(e) => setStep({ description: e.target.value })}
                          placeholder="Step description"
                          rows={2}
                          className="w-full rounded-md border border-line bg-surface px-2.5 py-2 text-[13px] outline-none focus-visible:border-primary"
                        />
                        <ColorField label="Number badge color (optional)" value={step.circle_color ?? "#E8972E"} onChange={(v) => setStep({ circle_color: v })} />
                      </div>
                    )}
                  />
                </div>
              )}
            />
          </div>
        </div>
      );
    }
  }
}

// ---------------------------------------------------------------- section card

function SectionCard({ section, domId, isFirst, isLast, onMove }: {
  section: LandingPageSection; domId: string; isFirst: boolean; isLast: boolean; onMove: (dir: -1 | 1) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(section.data);
  const update = useUpdateLandingPageSection();
  const del = useDeleteLandingPageSection();
  const dirty = stableStringify(draft) !== stableStringify(section.data);

  return (
    <div className="rounded-[12px] border border-line bg-surface">
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex flex-col">
            <button type="button" disabled={isFirst} onClick={() => onMove(-1)} className="text-ink-faint hover:text-ink disabled:opacity-30">
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
            <button type="button" disabled={isLast} onClick={() => onMove(1)} className="text-ink-faint hover:text-ink disabled:opacity-30">
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex flex-col">
            <span className="font-head text-[13.5px] text-ink">{SECTION_LABELS[section.type]}</span>
            <span className="text-[10.5px] text-ink-faint" title="This section's id on the public page — e.g. a navbar link to #this-id jumps straight to it">
              #{domId}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={() => { setDraft(section.data); setEditing((v) => !v); }}>
            <Pencil className="h-3.5 w-3.5" /> {editing ? "Close" : "Edit"}
          </Button>
          <Button
            variant="ghost" size="sm"
            onClick={() => { if (confirm(`Remove this ${SECTION_LABELS[section.type]} section?`)) del.mutate(section.id); }}
          >
            <Trash2 className="h-3.5 w-3.5 text-danger" />
          </Button>
        </div>
      </div>

      {editing && (
        <div className="border-t border-line-soft p-4">
          {/* Live, not a mockup — this renders with the exact same component the
           * public page uses (SectionRenderer), so what's edited below is what
           * visitors will see, updated as each field changes. bg-white here
           * matches the public page's own background, so a margin added
           * above/below the section previews the same white gap it'll
           * actually have — not this admin panel's own grayish bg-paper.
           *
           * This whole builder page sits inside a `max-w-3xl` column (see
           * the page's own outer div below), so without the breakout
           * below, every section's preview — a full-bleed Hero banner
           * especially — would always render capped at ~720px wide,
           * never reaching the real screen width however wide the Org
           * Admin's own browser window is. That made responsive testing
           * *in the builder* misleading: resizing the real window did
           * nothing once past ~720px, unlike the actual public page
           * which has no such wrapper. `w-screen` + negative margins
           * breaks the WHOLE card (not just the inner renderer) out of
           * that column — breaking out of just the inner div would still
           * get clipped by this card's own `overflow-hidden` border —
           * so it always spans the true viewport width, matching exactly
           * what a visitor on the public page sees. */}
          <div
            className="mb-4 w-screen overflow-hidden rounded-md border border-line-soft"
            style={{ marginLeft: "calc(50% - 50vw)", marginRight: "calc(50% - 50vw)" }}
          >
            <div className="border-b border-line-soft bg-paper px-3 py-1.5 text-[10.5px] font-medium uppercase tracking-wide text-ink-faint">
              Live preview
            </div>
            <div className="bg-white">
              <SectionRenderer section={{ ...section, data: draft }} />
            </div>
          </div>
          <div className="flex flex-col gap-4">
            <SectionFields type={section.type} data={draft} onChange={(patch) => setDraft({ ...draft, ...patch })} />
            <SpacingSizeFields type={section.type} data={draft} onChange={(patch) => setDraft({ ...draft, ...patch })} />
          </div>
          <div className="mt-4 flex items-center gap-3">
            <Button
              size="sm"
              disabled={!dirty || update.isPending}
              onClick={() => update.mutate({ id: section.id, data: draft }, { onSuccess: () => setEditing(false) })}
            >
              {update.isPending ? "Saving…" : "Save section"}
            </Button>
            {dirty && (
              <button type="button" onClick={() => setDraft(section.data)} className="text-xs text-ink-faint">
                Discard changes
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- page

export default function LandingPageBuilderPage() {
  const { data: builder, isLoading } = useMyLandingPage();
  const { data: org } = useMyOrg();
  const setEnabled = useSetLandingPageEnabled();
  const addSection = useAddLandingPageSection();
  const reorder = useReorderLandingPageSections();
  const [addMenuOpen, setAddMenuOpen] = useState(false);

  if (isLoading || !builder) return <PageLoader />;

  const sections = [...builder.sections].sort((a, b) => a.position - b.position);

  const move = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= sections.length) return;
    const reordered = [...sections];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    reorder.mutate(reordered.map((s) => s.id));
  };

  return (
    <div className="mx-auto max-w-3xl p-6">
      <div className="mb-5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Globe className="h-5 w-5 text-ink-soft" />
          <h1 className="font-head text-lg text-ink">Landing page</h1>
        </div>
        {org && (
          <Link
            href={`/${org.slug}`} target="_blank"
            className="flex items-center gap-1 text-xs font-medium text-primary"
          >
            View public page <ExternalLink className="h-3 w-3" />
          </Link>
        )}
      </div>

      <div className="mb-6 flex items-center justify-between rounded-[12px] border border-line bg-surface p-4">
        <div>
          <div className="text-[13.5px] font-medium text-ink">Show this landing page</div>
          <p className="text-[12px] text-ink-faint">
            {org ? (
              <>
                When on, <code className="rounded bg-line-soft px-1">localhost:3000/{org.slug}</code> shows the page
                built below. When off (or nothing's been built yet), it redirects to the login page instead.
              </>
            ) : (
              "When off (or nothing's been built yet), your org's base URL redirects to the login page instead."
            )}
          </p>
        </div>
        <Switch checked={builder.enabled} onCheckedChange={(v) => setEnabled.mutate(v)} disabled={setEnabled.isPending} />
      </div>

      <div className="flex flex-col gap-3">
        {sections.map((section, i) => (
          <SectionCard
            key={section.id} section={section} domId={sectionDomId(sections, section)}
            isFirst={i === 0} isLast={i === sections.length - 1}
            onMove={(dir) => move(i, dir)}
          />
        ))}
      </div>

      <div className="relative mt-4">
        <Button variant="secondary" onClick={() => setAddMenuOpen((v) => !v)}>
          <Plus className="h-4 w-4" /> Add section
        </Button>
        {addMenuOpen && (
          <div className="absolute left-0 z-10 mt-1 grid w-72 grid-cols-1 gap-0.5 rounded-lg border border-line bg-surface p-1.5 shadow-lg">
            {(Object.keys(SECTION_LABELS) as LandingPageSectionType[]).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => {
                  addSection.mutate({ type, data: DEFAULT_DATA[type] });
                  setAddMenuOpen(false);
                }}
                className="rounded-md px-2.5 py-1.5 text-left text-[13px] text-ink hover:bg-line-soft"
              >
                {SECTION_LABELS[type]}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
