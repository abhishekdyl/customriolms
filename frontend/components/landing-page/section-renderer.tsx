"use client";
/**
 * Renders ONE landing-page section from its stored `data`. Shared by the
 * public /{org_slug} page (app/[org]/page.tsx) and the Org Admin builder's
 * live preview (app/[org]/(dashboard)/landing-page/page.tsx) — same
 * component, so what the Org Admin sees while editing is pixel-for-pixel
 * what visitors see.
 *
 * TextStyle / ButtonStyle / BlockPosition (below) are the shared style
 * primitives: any text element (heading, subheading, a label) is a
 * TextStyle — enable toggle, free text, a real px font size (not a fixed
 * preset), its own color, its own text alignment, bold, italic. A button
 * is a TextStyle plus a link, background color, and a corner radius (0 =
 * square, a large number = pill). A positioned block (currently just
 * hero's text-over-image overlay) is a 9-way preset anchor plus a small
 * pixel nudge in either direction, for "mostly centered but a bit left"
 * kinds of placement.
 *
 * Hero and Feature use all three now; any other section that later needs
 * its own heading or an optional CTA button should reuse the same
 * TextEl/ButtonEl renderers here and the matching TextStyleFields/
 * ButtonStyleFields editors in the builder page, rather than growing a
 * new one-off shape — that's what makes "add a button to this section"
 * a small change instead of a new system each time.
 */
import { Fragment, useEffect, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent, ReactNode, SyntheticEvent } from "react";
import dynamic from "next/dynamic";
import { Mail, Phone, ChevronDown, Menu, X } from "lucide-react";
import type { LandingPageSection } from "@/lib/types";
// Same video player the course module player uses (app/[org]/(learner)/
// learn/courses/[id]/page.tsx) — one consistent playback experience/UI
// everywhere in the app, not a second bespoke one just for this section.
// Video plays an uploaded/direct file; HlsJsVideo and YouTubeVideo are
// the same player's adapters for a live/recorded HLS stream and a plain
// YouTube link respectively — same VideoPlayer/VideoSkin chrome around
// whichever one is actually attached as the section's source. HlsJsVideo
// (hls.js is a genuinely large library) and YouTubeVideo are loaded
// lazily, client-side only, so every OTHER landing-page section (most
// pages won't even have a Video section, let alone an HLS/YouTube one)
// doesn't pay for either in its own first-load JS.
import { Video, VideoPlayer as MediaPlayer, VideoSkin } from "@videojs/react/video";
const HlsJsVideo = dynamic(() => import("@videojs/react/media/hlsjs-video").then((m) => m.HlsJsVideo), { ssr: false });
const YouTubeVideo = dynamic(() => import("@videojs/react/media/youtube-video").then((m) => m.YouTubeVideo), { ssr: false });

function str(data: Record<string, unknown>, key: string): string {
  const v = data[key];
  return typeof v === "string" ? v : "";
}

export interface TextStyle {
  enabled?: boolean;
  text?: string;
  font_size?: number; // px
  color?: string;
  align?: "left" | "center" | "right";
  bold?: boolean;
  italic?: boolean;
  // Heading/subheading can instead be edited as rich text (TinyMCE — see
  // components/landing-page/rich-text-field.tsx) and stored as HTML,
  // inline styles included, rather than the plain `text` + separate
  // font_size/color/align/bold/italic above. When use_html is on, `html`
  // is what actually renders (see TextEl) and the plain-style fields are
  // just whatever this element last had before switching to rich text —
  // kept, not cleared, so flipping use_html back off doesn't lose them.
  use_html?: boolean;
  html?: string;
}
export interface ButtonStyle extends TextStyle {
  url?: string;
  bg_color?: string;
  radius?: number; // px; 999+ reads as a pill
  padding?: "sm" | "md" | "lg" | "xl";
  // An outline/bordered look (e.g. a white/transparent button with just
  // a colored ring) — border_width 0 (the default) renders no border at
  // all, same as before this existed.
  border_color?: string;
  border_width?: number; // px
  // Optional hover swap — e.g. an outline button (white bg, blue text/
  // border) that becomes solid (blue bg, white text) on hover. Left
  // unset, the button looks exactly as it does today with no hover
  // color change at all.
  hover_bg_color?: string;
  hover_color?: string;
  // A small nudge (relative to wherever the button falls in the normal
  // text flow, right after the subheading) — kept for the common case of
  // just pulling it a bit off from there. offset_x/offset_y only move it;
  // they don't apply when follow_text is false below.
  offset_x?: number;
  offset_y?: number;
  // Hero only: when false, the button stops following the heading/
  // subheading block entirely and is placed on its own, anywhere on the
  // banner — its own 9-way anchor + fine nudge (`position`, same shape as
  // the text block's own BlockPosition), rendered as an independent
  // overlay rather than inline after the subheading. This is what actually
  // lets a button sit somewhere the text isn't (e.g. bottom-right while
  // the heading is top-left), which the small in-flow nudge above can't
  // reach on its own.
  follow_text?: boolean;
  position?: BlockPosition;
}
export interface BlockPosition {
  preset?: string; // 9-way grid, e.g. "top-left" / "center-center" / "bottom-right"
  offset_x?: number; // px fine nudge from the preset anchor
  offset_y?: number;
}

/** Every section type's own box — how much air it has around it and how
 * big it's allowed to get. Stored per-section under `data._layout`, read
 * the same way regardless of section type, so these controls (and the
 * builder's matching LayoutFields panel) work identically everywhere
 * instead of being a hero-only or feature-only thing. All values are px;
 * omitted ones fall back to that section's own sensible default (same
 * look as before anything is touched). */
export interface SectionLayout {
  padding_top?: number;
  padding_right?: number;
  padding_bottom?: number;
  padding_left?: number;
  /** Superseded by padding_left/padding_right above (full T/R/B/L control,
   * matching ImageBox below) — kept only so a section saved before those
   * existed still renders with the same horizontal padding it always had;
   * normalizeLayout falls back to this for both sides when the specific
   * one isn't set. Never written by the builder anymore. */
  padding_x?: number;
  margin_top?: number;
  margin_right?: number;
  margin_bottom?: number;
  margin_left?: number;
  max_width?: number; // caps the section's centered content column; 0/unset = that type's default
  min_height?: number;
  max_height?: number; // content is clipped if it doesn't fit — mainly useful for hero's banner
}
export type NormalizedLayout = Required<Pick<SectionLayout,
  "padding_top" | "padding_right" | "padding_bottom" | "padding_left" |
  "margin_top" | "margin_right" | "margin_bottom" | "margin_left" | "max_width"
>> & Pick<SectionLayout, "min_height" | "max_height">;

/** Each section type's own sensible defaults — what it looks like before
 * anyone touches its layout controls. Shared with the builder's generic
 * layout panel so the numbers shown there (and the ones actually
 * rendered here) are always the same ones. Feature's max-width further
 * depends on whether it's side-by-side or stacked; both places compute
 * that the same way rather than hardcoding one value here. */
export const LAYOUT_DEFAULTS: Record<string, { paddingY: number; paddingX: number; maxWidth?: number; minHeight?: number }> = {
  navbar: { paddingY: 16, paddingX: 24 },
  hero: { paddingY: 0, paddingX: 0, minHeight: 420 },
  feature: { paddingY: 64, paddingX: 24, maxWidth: 896 },
  cta: { paddingY: 64, paddingX: 24 },
  stats: { paddingY: 64, paddingX: 24, maxWidth: 896 },
  testimonials: { paddingY: 64, paddingX: 24, maxWidth: 1024 },
  logo_cloud: { paddingY: 56, paddingX: 24, maxWidth: 896 },
  faq: { paddingY: 64, paddingX: 24, maxWidth: 672 },
  gallery: { paddingY: 64, paddingX: 24, maxWidth: 1024 },
  video: { paddingY: 64, paddingX: 24, maxWidth: 768 },
  team: { paddingY: 64, paddingX: 24, maxWidth: 1120 },
  footer: { paddingY: 36, paddingX: 16, maxWidth: 1200 },
  curriculum: { paddingY: 64, paddingX: 24, maxWidth: 1120 },
};

export function normalizeLayout(raw: unknown, defaults: { paddingY: number; paddingX: number; maxWidth?: number; minHeight?: number }): NormalizedLayout {
  const obj = (raw ?? {}) as Record<string, unknown>;
  const num = (key: string): number | undefined => (typeof obj[key] === "number" ? (obj[key] as number) : undefined);
  const legacyX = num("padding_x"); // pre-T/R/B/L sections only — see SectionLayout.padding_x
  return {
    padding_top: num("padding_top") ?? defaults.paddingY,
    padding_bottom: num("padding_bottom") ?? defaults.paddingY,
    padding_left: num("padding_left") ?? legacyX ?? defaults.paddingX,
    padding_right: num("padding_right") ?? legacyX ?? defaults.paddingX,
    margin_top: num("margin_top") ?? 0,
    margin_right: num("margin_right") ?? 0,
    margin_bottom: num("margin_bottom") ?? 0,
    margin_left: num("margin_left") ?? 0,
    max_width: num("max_width") ?? defaults.maxWidth ?? 0,
    min_height: num("min_height") ?? defaults.minHeight,
    max_height: num("max_height"),
  };
}

/** Every uploaded image's own box — independent of the section's outer
 * box above. Padding/margin on each side (not just X/Y, since an image
 * sometimes needs to sit off-center within its slot), plus a width/
 * max-width and height/max-height so the Org Admin can shrink or frame
 * an image instead of it always stretching to fill its container. Stored
 * per-section under `data._image_layout` (one shared box for every image
 * in that section — a gallery's photos, a team's member photos, etc. —
 * rather than one row per image, since in practice they're sized the
 * same way). All values are px; 0/unset means "don't touch" (fit the
 * content exactly as it was before this control existed). */
export interface ImageBox {
  padding_top?: number; padding_right?: number; padding_bottom?: number; padding_left?: number;
  margin_top?: number; margin_right?: number; margin_bottom?: number; margin_left?: number;
  width?: number; min_width?: number;
  height?: number; min_height?: number;
  // max_width/max_height: no longer exposed as their own builder controls
  // (the single-row Width/Min-width/Height/Min-height below replaced
  // them) but still read and applied here so a section saved while they
  // were a real control keeps rendering exactly as it did.
  max_width?: number;
  max_height?: number;
  // Corner radii, CSS border-radius order (top-left, top-right,
  // bottom-right, bottom-left) — 0/unset on a corner leaves it exactly as
  // that image already renders (its own rounded-full/rounded-xl/etc.
  // Tailwind class, if any), same "don't touch" convention as every other
  // field here.
  radius_tl?: number; radius_tr?: number; radius_br?: number; radius_bl?: number;
}
export type NormalizedImageBox = Required<ImageBox>;

/** Every section type that lets the Org Admin upload at least one image —
 * used by the builder to decide whether to show the "Image spacing &
 * size" panel at all. */
export const IMAGE_SECTION_TYPES = new Set([
  "navbar", "hero", "feature", "gallery", "testimonials", "logo_cloud",
]);

export function normalizeImageBox(raw: unknown): NormalizedImageBox {
  const obj = (raw ?? {}) as Record<string, unknown>;
  const num = (key: string): number => (typeof obj[key] === "number" ? (obj[key] as number) : 0);
  return {
    padding_top: num("padding_top"), padding_right: num("padding_right"),
    padding_bottom: num("padding_bottom"), padding_left: num("padding_left"),
    margin_top: num("margin_top"), margin_right: num("margin_right"),
    margin_bottom: num("margin_bottom"), margin_left: num("margin_left"),
    width: num("width"), min_width: num("min_width"), max_width: num("max_width"),
    height: num("height"), min_height: num("min_height"), max_height: num("max_height"),
    radius_tl: num("radius_tl"), radius_tr: num("radius_tr"),
    radius_br: num("radius_br"), radius_bl: num("radius_bl"),
  };
}

/** CSS for an `<img>` (or similar) element from its ImageBox — spread
 * this into the element's own `style`, after any size defaults that
 * section already computes (e.g. Feature's size-preset height), so an
 * explicit value here always wins over that default. */
export function imageBoxStyle(box: NormalizedImageBox): CSSProperties {
  return {
    paddingTop: box.padding_top || undefined, paddingRight: box.padding_right || undefined,
    paddingBottom: box.padding_bottom || undefined, paddingLeft: box.padding_left || undefined,
    marginTop: box.margin_top || undefined, marginRight: box.margin_right || undefined,
    marginBottom: box.margin_bottom || undefined, marginLeft: box.margin_left || undefined,
    width: box.width || undefined, minWidth: box.min_width || undefined,
    // Defaults to 100% (not undefined) so an explicit `width` above still
    // can't force the element wider than its container on a narrow
    // screen — without this, a 500px image the admin sized for desktop
    // renders at exactly 500px on a 360px phone too, causing horizontal
    // scroll. box.max_width, when the admin actually set one, still wins.
    maxWidth: box.max_width || "100%",
    height: box.height || undefined, minHeight: box.min_height || undefined, maxHeight: box.max_height || undefined,
    borderTopLeftRadius: box.radius_tl || undefined, borderTopRightRadius: box.radius_tr || undefined,
    borderBottomRightRadius: box.radius_br || undefined, borderBottomLeftRadius: box.radius_bl || undefined,
  };
}

// Fluid-scaling helpers — shared by every section's padding and text size
// below, so one fix here benefits navbar/hero/footer/feature/stats/team/
// faq/curriculum/gallery/video/testimonials all at once instead of
// needing a per-section pass. Every section currently stores one fixed
// admin-set px number (e.g. "heading = 36px", "padding = 64px") that
// renders IDENTICALLY on a 1920px monitor and a 360px phone — the
// biggest cause of oversized text/padding and horizontal overflow on
// small screens. These wrap that fixed number in a CSS `clamp()` that
// scales it down smoothly as the viewport narrows (between
// FLUID_MIN_VW and FLUID_MAX_VW) and renders it exactly as set on
// anything wider — so nothing changes on desktop, where this was
// already tuned and looking right.
const FLUID_MIN_VW = 360;
const FLUID_MAX_VW = 1280;

/** `desktopPx` on a FLUID_MAX_VW+-wide screen, scaling linearly down to
 * `floorPx` at FLUID_MIN_VW, and staying at `floorPx` below that. Never
 * increases a value that's already small — when `desktopPx <= floorPx`
 * there's nothing to scale, so it returns a plain px string (e.g. a
 * hero section saved with padding_top: 0 still renders at a flat 0px,
 * not clamped up to the floor). */
function responsivePx(desktopPx: number, floorPx: number): string {
  if (desktopPx <= floorPx) return `${desktopPx}px`;
  const slope = (desktopPx - floorPx) / (FLUID_MAX_VW - FLUID_MIN_VW);
  const intercept = floorPx - slope * FLUID_MIN_VW;
  return `clamp(${floorPx}px, calc(${intercept.toFixed(3)}px + ${(slope * 100).toFixed(4)}vw), ${desktopPx}px)`;
}

/** Fluid font size — floors at 58% of the admin-set desktop size (never
 * below 13px, so body/button text stays legible) instead of a flat px
 * number that can overflow or crowd a narrow phone. Lowered from 68% —
 * on a small phone a 68%-floor heading was still too large relative to
 * the viewport (the main reason long Hero headings needed so much
 * vertical room), so text now shrinks noticeably more by the time the
 * screen reaches FLUID_MIN_VW. Used by every TextStyle/MiniTextStyle/
 * ButtonStyle render site. */
export function fluidFontSize(desktopPx: number): string {
  const floor = Math.max(Math.round(desktopPx * 0.58), 13);
  return responsivePx(desktopPx, floor);
}

/** A position nudge (offset_x/offset_y — can be negative, and can be any
 * magnitude an admin dragged a slider to) needs different treatment
 * than padding/font size above: those want a sensible non-zero floor
 * (padding should never hit 0, text should stay legible), but a nudge
 * is a desktop-layout micro-adjustment that should shrink toward
 * nothing as the screen narrows, not plateau at some fixed fraction of
 * itself — a 35%-of-original floor is still "105px" for a 300px nudge,
 * which is most of a 360px phone's entire width and can push a button
 * straight off screen. `min(abs px, vw-equivalent)` scales continuously
 * all the way down (no floor to get stuck at) while never exceeding the
 * original value on anything FLUID_MAX_VW-wide or wider. Used by every
 * section's button nudge (ButtonEl) and Hero's own block-position nudge. */
export function fluidOffset(px: number): string {
  if (!px) return "0px";
  const abs = Math.abs(px);
  const vwFactor = (abs / FLUID_MAX_VW) * 100;
  const scaled = `min(${abs}px, ${vwFactor.toFixed(4)}vw)`;
  return px < 0 ? `calc(-1 * ${scaled})` : scaled;
}

function outerLayoutStyle(layout: NormalizedLayout, backgroundColor?: string): CSSProperties {
  return {
    paddingTop: responsivePx(layout.padding_top, 16), paddingRight: responsivePx(layout.padding_right, 16),
    paddingBottom: responsivePx(layout.padding_bottom, 16), paddingLeft: responsivePx(layout.padding_left, 16),
    marginTop: layout.margin_top || undefined, marginRight: layout.margin_right || undefined,
    marginBottom: layout.margin_bottom || undefined, marginLeft: layout.margin_left || undefined,
    minHeight: layout.min_height || undefined, maxHeight: layout.max_height || undefined,
    overflow: layout.max_height ? "hidden" : undefined,
    backgroundColor,
  };
}

/** Wraps a section's content in its outer box (padding/margin/height,
 * from `layout`) and, when it has a max-width, a centered inner column —
 * the shape nearly every simple section (stats, FAQ, gallery, footer…)
 * already had hand-written with Tailwind utility classes; this is that
 * same shape made adjustable. Hero and Feature have their own bespoke
 * multi-column layouts and apply `layout` themselves instead of using
 * this. */
function Shell({ as, layout, backgroundColor, outerClassName, innerClassName, children }: {
  as: "section" | "nav" | "footer"; layout: NormalizedLayout; backgroundColor?: string;
  outerClassName?: string; innerClassName?: string; children: React.ReactNode;
}) {
  const Tag = as;
  const style = outerLayoutStyle(layout, backgroundColor);
  if (!layout.max_width) {
    // No centered inner column, so there's only one element to put
    // classes on — outerClassName and innerClassName both land here.
    // (Below, with a max-width, they're deliberately split: outerClassName
    // stays on the full-bleed outer element for things like a background
    // tint or border, innerClassName goes on the centered column for the
    // actual content arrangement — flex/grid/gap/text-align — so setting
    // a Content width doesn't silently drop that arrangement.)
    return <Tag className={[outerClassName, innerClassName].filter(Boolean).join(" ")} style={style}>{children}</Tag>;
  }
  return (
    <Tag className={outerClassName} style={style}>
      <div className={`mx-auto ${innerClassName ?? ""}`} style={{ maxWidth: layout.max_width }}>{children}</div>
    </Tag>
  );
}

const PADDING: Record<string, string> = {
  sm: "px-4 py-2", md: "px-5 py-2.5", lg: "px-7 py-3.5", xl: "px-9 py-4",
};
// 9-way block position -> flex alignment + default text-align for its contents.
const POSITION_CLASSES: Record<string, string> = {
  "top-left": "items-start justify-start",
  "top-center": "items-start justify-center",
  "top-right": "items-start justify-end",
  "center-left": "items-center justify-start",
  "center-center": "items-center justify-center",
  "center-right": "items-center justify-end",
  "bottom-left": "items-end justify-start",
  "bottom-center": "items-end justify-center",
  "bottom-right": "items-end justify-end",
};
// Only sets the *default* (inherited) text-align for the group — NOT the
// flex cross-axis alignment. Leaving cross-axis alignment at its default
// (stretch) makes every child (heading/subheading/button) span the full
// width of the group box, which is what makes each element's OWN
// text-align actually move its text: text-align has no visible effect on
// a block that's already exactly as wide as its content (which is what
// items-start/items-center/items-end would do here), only on one that's
// wider than its content.
const H_ALIGN: Record<string, string> = {
  left: "text-left", center: "text-center", right: "text-right",
};

function legacyPresetPx(preset: unknown, pxDefault: number): number | undefined {
  if (typeof preset !== "string") return undefined;
  const scale: Record<string, number> = { sm: 0.72, md: 1, lg: 1.2, xl: 1.5 };
  return Math.round(pxDefault * (scale[preset] ?? 1));
}

/** Reads a TextStyle from whichever shape it's actually stored in: a
 * plain string (oldest), an object with a size PRESET (previous editor),
 * or the current shape with a numeric font_size/align/bold/italic — so
 * older sections keep rendering and editing with their real content
 * instead of needing a backfill. */
export function normalizeTextStyle(raw: unknown, pxDefault: number, colorDefault: string): TextStyle {
  if (typeof raw === "string") {
    return { enabled: true, text: raw, font_size: pxDefault, color: colorDefault };
  }
  const obj = (raw ?? {}) as Record<string, unknown>;
  const align = obj.align === "left" || obj.align === "center" || obj.align === "right" ? obj.align : undefined;
  return {
    enabled: obj.enabled !== false,
    text: typeof obj.text === "string" ? obj.text : "",
    font_size: typeof obj.font_size === "number" ? obj.font_size : (legacyPresetPx(obj.size, pxDefault) ?? pxDefault),
    color: typeof obj.color === "string" ? obj.color : colorDefault,
    align,
    bold: obj.bold === true,
    italic: obj.italic === true,
    use_html: obj.use_html === true,
    html: typeof obj.html === "string" ? obj.html : "",
  };
}

export function normalizeButtonStyle(raw: unknown, pxDefault: number, colorDefault: string): ButtonStyle {
  const base = normalizeTextStyle(raw, pxDefault, colorDefault);
  const obj = (raw ?? {}) as Record<string, unknown>;
  // The previous editor called the button's own text color "text_color";
  // it's "color" here, same as heading/subheading.
  const color = typeof obj.color === "string" ? obj.color : (typeof obj.text_color === "string" ? obj.text_color : colorDefault);
  const padding = obj.padding === "sm" || obj.padding === "lg" || obj.padding === "xl" ? obj.padding : "md";
  return {
    ...base,
    color,
    url: typeof obj.url === "string" ? obj.url : undefined,
    bg_color: typeof obj.bg_color === "string" ? obj.bg_color : "#3D5AFE",
    radius: typeof obj.radius === "number" ? obj.radius : 10,
    padding,
    border_color: typeof obj.border_color === "string" ? obj.border_color : undefined,
    border_width: typeof obj.border_width === "number" ? obj.border_width : 0,
    hover_bg_color: typeof obj.hover_bg_color === "string" ? obj.hover_bg_color : undefined,
    hover_color: typeof obj.hover_color === "string" ? obj.hover_color : undefined,
    offset_x: typeof obj.offset_x === "number" ? obj.offset_x : 0,
    offset_y: typeof obj.offset_y === "number" ? obj.offset_y : 0,
    follow_text: obj.follow_text !== false,
    position: normalizePosition(obj.position),
  };
}

export function normalizePosition(raw: unknown): BlockPosition {
  if (typeof raw === "string") return { preset: raw, offset_x: 0, offset_y: 0 };
  const obj = (raw ?? {}) as Record<string, unknown>;
  return {
    preset: typeof obj.preset === "string" ? obj.preset : "center-center",
    offset_x: typeof obj.offset_x === "number" ? obj.offset_x : 0,
    offset_y: typeof obj.offset_y === "number" ? obj.offset_y : 0,
  };
}

function textElStyle(el: TextStyle): CSSProperties {
  return {
    fontSize: el.font_size ? fluidFontSize(el.font_size) : undefined,
    color: el.color || undefined,
    textAlign: el.align,
    fontWeight: el.bold ? 700 : undefined,
    fontStyle: el.italic ? "italic" : undefined,
  };
}

/** Shared renderer for any heading/subheading-like element — used by
 * Hero and Feature today; reuse this for a new section's own text
 * instead of hand-rolling font-size/color/align/bold/italic again. */
export function TextEl({ el, as, className }: { el: TextStyle; as: "h1" | "h2" | "p"; className?: string }) {
  if (el.enabled === false) return null;
  const style = textElStyle(el);
  if (el.use_html) {
    if (!el.html) return null;
    // A generic div regardless of `as`: TinyMCE's output can include
    // block-level markup (paragraphs, lists) that isn't valid inside an
    // h1 (heading content only allows phrasing content), which would
    // otherwise make the browser silently re-parent it and break
    // hydration. Not re-sanitized here — the backend strips anything
    // outside its tag/attribute allowlist (bleach, in
    // landing_page_service.sanitize_html_fields) on every write, which is
    // the only point that actually needs to be trusted: a section's data
    // can be PATCHed directly through the API, bypassing both this
    // component and the builder's own TinyMCE, so sanitizing again only
    // here (client-side, at render) wouldn't close that gap anyway. Trying
    // to ALSO sanitize here with DOMPurify previously broke Next.js's
    // server render entirely (its Node/jsdom path doesn't bundle under
    // webpack) for no real security benefit over the backend's own pass.
    return <div className={className} style={style} dangerouslySetInnerHTML={{ __html: el.html }} />;
  }
  if (!el.text) return null;
  if (as === "h1") return <h1 className={className} style={style}>{el.text}</h1>;
  if (as === "h2") return <h2 className={className} style={style}>{el.text}</h2>;
  return <p className={className} style={style}>{el.text}</p>;
}

const JUSTIFY: Record<string, string> = { left: "justify-start", center: "justify-center", right: "justify-end" };

/** Shared renderer for an optional CTA button — reuse this (plus
 * ButtonStyleFields in the builder) to add a button to any section;
 * that's the whole mechanism, no per-section button system needed.
 *
 * When the button has no align of its own, it's rendered as a plain
 * inline-block and just follows whatever alignment the surrounding text
 * block already has (an inline-block's own text-align doesn't move
 * itself — only an ancestor's does). Setting an align explicitly wraps
 * it in a flex row with that justify-content, which does move it
 * independently of the heading/subheading — e.g. a left-aligned heading
 * with a centered button. */
export function ButtonEl({ btn, className }: { btn: ButtonStyle; className?: string }) {
  if (btn.enabled === false || !btn.text) return null;
  // Hover is an actual color swap (not just opacity) so an outline
  // button (white bg, colored border/text) can become solid (colored
  // bg, white text) the way a "Login" pill usually does — only kicks in
  // when the admin actually set a hover color; otherwise this behaves
  // exactly like before (static colors, no hover effect).
  const hasHover = !!(btn.hover_bg_color || btn.hover_color);
  // Always called (never conditionally) to keep this a valid hook call
  // regardless of hasHover — just left unused when there's no hover
  // color to switch to.
  const [hovered, setHovered] = useState(false);
  const showHover = hasHover && hovered;
  const anchor = (
    <a
      href={btn.url || "/login"}
      className={`inline-block font-medium transition-colors ${PADDING[btn.padding ?? "md"]}`}
      onMouseEnter={hasHover ? () => setHovered(true) : undefined}
      onMouseLeave={hasHover ? () => setHovered(false) : undefined}
      style={{
        backgroundColor: showHover ? (btn.hover_bg_color ?? btn.bg_color ?? "#3D5AFE") : (btn.bg_color || "#3D5AFE"),
        color: showHover ? (btn.hover_color ?? btn.color ?? "#FFFFFF") : (btn.color || "#FFFFFF"),
        borderRadius: `${btn.radius ?? 10}px`,
        borderWidth: btn.border_width ? `${btn.border_width}px` : undefined,
        borderStyle: btn.border_width ? "solid" : undefined,
        borderColor: btn.border_color || undefined,
        fontSize: btn.font_size ? fluidFontSize(btn.font_size) : undefined,
        fontWeight: btn.bold ? 700 : 500,
        fontStyle: btn.italic ? "italic" : undefined,
      }}
    >
      {btn.text}
    </a>
  );
  // The nudge is its own inline style (not part of the flex/justify
  // choice above) so it works the same way regardless of whether align
  // is set. Scaled via fluidOffset (not a flat px translate) so a nudge
  // tuned on a wide desktop banner doesn't keep pushing the button by
  // the same amount on a narrow phone — where it can shove it half (or
  // fully) off screen.
  const nudgeStyle: CSSProperties | undefined =
    btn.offset_x || btn.offset_y ? { transform: `translate(${fluidOffset(btn.offset_x ?? 0)}, ${fluidOffset(btn.offset_y ?? 0)})` } : undefined;
  if (!btn.align) return <div className={className} style={nudgeStyle}>{anchor}</div>;
  return <div className={`flex ${JUSTIFY[btn.align]} ${className ?? ""}`} style={nudgeStyle}>{anchor}</div>;
}

export interface HeroImage {
  image_key?: string;
  image_url?: string;
  link_url?: string;
  // Optional dedicated crop for narrow screens — when set, this replaces
  // `image_url` below the 620px breakpoint (see HeroCarousel) instead
  // of the browser just squeezing/cropping the desktop image down.
  // Resolved from mobile_image_key to a fresh mobile_image_url on
  // every read the same generic way every other "<field>_key" is (see
  // the backend's resolve_image_urls) — no backend change needed for
  // this field specifically.
  mobile_image_key?: string;
  mobile_image_url?: string;
}

export interface NavbarLink {
  label: string;
  url: string;
  // One level of dropdown sub-links under this link ("Services ▼" style
  // submenu) — a link with children renders with a chevron and opens a
  // panel of its own instead of (or as well as) navigating its own url.
  children?: NavbarLink[];
}
export interface NavbarData {
  logo_image_key?: string;
  logo_image_url?: string;
  links: NavbarLink[];
  // Corner CTA buttons (Login / Sign up, etc.), rendered right after the
  // links, in the same corner — full ButtonStyle each, same as every
  // other section's button, so solid/outline-via-transparent-bg/pill
  // (radius) are all just the normal button controls, not a new system.
  buttons: ButtonStyle[];
  // "logo-left" (default) puts the logo left and links right; "logo-center"
  // stacks the logo centered above a centered link row; "logo-right"
  // mirrors the default with links on the left instead.
  layout?: "logo-left" | "logo-center" | "logo-right";
  logo_size?: number; // px
  link_size?: number; // px
  background_color?: string;
  // One shared resting text color for every link — top-level, dropdown
  // trigger, and every submenu item alike (no separate dropdown-only
  // color to keep in sync with it).
  text_color?: string;
  // Just the submenu panel's own background — it's a floating card over
  // whatever's below it, so it keeps its own background control; its
  // text uses the same text_color as everything else above.
  dropdown_background_color?: string;
  // Hover state — a pill-shaped background AND its own text color,
  // applied together behind a link/dropdown-trigger/submenu-item on
  // hover (both customizable; the text color defaults to the same
  // resting text_color above, so hover is "just a background" out of
  // the box until the Org Admin picks a different hover text color).
  link_hover_background_color?: string;
  link_hover_text_color?: string;
  // The hover highlight's own corner radius — 0 reads as a square/
  // rounded-box look, a large number (999, the default) reads as a
  // full pill, same 0-vs-large-number convention every button's own
  // `radius` already uses elsewhere in this file.
  link_hover_radius?: number; // px
}

/** Legacy sm/md/lg presets (before these were plain px numbers) map to
 * roughly the same sizes they used to render at, so an old navbar keeps
 * its current look instead of jumping to a new default. */
const LEGACY_LOGO_PX: Record<string, number> = { sm: 24, md: 32, lg: 44 };
const LEGACY_LINK_PX: Record<string, number> = { sm: 12, md: 13.5, lg: 16 };

function normalizeNavbarLink(raw: unknown): NavbarLink {
  const obj = (raw ?? {}) as Record<string, unknown>;
  return {
    label: typeof obj.label === "string" ? obj.label : "",
    url: typeof obj.url === "string" ? obj.url : "",
    children: Array.isArray(obj.children) ? (obj.children as unknown[]).map(normalizeNavbarLink) : undefined,
  };
}

/** Same on-the-fly-migration idea as the other normalizers — a navbar
 * saved before layout/color/size controls existed just gets this
 * editor's defaults (logo left, links right, app's own ink/paper
 * colors) rather than needing a backfill; a logo_size/link_size saved
 * as the old sm/md/lg preset is converted to the matching px number. */
export function normalizeNavbarData(data: Record<string, unknown>): Required<Pick<NavbarData,
  "links" | "buttons" | "layout" | "logo_size" | "link_size" | "background_color" | "text_color" |
  "dropdown_background_color" | "link_hover_background_color" | "link_hover_text_color" | "link_hover_radius"
>> & NavbarData {
  const legacyLogoSize = typeof data.logo_size === "string" ? LEGACY_LOGO_PX[data.logo_size] : undefined;
  const legacyLinkSize = typeof data.link_size === "string" ? LEGACY_LINK_PX[data.link_size] : undefined;
  const text_color = typeof data.text_color === "string" ? data.text_color : "#4E4B66";
  return {
    logo_image_key: typeof data.logo_image_key === "string" ? data.logo_image_key : undefined,
    logo_image_url: typeof data.logo_image_url === "string" ? data.logo_image_url : undefined,
    links: Array.isArray(data.links) ? (data.links as unknown[]).map(normalizeNavbarLink) : [],
    buttons: Array.isArray(data.buttons) ? (data.buttons as unknown[]).map((b) => normalizeButtonStyle(b, 14, "#FFFFFF")) : [],
    layout: (data.layout as NavbarData["layout"]) ?? "logo-left",
    logo_size: typeof data.logo_size === "number" ? data.logo_size : (legacyLogoSize ?? 32),
    link_size: typeof data.link_size === "number" ? data.link_size : (legacyLinkSize ?? 13.5),
    background_color: typeof data.background_color === "string" ? data.background_color : "#FFFFFF",
    text_color,
    dropdown_background_color: typeof data.dropdown_background_color === "string" ? data.dropdown_background_color : "#FFFFFF",
    link_hover_background_color: typeof data.link_hover_background_color === "string" ? data.link_hover_background_color : "#F2F2F7",
    link_hover_text_color: typeof data.link_hover_text_color === "string" ? data.link_hover_text_color : text_color,
    link_hover_radius: typeof data.link_hover_radius === "number" ? data.link_hover_radius : 999,
  };
}

export interface FeatureItem {
  title: string;
  description: string;
}
/** Font size + color only — no "text"/"enabled"/align like the full
 * TextStyle above, because a Feature item's own title/description text
 * comes from that item, not from this style. One shared style applies to
 * every item's title (and, separately, every item's description) rather
 * than a style per item, matching how the section's own Image box above
 * is one shared box for every image in it. */
export interface MiniTextStyle { font_size?: number; color?: string; bold?: boolean; }
export type NormalizedMiniTextStyle = Required<MiniTextStyle>;
export function normalizeMiniTextStyle(raw: unknown, defaultSize: number, defaultColor: string, defaultBold = false): NormalizedMiniTextStyle {
  const obj = (raw ?? {}) as Record<string, unknown>;
  return {
    font_size: typeof obj.font_size === "number" ? obj.font_size : defaultSize,
    color: typeof obj.color === "string" ? obj.color : defaultColor,
    bold: typeof obj.bold === "boolean" ? obj.bold : defaultBold,
  };
}
/** The inline style object every MiniTextStyle render site uses — kept in
 * one place so font_size/color/bold are never applied inconsistently
 * (fontWeight left undefined rather than "normal" when not bold, so it
 * doesn't fight a className that already sets a weight, e.g. font-medium). */
export function miniTextStyleCss(s: NormalizedMiniTextStyle): CSSProperties {
  return { fontSize: fluidFontSize(s.font_size), color: s.color, fontWeight: s.bold ? 700 : undefined };
}

export interface FeatureData {
  heading: TextStyle;
  description: TextStyle;
  button: ButtonStyle;
  image_key?: string;
  image_url?: string;
  // "image-left"/"image-right" put the image and the text side by side;
  // "image-top"/"image-bottom" stack them, image above or below the text.
  layout?: "image-left" | "image-right" | "image-top" | "image-bottom";
  image_size?: "sm" | "md" | "lg";
  background_color?: string;
  items: FeatureItem[];
  item_title_style?: MiniTextStyle;
  item_description_style?: MiniTextStyle;
}

const FEATURE_IMAGE_HEIGHT: Record<string, string> = { sm: "240px", md: "320px", lg: "420px" };

/** Same on-the-fly migration as the other normalizers — an older
 * feature section (plain heading/description strings, a single image,
 * no layout choice, no button) gets this editor's defaults rather than
 * a backfill. */
export function normalizeFeatureData(data: Record<string, unknown>): Required<Pick<FeatureData, "layout" | "image_size" | "background_color" | "items">> &
  { item_title_style: NormalizedMiniTextStyle; item_description_style: NormalizedMiniTextStyle } & FeatureData {
  const heading = normalizeTextStyle(data.heading, 36, "#14142B");
  const description = normalizeTextStyle(data.description, 16, "#4E4B66");
  const button = normalizeButtonStyle(data.button, 15, "#FFFFFF");
  return {
    heading, description, button,
    image_key: typeof data.image_key === "string" ? data.image_key : undefined,
    image_url: typeof data.image_url === "string" ? data.image_url : undefined,
    layout: (data.layout as FeatureData["layout"]) ?? "image-top",
    image_size: (data.image_size as FeatureData["image_size"]) ?? "md",
    background_color: typeof data.background_color === "string" ? data.background_color : "#FFFFFF",
    items: Array.isArray(data.items) ? (data.items as FeatureItem[]) : [],
    item_title_style: normalizeMiniTextStyle(data.item_title_style, 15, "#14142B"),
    item_description_style: normalizeMiniTextStyle(data.item_description_style, 13, "#A0A3BD"),
  };
}

/** A CTA banner's heading/subheading/button were, until now, plain
 * strings and two flat button_text/button_url fields — no rich text, no
 * font size/color, no independent button styling, unlike every other
 * section's text. Same normalize-on-read migration as the rest: an old
 * section's plain strings (and legacy button_text/button_url) still read
 * back fine, now as real TextStyle/ButtonStyle data. */
export interface CtaData {
  heading: TextStyle;
  subheading: TextStyle;
  button: ButtonStyle;
}
export function normalizeCtaData(data: Record<string, unknown>): CtaData {
  const legacyButton = data.button ?? (
    typeof data.button_text === "string" || typeof data.button_url === "string"
      ? { text: data.button_text, url: data.button_url }
      : undefined
  );
  return {
    heading: normalizeTextStyle(data.heading, 28, "#14142B"),
    subheading: normalizeTextStyle(data.subheading, 16, "#4E4B66"),
    button: normalizeButtonStyle(legacyButton, 15, "#FFFFFF"),
  };
}

function FeatureSection({ data }: { data: Record<string, unknown> }) {
  const { heading, description, button, image_url, layout, image_size, background_color, items, item_title_style, item_description_style } = normalizeFeatureData(data);
  const sideBySide = layout === "image-left" || layout === "image-right";
  const box = normalizeLayout(data._layout, { ...LAYOUT_DEFAULTS.feature, maxWidth: sideBySide ? 1024 : 896 });
  const style = outerLayoutStyle(box, background_color);

  const imgBox = normalizeImageBox(data._image_layout);
  const image = image_url ? (
    sideBySide ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={image_url} alt="" className="h-full w-full rounded-xl object-cover" style={{ minHeight: FEATURE_IMAGE_HEIGHT[image_size], ...imageBoxStyle(imgBox) }} />
    ) : (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={image_url} alt="" className="mx-auto rounded-xl object-cover" style={{ maxHeight: FEATURE_IMAGE_HEIGHT[image_size], ...imageBoxStyle(imgBox) }} />
    )
  ) : null;

  const text = (
    <div className={`flex flex-col gap-4 ${sideBySide ? "" : "items-center text-center"}`}>
      <TextEl el={heading} as="h2" className="font-head" />
      <TextEl el={description} as="p" />
      <ButtonEl btn={button} className="mt-1" />
      {items.length > 0 && (
        <div className={`grid grid-cols-1 gap-6 ${sideBySide ? "" : "sm:grid-cols-3"}`}>
          {items.map((it, i) => (
            <div key={i}>
              <div className="font-head" style={miniTextStyleCss(item_title_style)}>{it.title}</div>
              <div style={miniTextStyleCss(item_description_style)}>{it.description}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  if (sideBySide) {
    return (
      <section style={style}>
        <div className={`mx-auto grid grid-cols-1 items-center gap-10 sm:grid-cols-2 ${layout === "image-right" ? "sm:[&>*:first-child]:order-2" : ""}`} style={{ maxWidth: box.max_width || undefined }}>
          {image}
          {text}
        </div>
      </section>
    );
  }

  return (
    <section style={style}>
      <div className={`mx-auto flex flex-col items-center gap-6 ${layout === "image-bottom" ? "flex-col-reverse" : ""}`} style={{ maxWidth: box.max_width || undefined }}>
        {image}
        {text}
      </div>
    </section>
  );
}

/** A pill-shaped hover highlight — both a background AND a text color
 * swap together, not just opacity — shared by the top-level link, the
 * dropdown trigger and every submenu item so all three get the same
 * feel. Only actually changes anything on hover when `hoverBg`/
 * `hoverColor` differ from the resting color; with both unset/equal
 * this is just a plain static link, same as before this existed. */
function HoverPill({ href, onClick, color, fontSize, hoverBg, hoverColor, radius, className, style, children }: {
  href?: string; onClick?: () => void; color: string; fontSize?: number; hoverBg?: string; hoverColor?: string;
  radius?: number; className?: string; style?: CSSProperties; children: ReactNode;
}) {
  const [hovered, setHovered] = useState(false);
  const active = hovered && (hoverBg || hoverColor);
  const common = {
    className: `inline-flex items-center gap-1 px-3 py-1.5 transition-colors ${className ?? ""}`,
    style: {
      color: active && hoverColor ? hoverColor : color,
      fontSize: fontSize !== undefined ? fluidFontSize(fontSize) : undefined,
      borderRadius: `${radius ?? 999}px`,
      backgroundColor: active ? hoverBg : undefined, ...style,
    } as CSSProperties,
    onMouseEnter: () => setHovered(true),
    onMouseLeave: () => setHovered(false),
  };
  if (onClick && !href) {
    return <button type="button" onClick={onClick} {...common}>{children}</button>;
  }
  return <a href={href} onClick={onClick} {...common}>{children}</a>;
}

/** One top-level nav link — a plain link, or (when it has children) a
 * click-to-open dropdown with its own background panel (text uses the
 * same text_color as everything else). Click (not hover) so it works
 * the same on touch as with a mouse, same as every other interactive
 * bit in this file. */
function NavLinkItem({ link, textColor, fontSize, dropdownBg, hoverBg, hoverColor, hoverRadius, stacked = false }: {
  link: NavbarLink; textColor: string; fontSize: number;
  dropdownBg: string; hoverBg: string; hoverColor: string; hoverRadius: number;
  // Set inside the mobile hamburger panel: every link/trigger becomes
  // full-width + left-aligned (a bigger, easier touch target than the
  // small centered desktop pill), and a dropdown expands inline —
  // pushing the links below it down, accordion-style — instead of
  // floating as an absolute panel that would otherwise sit on top of
  // (and hide) the rest of the stacked list.
  stacked?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const hasChildren = !!link.children?.length;
  const fullWidth = stacked ? { className: "!justify-start", style: { display: "flex", width: "100%" } as CSSProperties } : {};

  if (!hasChildren) {
    return (
      <HoverPill href={link.url} color={textColor} fontSize={fontSize} hoverBg={hoverBg} hoverColor={hoverColor} radius={hoverRadius} {...fullWidth}>
        {link.label}
      </HoverPill>
    );
  }

  return (
    <div className={stacked ? "w-full" : "relative"}>
      <HoverPill onClick={() => setOpen((v) => !v)} color={textColor} fontSize={fontSize} hoverBg={hoverBg} hoverColor={hoverColor} radius={hoverRadius} {...fullWidth}>
        {link.label}
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? "rotate-180" : ""} ${stacked ? "ml-auto" : ""}`} />
      </HoverPill>
      {open && (
        <div
          className={
            stacked
              ? "mt-1 flex flex-col gap-0.5 rounded-lg border border-line-soft p-1.5"
              : "absolute left-0 top-full z-20 mt-2 min-w-[180px] rounded-lg border border-line-soft p-1.5 shadow-lg"
          }
          style={{ backgroundColor: dropdownBg }}
        >
          {link.children!.map((c, i) => (
            <HoverPill
              key={i} href={c.url} onClick={() => setOpen(false)} color={textColor} hoverBg={hoverBg} hoverColor={hoverColor}
              radius={hoverRadius}
              className="!justify-start !px-3 !py-2 text-sm"
              style={{ display: "flex", width: "100%" }}
            >
              {c.label}
            </HoverPill>
          ))}
        </div>
      )}
    </div>
  );
}

function NavbarSection({ data }: { data: Record<string, unknown> }) {
  const {
    logo_image_url, links, buttons, layout, logo_size, link_size, background_color, text_color,
    dropdown_background_color, link_hover_background_color, link_hover_text_color, link_hover_radius,
  } = normalizeNavbarData(data);
  const box = normalizeLayout(data._layout, LAYOUT_DEFAULTS.navbar);
  const style = {
    ...outerLayoutStyle(box, background_color),
    maxWidth: box.max_width || undefined,
    marginLeft: box.max_width ? "auto" : undefined, marginRight: box.max_width ? "auto" : undefined,
  };
  // Below `md` (768px), the full link row (and corner buttons) collapses
  // behind this hamburger toggle instead of wrapping onto several lines
  // (what `flex-wrap` alone used to do) — nothing above `md` changes.
  const [mobileOpen, setMobileOpen] = useState(false);

  const imgBox = normalizeImageBox(data._image_layout);
  // `object-contain` (not the browser's default `fill`) so the logo keeps
  // its own aspect ratio whenever a width also ends up applied — either
  // from the Image spacing & size panel below, or because `height` alone
  // made a very wide/tall logo file render oddly stretched otherwise.
  // `shrink-0` keeps the flex row from squeezing it smaller than that.
  //
  // imageBoxStyle(imgBox) is spread FIRST, then height/width are set
  // explicitly afterward — imageBoxStyle always returns a height/width
  // key (even `undefined` when the admin hasn't set one), and spreading
  // it last would silently wipe out logo_size with that undefined
  // (that's exactly what made the logo render at its huge native size
  // instead of logo_size — a spread's own `undefined` value still wins
  // over a key set earlier). imgBox.height/width (when the admin *did*
  // set one in the Image spacing & size panel) still take priority over
  // the plain logo_size field.
  const logo = logo_image_url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={logo_image_url} alt="" className="block shrink-0 object-contain"
      style={{ ...imageBoxStyle(imgBox), height: imgBox.height || logo_size, width: imgBox.width || "auto" }}
    />
  ) : <span />;

  const linkRow = (
    <>
      {links.map((l, i) => (
        <NavLinkItem
          key={i} link={l} textColor={text_color} fontSize={link_size}
          dropdownBg={dropdown_background_color} hoverBg={link_hover_background_color} hoverColor={link_hover_text_color}
          hoverRadius={link_hover_radius}
        />
      ))}
      {buttons.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          {buttons.map((b, i) => <ButtonEl key={i} btn={b} />)}
        </div>
      )}
    </>
  );

  const hamburger = (
    <button
      type="button"
      className="inline-flex shrink-0 items-center justify-center rounded-md p-2 md:hidden"
      style={{ color: text_color }}
      onClick={() => setMobileOpen((v) => !v)}
      aria-label={mobileOpen ? "Close menu" : "Open menu"}
      aria-expanded={mobileOpen}
    >
      {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
    </button>
  );

  // The hamburger panel itself — every link full-width/left-aligned
  // (`stacked`) and a dropdown that expands inline rather than floating.
  // Closing on any link click (but not a dropdown trigger, which is a
  // <button> not an <a>) is done with one delegated listener instead of
  // threading an onNavigate callback through every NavLinkItem/HoverPill.
  const mobilePanel = mobileOpen && (
    <div
      className="flex flex-col gap-1 md:hidden"
      style={{ borderTop: `1px solid ${text_color}26`, marginTop: 12, paddingTop: 12 }}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("a")) setMobileOpen(false);
      }}
    >
      {links.map((l, i) => (
        <NavLinkItem
          key={i} link={l} textColor={text_color} fontSize={link_size}
          dropdownBg={dropdown_background_color} hoverBg={link_hover_background_color} hoverColor={link_hover_text_color}
          hoverRadius={link_hover_radius} stacked
        />
      ))}
      {buttons.length > 0 && (
        <div className="flex flex-col items-stretch gap-2 pt-2">
          {buttons.map((b, i) => <ButtonEl key={i} btn={b} className="flex w-full justify-center" />)}
        </div>
      )}
    </div>
  );

  if (layout === "logo-center") {
    return (
      <nav className="border-b border-line-soft" style={style}>
        <div className="flex items-center justify-between gap-3 md:hidden">
          {logo}
          {hamburger}
        </div>
        <div className="hidden md:flex md:flex-col md:items-center md:gap-3">
          {logo}
          <div className="flex flex-wrap items-center gap-6">{linkRow}</div>
        </div>
        {mobilePanel}
      </nav>
    );
  }

  return (
    <nav className="border-b border-line-soft" style={style}>
      <div className={`flex items-center justify-between gap-4 ${layout === "logo-right" ? "flex-row-reverse" : ""}`}>
        {logo}
        <div className="hidden flex-wrap items-center gap-6 md:flex">{linkRow}</div>
        {hamburger}
      </div>
      {mobilePanel}
    </nav>
  );
}

/** A single image acts as a static banner; two or more auto-rotate as a
 * carousel with dot navigation — the Org Admin doesn't pick a mode, it
 * just follows from how many images they uploaded. */
/** `imageBox` lets the Org Admin frame the banner image smaller than the
 * full section (shrink it and give it its own padding/margin) instead of
 * always stretching edge-to-edge — same ImageBox primitive used by every
 * other image-bearing section. When no width/height is set, behaves
 * exactly as before (full-bleed, cropped to cover). */
function HeroCarousel({ images, minHeight, imageBox, autoslide, slideSeconds }: {
  images: HeroImage[]; minHeight: string; imageBox: NormalizedImageBox; autoslide: boolean; slideSeconds: number;
}) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (images.length < 2 || !autoslide) return;
    const id = setInterval(() => setActive((i) => (i + 1) % images.length), Math.max(1, slideSeconds) * 1000);
    return () => clearInterval(id);
  }, [images.length, autoslide, slideSeconds]);

  // Natural aspect ratio (naturalWidth / naturalHeight) of every loaded
  // image, keyed by its own URL — measured once via each <img>'s onLoad.
  // A desktop banner and its dedicated mobile crop are very often a
  // completely different shape on purpose (a wide landscape graphic vs a
  // tall portrait one composed specifically for phones), so a single
  // shared height for both — the old flat min-height clamp — forced
  // whichever shape didn't match that height into a badly zoomed,
  // cropped-from-the-sides `object-fit: cover`. Sizing each layer from
  // its own real ratio instead means the box always matches the image
  // it's actually showing, so nothing needs to crop.
  const [aspectByUrl, setAspectByUrl] = useState<Record<string, number>>({});
  const handleImgLoad = (url: string | undefined) => (e: SyntheticEvent<HTMLImageElement>) => {
    if (!url) return;
    const el = e.currentTarget;
    if (!el.naturalWidth || !el.naturalHeight) return;
    const ratio = el.naturalWidth / el.naturalHeight;
    setAspectByUrl((prev) => (prev[url] === ratio ? prev : { ...prev, [url]: ratio }));
  };

  const hasCustomSize = !!(
    imageBox.width || imageBox.min_width || imageBox.max_width ||
    imageBox.height || imageBox.min_height || imageBox.max_height
  );
  const hasMargins = !!(imageBox.margin_top || imageBox.margin_right || imageBox.margin_bottom || imageBox.margin_left);
  const radiusStyle: CSSProperties = {
    borderTopLeftRadius: imageBox.radius_tl || undefined, borderTopRightRadius: imageBox.radius_tr || undefined,
    borderBottomRightRadius: imageBox.radius_br || undefined, borderBottomLeftRadius: imageBox.radius_bl || undefined,
  };
  const hasRadius = Object.values(radiusStyle).some(Boolean);

  // The common case — no admin-set custom image size, offset margin, or
  // corner radius — lets the banner's own height come from whichever
  // image is actually on screen at the CURRENT breakpoint, not one flat
  // number shared by both. A desktop banner and its dedicated mobile crop
  // are very often a deliberately different shape (wide landscape vs
  // tall portrait), so forcing them both into the same height — the old
  // min-height clamp, built only from the admin's desktop number — badly
  // cropped whichever one didn't match it (this is what was cropping the
  // mobile image top/bottom: its own natural height needed more room
  // than that desktop-derived clamp was giving it).
  //
  // To let the *currently visible* image's aspect ratio drive real
  // layout height all the way up to the Hero section itself (see
  // HeroSection below, which does the matching half of this), every
  // wrapper between the image and the section has to stop being
  // `position: absolute` (which pins both the top and bottom, making
  // height definite and overriding aspect-ratio) and instead sit in
  // normal flow, sized via CSS Grid's single-cell "stack" trick: every
  // candidate layer occupies the same grid cell (gridColumn/gridRow: 1),
  // so they still render stacked on top of each other, but the cell's
  // own height is the max of whichever of them actually contributes a
  // real size — and an element with `display: none` (the breakpoint
  // that ISN'T currently showing) or `position: absolute` (every
  // crossfading-out slide except the active one, kept full-bleed purely
  // so the fade still looks like one box) contributes nothing, leaving
  // only the one real, currently-visible, active image in control.
  //
  // Any of the three explicit overrides above is a deliberate fixed-size
  // admin choice, so that case keeps the old, fully-pinned full-bleed
  // behavor untouched.
  const naturalFlow = !hasCustomSize && !hasMargins && !hasRadius;

  const frameStyle: CSSProperties = naturalFlow
    ? { position: "relative", width: "100%" }
    : {
        position: "absolute",
        top: imageBox.margin_top || 0, right: imageBox.margin_right || 0,
        bottom: imageBox.margin_bottom || 0, left: imageBox.margin_left || 0,
        paddingTop: imageBox.padding_top || undefined, paddingRight: imageBox.padding_right || undefined,
        paddingBottom: imageBox.padding_bottom || undefined, paddingLeft: imageBox.padding_left || undefined,
        display: hasCustomSize ? "flex" : undefined,
        justifyContent: hasCustomSize ? "center" : undefined,
        alignItems: hasCustomSize ? "center" : undefined,
      };
  const boxStyle: CSSProperties = naturalFlow
    ? { position: "relative", display: "grid", width: "100%" }
    : hasCustomSize
      ? {
          position: "relative", overflow: "hidden",
          width: imageBox.width || "100%", minWidth: imageBox.min_width || undefined, maxWidth: imageBox.max_width || undefined,
          height: imageBox.height || "100%", minHeight: imageBox.min_height || undefined, maxHeight: imageBox.max_height || undefined,
          ...radiusStyle,
        }
      // A corner radius needs its own clipping box too (it rounds nothing
      // if the background-image layer inside still covers the full area
      // unclipped), so force the same relative+overflow:hidden frame as
      // the custom-size case even when nothing else calls for it.
      : hasRadius
        ? { position: "relative", overflow: "hidden", width: "100%", height: "100%", ...radiusStyle }
        : { position: "absolute", inset: 0 };

  function layerPositionStyle(ratio: number | undefined, isActive: boolean): CSSProperties {
    if (naturalFlow) {
      // The active slide's currently-visible breakpoint layer is the
      // one real in-flow grid item — its own aspect-ratio height (once
      // measured) is what the grid cell actually sizes to. Every other
      // layer (an inactive/crossfading-out slide) stays absolutely
      // stacked on top purely for the opacity fade; absolutely
      // positioned grid items are excluded from grid sizing entirely
      // per spec, so they can never be what decides the height.
      return isActive
        ? ratio
          ? { position: "relative", width: "100%", aspectRatio: ratio, gridColumn: 1, gridRow: 1 }
          : { position: "relative", width: "100%", minHeight, gridColumn: 1, gridRow: 1 }
        : { position: "absolute", inset: 0, gridColumn: 1, gridRow: 1 };
    }
    // Outside the full-bleed case (admin set a custom size/margin/radius)
    // keep the previous always-pinned behavior unchanged.
    if (ratio) return { position: "absolute", top: 0, left: 0, right: 0, aspectRatio: ratio };
    return { position: "absolute", inset: 0, minHeight: hasCustomSize ? undefined : minHeight };
  }

  return (
    <>
      <div style={frameStyle}>
        <div style={boxStyle}>
          {images.map((img, i) => {
            // Two stacked layers, toggled purely by CSS (min-[...]:
            // breakpoint classes — no JS/matchMedia, so there's no
            // hydration flicker): the mobile crop only actually differs
            // from the desktop one when the admin uploaded one via the
            // "Mobile image" field below; otherwise mobileUrl falls back
            // to the same desktop image_url and nothing changes.
            //
            // NOTE: no "absolute inset-0" utility classes on these two
            // divs any more — layerPositionStyle() supplies `position`
            // inline instead. An inline style only overrides the exact
            // longhand it sets, so a Tailwind `inset-0` class left in
            // className would still leave `bottom:0` in effect and
            // silently defeat aspect-ratio (both top and bottom definite
            // = height definite = aspect-ratio ignored) — hence
            // inline-only here.
            //
            // Each slide is a Fragment, not a real wrapping <div> (except
            // when it needs an <a>, which uses `display: contents` for
            // the same reason) — in `naturalFlow`'s CSS Grid, only DIRECT
            // children get gridColumn/gridRow placement; a real wrapping
            // box here would itself become an unplaced grid item (one
            // per slide, stacking into separate rows instead of
            // overlapping) and bury the actual placement one level too
            // deep to have any effect.
            const isActive = i === active;
            const mobileUrl = img.mobile_image_url || img.image_url;
            const desktopRatio = img.image_url ? aspectByUrl[img.image_url] : undefined;
            const mobileRatio = mobileUrl ? aspectByUrl[mobileUrl] : undefined;
            const layer = (
              <>
                <div
                  className="hidden overflow-hidden min-[620px]:block transition-opacity duration-700"
                  style={{
                    ...layerPositionStyle(desktopRatio, isActive),
                    opacity: isActive ? 1 : 0,
                    pointerEvents: isActive ? "auto" : "none",
                    backgroundColor: img.image_url ? undefined : "#E4E4F0",
                  }}
                >
                  {img.image_url && (
                    <img
                      src={img.image_url} alt="" className="h-full w-full object-cover object-center"
                      onLoad={handleImgLoad(img.image_url)}
                    />
                  )}
                </div>
                <div
                  className="block overflow-hidden min-[620px]:hidden transition-opacity duration-700"
                  style={{
                    ...layerPositionStyle(mobileRatio, isActive),
                    opacity: isActive ? 1 : 0,
                    pointerEvents: isActive ? "auto" : "none",
                    backgroundColor: mobileUrl ? undefined : "#E4E4F0",
                  }}
                >
                  {mobileUrl && (
                    <img
                      src={mobileUrl} alt="" className="h-full w-full object-cover object-center"
                      onLoad={handleImgLoad(mobileUrl)}
                    />
                  )}
                </div>
              </>
            );
            return img.link_url ? (
              <a key={i} href={img.link_url} className="contents" aria-label="Banner link">{layer}</a>
            ) : (
              <Fragment key={i}>{layer}</Fragment>
            );
          })}
        </div>
      </div>
      {images.length > 1 && (
        <div className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 gap-1.5">
          {images.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setActive(i)}
              className={`h-1.5 w-1.5 rounded-full ${i === active ? "bg-white" : "bg-white/40"}`}
              aria-label={`Slide ${i + 1}`}
            />
          ))}
        </div>
      )}
    </>
  );
}

/** Reads a hero section's `data` in whichever shape it's actually stored
 * in and returns the current (images/heading/subheading/button/
 * position/overlay) shape — so a section saved under any earlier editor
 * (plain heading/subheading/button_text/button_url/background_image_key
 * strings, or the size-preset object shape that came right before this
 * one) still renders and edits correctly, with no migration step
 * needed. Used by both the public render and the builder's form/live
 * preview, so they never disagree about what an old section currently
 * looks like. */
export function normalizeHeroData(data: Record<string, unknown>): {
  images: HeroImage[]; heading: TextStyle; subheading: TextStyle; button: ButtonStyle;
  position: BlockPosition; overlay: number; autoslide: boolean; slideSeconds: number;
} {
  let images = Array.isArray(data.images) ? (data.images as HeroImage[]) : [];
  if (images.length === 0 && (data.background_image_key || data.background_image_url)) {
    images = [{
      image_key: typeof data.background_image_key === "string" ? data.background_image_key : undefined,
      image_url: typeof data.background_image_url === "string" ? data.background_image_url : undefined,
    }];
  }
  const heading = normalizeTextStyle(data.heading, 36, "#14142B");
  const subheading = normalizeTextStyle(data.subheading, 16, "#4E4B66");
  // The oldest shape stored the button as flat button_text/button_url
  // strings on the section itself rather than a `button` object.
  const rawButton = data.button ?? (typeof data.button_text === "string" ? { text: data.button_text, url: data.button_url } : undefined);
  const button = normalizeButtonStyle(rawButton, 15, "#FFFFFF");
  const position = normalizePosition(data.position);
  const overlay = typeof data.overlay === "number" ? data.overlay : 30;
  const autoslide = typeof data.autoslide === "boolean" ? data.autoslide : true;
  const slideSeconds = typeof data.slide_seconds === "number" && data.slide_seconds > 0 ? data.slide_seconds : 5;
  return { images, heading, subheading, button, position, overlay, autoslide, slideSeconds };
}

function HeroSection({ data }: { data: Record<string, unknown> }) {
  const { images, heading, subheading, button, position, overlay, autoslide, slideSeconds } = normalizeHeroData(data);
  // Hero's own box: min/max height controls the banner's size directly
  // (max_height crops it — a carousel's images already cover-fill, so
  // cropping just shows less of each); padding/margin add space around
  // the whole banner, outside the image.
  const box = normalizeLayout(data._layout, LAYOUT_DEFAULTS.hero);
  const desktopMinHeight = box.min_height ?? 420;
  // REVERTED: `aspect-ratio` + `max-height` together on a plain <section>
  // turned out to make some browsers shrink the section's own WIDTH
  // (not just its height) to keep the ratio once max-height capped the
  // height — exactly the "banner stops at ~1280px with blank space on
  // the right" bug. `width: "100%"` below pins width down explicitly so
  // there's no ambiguity left for a browser to "solve" by shrinking it.
  //
  // Height is back to a min-height clamp (same 360-1280 range as
  // fluidFontSize, via the shared responsivePx, so the two stay in
  // proportion — this part of the earlier fix was correct and is kept).
  // Floor raised to 340px (was 280px) specifically so the common case —
  // a single-line heading + subheading + button — has enough room to
  // stay fully inside the banner's own colored/image area even on a
  // narrow phone, rather than visibly spilling onto the plain page
  // background below it. overflow stays un-clipped (see below) as a
  // safety net for the uncommon case of an unusually long heading that
  // still doesn't fit.
  const minHeight = responsivePx(desktopMinHeight, Math.min(340, desktopMinHeight));
  const style = {
    ...outerLayoutStyle(box), position: "relative" as const,
    width: "100%" as const,
    maxWidth: box.max_width || undefined,
    marginLeft: box.max_width ? "auto" : undefined, marginRight: box.max_width ? "auto" : undefined,
    // `display: grid` with every stacked layer below placed in the same
    // single cell (gridColumn/gridRow: 1) is what lets the section grow
    // to fit whichever of them actually needs more room — the currently
    // visible image (sized from its own real aspect ratio, see
    // HeroCarousel) and/or the text block (sized from its own content) —
    // instead of a flat minHeight silently cropping whichever one didn't
    // fit it. A plain `position: absolute` layer (the overlay tint, and
    // the independent button-only overlay) is excluded from grid sizing
    // automatically and keeps behaving exactly as before.
    display: "grid" as const,
    // outerLayoutStyle(box) above already set minHeight to box.min_height
    // — a flat, unscaled number (420 by default) — kept here as the
    // section's own overall floor: the final height is
    // max(this minHeight, the image layer's real height, the text
    // layer's real height), resolved by the grid itself.
    minHeight,
    // No unconditional `overflow: hidden` here any more, deliberately —
    // that's what was silently clipping the heading/subheading/button
    // whenever their natural height (at a given font size) ended up
    // taller than this min-height. outerLayoutStyle(box) above already
    // does the right thing here on its own: hidden only when the admin
    // explicitly set a max_height (an intentional "crop the banner"
    // choice, left as-is), undefined (visible) otherwise.
  };
  const imageBox = normalizeImageBox(data._image_layout);
  // Same "no custom size/margin/radius" test HeroCarousel uses — kept in
  // sync with it there, since this decides how the image wrapper below
  // is allowed to size itself (see that component for the full
  // reasoning): naturally, from whichever image is actually showing, in
  // the common case; or old-style fully pinned to the section's own
  // height, when the admin set an explicit override.
  const imageNaturalFlow = images.length > 0 && !(
    imageBox.width || imageBox.min_width || imageBox.max_width ||
    imageBox.height || imageBox.min_height || imageBox.max_height ||
    imageBox.margin_top || imageBox.margin_right || imageBox.margin_bottom || imageBox.margin_left ||
    imageBox.radius_tl || imageBox.radius_tr || imageBox.radius_br || imageBox.radius_bl
  );

  // Heading/subheading/button overlay turned off for Hero for now (per
  // request): the banner's own image already carries whatever text/CTA
  // it needs baked in, and a click-through is handled by each image's
  // own `link_url` instead — see the "Banner image" field in the
  // builder (SectionFields, case "hero"), which no longer exposes these
  // fields either. Hard-disabled here (not just left unrendered because
  // the data happens to be off) so a section saved with an old
  // heading/subheading/button config from before this change doesn't
  // keep showing it with no way to turn it off, now that the builder UI
  // for it is gone. Reverting is a matter of restoring both this and the
  // matching builder fields — the data shape and normalizeHeroData
  // itself are untouched.
  const buttonVisible = false;
  const followText = button.follow_text !== false;
  const hasAnyText = false;

  const preset = position.preset ?? "center-center";
  const hKey = preset.split("-")[1] ?? "center";

  const btnPreset = button.position?.preset ?? "bottom-center";

  return (
    <section style={style}>
      {/* Image/carousel's own clipping box — overflow:hidden lives HERE
         (scoped to just the image), not on the <section> itself, so a
         cover-cropped image still looks clean without risking the text
         overlay below ever getting invisibly cut off.
         In the common case (imageNaturalFlow) this is a normal-flow grid
         item, `alignSelf: "start"` so its own (aspect-ratio-driven)
         height — not a stretched one — is what the section's grid cell
         actually sizes around; otherwise it's pinned exactly as before. */}
      <div
        className="overflow-hidden"
        style={imageNaturalFlow
          ? { position: "relative", width: "100%", gridColumn: 1, gridRow: 1, alignSelf: "start" }
          : { position: "absolute", inset: 0 }}
      >
        {images.length > 0 ? (
          <HeroCarousel images={images} minHeight={minHeight} imageBox={imageBox} autoslide={autoslide} slideSeconds={slideSeconds} />
        ) : (
          <div className="absolute inset-0 bg-line-soft" style={{ minHeight }} />
        )}
      </div>
      {(hasAnyText || (buttonVisible && !followText)) && overlay > 0 && <div className="absolute inset-0 bg-black" style={{ opacity: overlay / 100 }} />}
      {hasAnyText && (
        // IMPORTANT: this wrapper is `relative` (normal document flow), NOT
        // `absolute inset-0` like the image layer above. An absolutely
        // positioned box can never make its own ancestor grow — so when a
        // long heading (or a narrow phone's shrunk-but-still-wrapped text)
        // needed more height than the section's own min-height, it used to
        // just spill silently above/below the section's visible box
        // instead of pushing it taller (the "text goes above the banner"
        // bug). Being in normal flow, this wrapper's own rendered height
        // (floored at `minHeight` via the style below, same as the
        // section's, so short content still looks identical to before)
        // becomes part of the section's natural height — so the section
        // itself grows to fit whatever text actually needs, right
        // alongside the image layer's own (now also real, aspect-ratio-
        // driven) height — the grid cell both sit in resolves to
        // whichever of the two actually needs more room. No more generic
        // floor can ever be "too short" for the real content.
        <div
          className={`relative z-[1] flex w-full flex-col gap-4 ${POSITION_CLASSES[preset] ?? POSITION_CLASSES["center-center"]}`}
          style={{ padding: responsivePx(40, 16), minHeight, gridColumn: 1, gridRow: 1 }}
        >
          <div
            className={`flex max-w-xl flex-col gap-4 ${H_ALIGN[hKey] ?? H_ALIGN.center}`}
            style={{ transform: `translate(${fluidOffset(position.offset_x ?? 0)}, ${fluidOffset(position.offset_y ?? 0)})` }}
          >
            <TextEl el={heading} as="h1" className="font-head" />
            <TextEl el={subheading} as="p" />
            {followText && <ButtonEl btn={button} className="mt-1" />}
          </div>
        </div>
      )}
      {buttonVisible && !followText && (
        <div
          className={`absolute inset-0 z-[2] flex ${POSITION_CLASSES[btnPreset] ?? POSITION_CLASSES["bottom-center"]}`}
          style={{ padding: responsivePx(40, 16) }}
        >
          <div style={{ transform: `translate(${fluidOffset(button.position?.offset_x ?? 0)}, ${fluidOffset(button.position?.offset_y ?? 0)})` }}>
            <ButtonEl btn={button} />
          </div>
        </div>
      )}
    </section>
  );
}

export interface StatItem { value: string; label: string; description?: string; }

/** Stats was the plainest section in the builder — bare label/value pairs
 * in a fixed 2/4-column grid, no heading, no buttons, no color controls.
 * Rebuilt as a "stats band": an optional heading+subheading with up to 3
 * buttons alongside it, then the stat items themselves (3 to 6, always
 * one row — see StatsSection below), all on a card that has its own
 * background separate from the section's own outer background. Buttons
 * are full ButtonStyle objects (reusing the same editor as every other
 * section's button) rather than a bespoke shape. */
export interface StatsData {
  heading: TextStyle;
  subheading: TextStyle;
  items: StatItem[];
  buttons: ButtonStyle[];
  value_style?: MiniTextStyle;
  label_style?: MiniTextStyle;
  description_style?: MiniTextStyle;
  card_background_color?: string;
  background_color?: string;
}
export const STATS_MAX_ITEMS = 6;
export const STATS_MAX_BUTTONS = 3;

export function normalizeStatsData(data: Record<string, unknown>): Required<Pick<StatsData, "items" | "buttons">> &
  { heading: TextStyle; subheading: TextStyle; value_style: NormalizedMiniTextStyle; label_style: NormalizedMiniTextStyle; description_style: NormalizedMiniTextStyle; card_background_color: string; background_color: string } {
  const rawButtons = Array.isArray(data.buttons) ? data.buttons : [];
  return {
    heading: normalizeTextStyle(data.heading, 28, "#14142B"),
    subheading: normalizeTextStyle(data.subheading, 15, "#6E7191"),
    items: (Array.isArray(data.items) ? (data.items as StatItem[]) : []).slice(0, STATS_MAX_ITEMS),
    buttons: rawButtons.slice(0, STATS_MAX_BUTTONS).map((b) => normalizeButtonStyle(b, 14, "#FFFFFF")),
    value_style: normalizeMiniTextStyle(data.value_style, 32, "#14142B"),
    label_style: normalizeMiniTextStyle(data.label_style, 14, "#14142B"),
    description_style: normalizeMiniTextStyle(data.description_style, 12.5, "#6E7191"),
    card_background_color: typeof data.card_background_color === "string" ? data.card_background_color : "#FFFFFF",
    background_color: typeof data.background_color === "string" ? data.background_color : "transparent",
  };
}

/** The stat items always sit in one row, 3 to 6 of them — auto-fit lets
 * the browser decide how many actually fit per the available width
 * (narrower on mobile) without us hand-computing a column count from
 * items.length, while the slice to STATS_MAX_ITEMS above keeps there
 * from ever being more than 6 to lay out in the first place. */
function StatsSection({ data }: { data: Record<string, unknown> }) {
  const st = normalizeStatsData(data);
  const box = normalizeLayout(data._layout, { ...LAYOUT_DEFAULTS.stats, maxWidth: 1100 });
  const hasHeader = (st.heading.enabled !== false && st.heading.text) || (st.subheading.enabled !== false && st.subheading.text) || st.buttons.length > 0;

  return (
    <Shell as="section" layout={box} backgroundColor={st.background_color}>
      <div className="rounded-[28px] p-8 shadow-[0_30px_60px_-30px_rgba(20,20,43,0.25)] sm:p-10" style={{ backgroundColor: st.card_background_color }}>
        {hasHeader && (
          <div className="mb-10 flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            {/* Capped so a long heading/subheading can't crowd the button
             * column down onto its own line — the buttons' own flex-nowrap
             * below keeps them side by side rather than stacking. */}
            <div className="min-w-0 sm:max-w-[80%]">
              <TextEl el={st.heading} as="h2" className="font-head" />
              <TextEl el={st.subheading} as="p" className="mt-2" />
            </div>
            {st.buttons.length > 0 && (
              <div className="flex shrink-0 flex-nowrap items-start gap-3">
                {st.buttons.map((btn, i) => <ButtonEl key={i} btn={btn} />)}
              </div>
            )}
          </div>
        )}
        <div className="grid gap-x-8 gap-y-8" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))" }}>
          {st.items.map((it, i) => (
            <div key={i}>
              <div className="font-head" style={miniTextStyleCss(st.value_style)}>{it.value}</div>
              <div className="mt-2 font-medium" style={miniTextStyleCss(st.label_style)}>{it.label}</div>
              {it.description && (
                <div className="mt-1" style={miniTextStyleCss(st.description_style)}>{it.description}</div>
              )}
            </div>
          ))}
        </div>
      </div>
    </Shell>
  );
}

export interface LogoCloudLogo { image_key?: string; image_url?: string; alt: string; }
// Below this many logos, a static centered row reads fine; at or past it,
// the row would either wrap awkwardly or run too long, so it switches to
// the continuous marquee instead.
export const LOGO_CLOUD_CAROUSEL_THRESHOLD = 6;

// A card's own fill (the mint/lavender/amber/pink boxes in the reference
// layout) is per-card, not shared — each one is its own color, unlike the
// text styles below which apply to every card the same way.
export interface LogoCloudCard {
  avatar_key?: string; avatar_url?: string;
  name: string; role: string;
  background_color?: string;
}

export interface LogoCloudData {
  heading: TextStyle;
  logos: LogoCloudLogo[];
  background_color?: string;
  cards: LogoCloudCard[];
  card_name_style?: MiniTextStyle;
  card_role_style?: MiniTextStyle;
  card_avatar_size?: number; // px — a card's avatar is always square/circular, so one size covers both dimensions
  card_padding?: number; // px, uniform inner padding of each card box
  card_min_width?: number; // px — keeps a card from getting squeezed too narrow when they wrap
}
export function normalizeLogoCloudData(data: Record<string, unknown>): {
  heading: TextStyle; logos: LogoCloudLogo[]; background_color: string;
  cards: LogoCloudCard[]; card_name_style: NormalizedMiniTextStyle; card_role_style: NormalizedMiniTextStyle;
  card_avatar_size: number; card_padding: number; card_min_width: number;
} {
  const num = (key: string, fallback: number): number => (typeof data[key] === "number" ? (data[key] as number) : fallback);
  return {
    heading: normalizeTextStyle(data.heading, 20, "#14142B"),
    logos: Array.isArray(data.logos) ? (data.logos as LogoCloudLogo[]) : [],
    background_color: typeof data.background_color === "string" ? data.background_color : "transparent",
    cards: Array.isArray(data.cards) ? (data.cards as LogoCloudCard[]) : [],
    card_name_style: normalizeMiniTextStyle(data.card_name_style, 13, "#14142B"),
    card_role_style: normalizeMiniTextStyle(data.card_role_style, 11.5, "#6E7191"),
    card_avatar_size: num("card_avatar_size", 40),
    card_padding: num("card_padding", 12),
    card_min_width: num("card_min_width", 200),
  };
}

/** Continuous, no-dots marquee: the logo list is rendered twice back to
 * back in one flex row, and CSS slides the whole row left by exactly one
 * copy's width (translateX(-50%)) on an infinite loop — the instant the
 * first copy has scrolled fully out of view, the second copy is sitting
 * exactly where the first one started, so the loop is seamless with no
 * snap-back and no controls needed. Speed is tied to the logo count (more
 * logos → longer loop) so each logo gets roughly the same time on screen
 * regardless of how many there are. */
function LogoCloudMarquee({ logos, imgBox }: { logos: LogoCloudLogo[]; imgBox: NormalizedImageBox }) {
  const duration = logos.length * 3;
  const fade = "linear-gradient(to right, transparent, black 8%, black 92%, transparent)";
  return (
    <div className="w-full overflow-hidden" style={{ maskImage: fade, WebkitMaskImage: fade }}>
      <div className="flex w-max items-center gap-10" style={{ animation: `landing-marquee ${duration}s linear infinite` }}>
        {[...logos, ...logos].map((l, i) => (
          l.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={i} src={l.image_url} alt={l.alt} className="h-8 shrink-0 opacity-70" style={imageBoxStyle(imgBox)} />
          ) : null
        ))}
      </div>
    </div>
  );
}

export interface FaqQuestion { question: string; answer: string; }
/** A category is its own collapsible bar (a bold uppercase label with a
 * +/− indicator); opening it reveals every question in it at once, each
 * with its answer right below — not a further nested accordion per
 * question, matching the reference layout exactly. */
// background_color is per-category, not shared, so each one can be told
// apart at a glance — same reasoning as a Logo cloud card's own fill.
export interface FaqCategory { title: string; questions: FaqQuestion[]; background_color?: string; }

export interface FaqData {
  heading: TextStyle;
  categories: FaqCategory[];
  category_style?: MiniTextStyle;
  question_style?: MiniTextStyle;
  answer_style?: MiniTextStyle;
}
export function normalizeFaqData(data: Record<string, unknown>): {
  heading: TextStyle; categories: FaqCategory[];
  category_style: NormalizedMiniTextStyle; question_style: NormalizedMiniTextStyle; answer_style: NormalizedMiniTextStyle;
} {
  // An old FAQ section had a flat `items: {question, answer}[]` with no
  // categories at all — migrated into a single untitled category so its
  // questions still show up exactly as before, just inside the new
  // category shell (which renders with no visible bar when its title is
  // empty and it's the only category — see FaqSection).
  const legacyItems = Array.isArray(data.items) ? (data.items as FaqQuestion[]) : null;
  const categories = Array.isArray(data.categories)
    ? (data.categories as FaqCategory[])
    : legacyItems
      ? [{ title: "", questions: legacyItems }]
      : [];
  return {
    heading: normalizeTextStyle(data.heading, 28, "#14142B"),
    categories,
    category_style: normalizeMiniTextStyle(data.category_style, 13, "#14142B", true),
    question_style: normalizeMiniTextStyle(data.question_style, 13.5, "#14142B", true),
    answer_style: normalizeMiniTextStyle(data.answer_style, 13, "#4E4B66"),
  };
}

/** One category's own open/closed state — independent per category, and
 * more than one can be open at once (the reference image shows exactly
 * one open, but nothing forces that). Starts open only for the first
 * category, closed for the rest, so there's always something to see on
 * first load without every answer piling up at once. */
function FaqCategoryBlock({ cat, isFirst, questionStyle, answerStyle, categoryStyle }: {
  cat: FaqCategory; isFirst: boolean;
  questionStyle: NormalizedMiniTextStyle; answerStyle: NormalizedMiniTextStyle; categoryStyle: NormalizedMiniTextStyle;
}) {
  const [open, setOpen] = useState(isFirst);
  return (
    <div className={cat.title ? "overflow-hidden rounded-md border border-line-soft" : ""}>
      {cat.title && (
        <button
          type="button" onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center justify-between px-4 py-3 text-left uppercase tracking-wide"
          style={{ ...miniTextStyleCss(categoryStyle), backgroundColor: cat.background_color || "#EFEFFB" }}
        >
          <span>{cat.title}</span>
          <span aria-hidden>{open ? "−" : "+"}</span>
        </button>
      )}
      {open && (
        <div className="flex flex-col gap-4 px-4 py-4">
          {cat.questions.map((q, i) => (
            <div key={i}>
              <p style={miniTextStyleCss(questionStyle)}>{q.question}</p>
              <p className="mt-1" style={miniTextStyleCss(answerStyle)}>{q.answer}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Curriculum

export type HAlign = "left" | "center" | "right";
const H_ALIGN_VALUES = new Set<HAlign>(["left", "center", "right"]);
function normalizeHAlign(raw: unknown, fallback: HAlign): HAlign {
  return H_ALIGN_VALUES.has(raw as HAlign) ? (raw as HAlign) : fallback;
}
// Cross-axis alignment (which edge each step's own content hugs) + the
// matching text-align (so title/description, as plain blocks narrower
// than the column, actually read as left/center/right rather than just
// sitting flush left regardless of alignment).
const ALIGN_ITEMS_TEXT: Record<HAlign, string> = {
  left: "items-start text-left", center: "items-center text-center", right: "items-end text-right",
};
const ALIGN_JUSTIFY: Record<HAlign, string> = {
  left: "justify-start", center: "justify-center", right: "justify-end",
};

export interface CurriculumStep {
  title: string;
  description: string;
  // Defaults to CURRICULUM_DEFAULT_ACCENTS[index] when unset — same
  // one-color-picked-per-item idea as Team's card accent, rather than
  // forcing the Org Admin to pick a color for every single step.
  circle_color?: string;
}
export interface CurriculumTrack {
  label: string; // the toggle button's own text, e.g. "Physician track"
  steps: CurriculumStep[];
}
export interface CurriculumData {
  heading: TextStyle;
  subheading: TextStyle;
  // 2-3 toggle tracks — the Org Admin picks one at a time on the public
  // page and that track's own 3 steps show; nothing stops 1 or 4+, but
  // the builder caps the add button at 3 (see CURRICULUM_MAX_TRACKS)
  // since that's what this was designed around.
  tracks: CurriculumTrack[];
  toggle_align: HAlign;
  toggle_active_bg_color: string;
  toggle_active_text_color: string;
  toggle_inactive_bg_color: string;
  toggle_inactive_text_color: string;
  toggle_border_color: string;
  toggle_radius: number; // px; 999+ reads as a pill, same convention as every button's own radius
  toggle_font_size: number;
  steps_align: HAlign; // the step title/description's own alignment
  // The number badge's own alignment — independent of steps_align, so
  // e.g. centered step text can still have its badge pushed to the end
  // instead of also centered.
  number_align: HAlign;
  step_title_style: MiniTextStyle;
  step_description_style: MiniTextStyle;
  card_background_color: string;
  card_border_color: string;
  background_color: string;
}

export const CURRICULUM_MAX_TRACKS = 3;
const CURRICULUM_DEFAULT_ACCENTS = ["#E8972E", "#2FB35B", "#2E8FEE"];

function normalizeCurriculumStep(raw: unknown): CurriculumStep {
  const obj = (raw ?? {}) as Record<string, unknown>;
  return {
    title: typeof obj.title === "string" ? obj.title : "",
    description: typeof obj.description === "string" ? obj.description : "",
    circle_color: typeof obj.circle_color === "string" ? obj.circle_color : undefined,
  };
}
function normalizeCurriculumTrack(raw: unknown): CurriculumTrack {
  const obj = (raw ?? {}) as Record<string, unknown>;
  return {
    label: typeof obj.label === "string" ? obj.label : "",
    steps: Array.isArray(obj.steps) ? (obj.steps as unknown[]).map(normalizeCurriculumStep) : [],
  };
}

export function normalizeCurriculumData(data: Record<string, unknown>): Required<Pick<CurriculumData,
  "tracks" | "toggle_align" | "toggle_active_bg_color" | "toggle_active_text_color" | "toggle_inactive_bg_color" |
  "toggle_inactive_text_color" | "toggle_border_color" | "toggle_radius" | "toggle_font_size" | "steps_align" |
  "number_align" | "card_background_color" | "card_border_color" | "background_color"
>> & { heading: TextStyle; subheading: TextStyle; step_title_style: NormalizedMiniTextStyle; step_description_style: NormalizedMiniTextStyle } {
  const steps_align = normalizeHAlign(data.steps_align, "left");
  return {
    heading: normalizeTextStyle(data.heading, 32, "#14142B"),
    subheading: normalizeTextStyle(data.subheading, 16, "#4E4B66"),
    tracks: Array.isArray(data.tracks) ? (data.tracks as unknown[]).map(normalizeCurriculumTrack) : [],
    toggle_align: normalizeHAlign(data.toggle_align, "left"),
    toggle_active_bg_color: typeof data.toggle_active_bg_color === "string" ? data.toggle_active_bg_color : "#152B63",
    toggle_active_text_color: typeof data.toggle_active_text_color === "string" ? data.toggle_active_text_color : "#FFFFFF",
    toggle_inactive_bg_color: typeof data.toggle_inactive_bg_color === "string" ? data.toggle_inactive_bg_color : "#FFFFFF",
    toggle_inactive_text_color: typeof data.toggle_inactive_text_color === "string" ? data.toggle_inactive_text_color : "#152B63",
    toggle_border_color: typeof data.toggle_border_color === "string" ? data.toggle_border_color : "#152B63",
    toggle_radius: typeof data.toggle_radius === "number" ? data.toggle_radius : 999,
    toggle_font_size: typeof data.toggle_font_size === "number" ? data.toggle_font_size : 13.5,
    steps_align,
    // Defaults to following steps_align (so it looks sensible out of
    // the box — left text with a left badge, etc.) until the Org Admin
    // explicitly picks a different one.
    number_align: normalizeHAlign(data.number_align, steps_align),
    step_title_style: normalizeMiniTextStyle(data.step_title_style, 16, "#152B63", true),
    step_description_style: normalizeMiniTextStyle(data.step_description_style, 13.5, "#4E4B66"),
    card_background_color: typeof data.card_background_color === "string" ? data.card_background_color : "#FFFFFF",
    card_border_color: typeof data.card_border_color === "string" ? data.card_border_color : "#E8B64A",
    background_color: typeof data.background_color === "string" ? data.background_color : "#FFFFFF",
  };
}

/** Toggle row picks which track's 3 steps show below it — plain local
 * state (not stored), same as FaqCategoryBlock's own open/closed state
 * above; always starts on the first track. */
function CurriculumSection({ data }: { data: Record<string, unknown> }) {
  const c = normalizeCurriculumData(data);
  const [active, setActive] = useState(0);
  const track = c.tracks[Math.min(active, c.tracks.length - 1)];

  return (
    <div className="flex flex-col gap-5">
      <TextEl el={c.heading} as="h2" className="font-head" />
      <TextEl el={c.subheading} as="p" />
      {(c.tracks.length > 0 || track) && (
        <div className="rounded-xl border p-6 sm:p-8" style={{ backgroundColor: c.card_background_color, borderColor: c.card_border_color }}>
          {c.tracks.length > 0 && (
            <div className={`mb-8 flex flex-wrap gap-3 ${ALIGN_JUSTIFY[c.toggle_align]}`}>
              {c.tracks.map((t, i) => {
                const isActive = i === active;
                return (
                  <button
                    key={i} type="button" onClick={() => setActive(i)}
                    className="font-medium transition-colors"
                    style={{
                      backgroundColor: isActive ? c.toggle_active_bg_color : c.toggle_inactive_bg_color,
                      color: isActive ? c.toggle_active_text_color : c.toggle_inactive_text_color,
                      borderRadius: `${c.toggle_radius}px`,
                      border: `1.5px solid ${isActive ? c.toggle_active_bg_color : c.toggle_border_color}`,
                      fontSize: fluidFontSize(c.toggle_font_size),
                      padding: "10px 20px",
                    }}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          )}
          {track && track.steps.length > 0 && (
            <div className="grid grid-cols-1 gap-8 sm:grid-cols-3">
              {track.steps.map((s, i) => {
                const accent = s.circle_color || CURRICULUM_DEFAULT_ACCENTS[i % CURRICULUM_DEFAULT_ACCENTS.length];
                return (
                  <div key={i} className={`flex flex-col gap-3 ${ALIGN_ITEMS_TEXT[c.steps_align]}`}>
                    <div className={`flex w-full ${ALIGN_JUSTIFY[c.number_align]}`}>
                      <div
                        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-xl font-bold"
                        style={{ backgroundColor: `${accent}22`, color: accent }}
                      >
                        {i + 1}
                      </div>
                    </div>
                    <div className="font-head" style={miniTextStyleCss(c.step_title_style)}>{s.title}</div>
                    {s.description && <div style={miniTextStyleCss(c.step_description_style)}>{s.description}</div>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export type GalleryTemplate = "fanned" | "arc" | "scattered" | "simple";
export const GALLERY_TEMPLATES: { value: GalleryTemplate; label: string }[] = [
  { value: "fanned", label: "Fanned deck — tilted, overlapping stack" },
  { value: "arc", label: "Perspective arc — 3D curved coverflow" },
  { value: "scattered", label: "Scattered collage — heading centered among photos" },
  { value: "simple", label: "Simple row — clean cards with captions" },
];
const GALLERY_TEMPLATE_VALUES = new Set<GalleryTemplate>(["fanned", "arc", "scattered", "simple"]);

export interface GalleryImage {
  image_key?: string; image_url?: string;
  caption?: string; // a title, e.g. "Echoes of tomorrow"
  author?: string;  // "by {author}" / an @-handle badge, depending on the template
}

export interface GalleryData {
  template: GalleryTemplate;
  heading: TextStyle;
  subheading: TextStyle;
  button: ButtonStyle;
  images: GalleryImage[];
  autoslide: boolean;
  slide_seconds: number;
}
export function normalizeGalleryData(data: Record<string, unknown>): GalleryData & { heading: TextStyle; subheading: TextStyle; button: ButtonStyle } {
  return {
    template: GALLERY_TEMPLATE_VALUES.has(data.template as GalleryTemplate) ? (data.template as GalleryTemplate) : "simple",
    heading: normalizeTextStyle(data.heading, 32, "#14142B"),
    subheading: normalizeTextStyle(data.subheading, 15, "#6E7191"),
    button: normalizeButtonStyle(data.button, 14, "#FFFFFF"),
    images: Array.isArray(data.images) ? (data.images as GalleryImage[]) : [],
    autoslide: data.autoslide !== false,
    slide_seconds: typeof data.slide_seconds === "number" ? data.slide_seconds : 3,
  };
}

/** Drives every gallery template the same way regardless of how it looks:
 * an active `index` that either advances on a timer (autoslide on — no
 * dragging, so the two never fight over the same gesture) or moves by
 * dragging with the cursor/finger (autoslide off).
 *
 * `step` is the pixel distance one slide occupies in whichever template is
 * calling this (its own card-width + gap, already scaled to the section's
 * measured width). The drag handlers use it to advance `index` by MORE
 * than one slide during a single continuous drag — every time the total
 * drag distance crosses another whole `step`, the index shifts again and
 * the leftover remainder (always kept within +/- step/2) is what's shown
 * as `dragX`. That's what makes a long drag keep cycling through photo
 * after photo (wrapping with modulo, so it never "runs out") instead of
 * being capped at moving one slide per gesture, and it also keeps the
 * live offset bounded — unlike a raw, unbounded `clientX` delta, which
 * could push a card's transform far enough past the section's edges to
 * force the whole page into horizontal overflow/scroll while dragging. */
function useGallerySlide(count: number, autoslide: boolean, slideSeconds: number, step: number) {
  const [index, setIndex] = useState(0);
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const dragging = useRef(false);
  const startX = useRef(0);
  const baseIndex = useRef(0);
  const stepRef = useRef(step || 1);
  stepRef.current = step || 1;

  useEffect(() => {
    if (!autoslide || count <= 1) return;
    const id = setInterval(() => setIndex((i) => (i + 1) % count), Math.max(1, slideSeconds) * 1000);
    return () => clearInterval(id);
  }, [autoslide, count, slideSeconds]);

  const onPointerDown = (e: ReactPointerEvent) => {
    if (autoslide || count <= 1) return;
    dragging.current = true;
    startX.current = e.clientX;
    baseIndex.current = index;
    setIsDragging(true);
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    e.preventDefault();
  };
  const onPointerMove = (e: ReactPointerEvent) => {
    if (!dragging.current) return;
    e.preventDefault();
    const s = stepRef.current;
    const totalDx = e.clientX - startX.current;
    const stepsMoved = Math.round(totalDx / s);
    const remainder = totalDx - stepsMoved * s;
    setIndex((((baseIndex.current - stepsMoved) % count) + count) % count);
    setDragX(remainder);
  };
  const endDrag = (e?: ReactPointerEvent) => {
    if (!dragging.current) return;
    dragging.current = false;
    setIsDragging(false);
    setDragX(0);
    e?.preventDefault();
  };

  // Clicking a slot (not the one currently centered) brings it to center
  // by shifting the index by that slot's own offset `p`.
  const selectOffset = (p: number) => setIndex((i) => (((i + p) % count) + count) % count);

  return { index, setIndex, selectOffset, dragX, isDragging, dragHandlers: { onPointerDown, onPointerMove, onPointerUp: endDrag, onPointerLeave: endDrag } };
}

/** Measures an element's own rendered width (via ResizeObserver) so a
 * template's card size/spacing can scale with however wide the section
 * actually is, instead of fixed pixel values that look fine at one width
 * and comically narrow or cramped at any other. Starts at a sane fallback
 * so the very first paint (before the observer reports in) isn't
 * degenerate. */
function useContainerWidth(fallback: number) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) setWidth(w);
    });
    ro.observe(el);
    setWidth(el.clientWidth || fallback);
    return () => ro.disconnect();
  }, [fallback]);
  return [ref, width] as const;
}

function GalleryCaption({ im, className, style }: { im: GalleryImage; className?: string; style?: CSSProperties }) {
  if (!im.caption && !im.author) return null;
  return (
    <div className={className} style={style}>
      {im.caption && <div className="font-medium leading-snug">{im.caption}</div>}
      {im.author && <div className="text-[0.85em] opacity-70">by {im.author}</div>}
    </div>
  );
}

/** A fanned, overlapping stack: a fixed set of slots (always an odd
 * count, centered on 0) each get their own rotate/offset/scale/z-index by
 * distance from center, and which photo sits in which slot cycles with
 * `index` — the slots themselves never move, only what's showing in them,
 * which reads as a slide. */
// 5 slots (−2..2) on a wide screen, same as before — but narrowing that
// down below 2 fixed breakpoints (3 slots under 850px, 1 slot under
// 480px) instead of always keeping all 5. Card size already scaled off
// the container's own measured width (see useContainerWidth), but on a
// narrow phone that still meant 5 overlapping cards squeezed into a
// couple hundred px, each shrunk down to barely-legible — fewer, bigger
// slots reads much better at that width than more, smaller ones.
function gallerySlotsForWidth(width: number): number[] {
  if (width < 480) return [0];
  if (width < 850) return [-1, 0, 1];
  return [-2, -1, 0, 1, 2];
}

/** Per-template card-width/step formulas, all driven by the section's own
 * measured width (see useContainerWidth in GallerySection, which owns the
 * single measurement all 4 templates share). Centralized here so
 * GallerySection can compute the matching `step` to hand to
 * useGallerySlide for drag math, without duplicating each formula. */
function fannedSizing(width: number) {
  return { cardWidth: Math.min(220, Math.max(120, width / 5.5)), step: Math.min(180, Math.max(70, width / 7)) };
}
function arcSizing(width: number) {
  return { cardWidth: Math.min(240, Math.max(130, width / 5)), step: Math.min(220, Math.max(90, width / 6)) };
}
function scatteredSizing(width: number) {
  return { cardWidth: Math.min(220, Math.max(120, width / 5.5)), step: Math.min(220, Math.max(90, width / 6)) };
}
function simpleSizing(width: number, imageCount: number, imgBox: NormalizedImageBox) {
  // Same breakpoints as gallerySlotsForWidth above — below 850px/480px
  // the cap drops to 3/1 so each visible card stays a sane size instead
  // of forcing 5 (or however many images exist) into a narrow screen and
  // shrinking every one of them down to near-illegible.
  const maxVisible = width < 480 ? 1 : width < 850 ? 3 : 5;
  const visible = Math.max(1, Math.min(maxVisible, imageCount));
  const gap = 16;
  const cardWidth = width / visible - gap;
  // The image itself is aspect-[4/3] (height = 3/4 of its own width)
  // UNLESS the Org Admin set an explicit height/max-height for gallery
  // images in the "Image spacing & size" panel, which wins the same way
  // imageBoxStyle always lets an explicit value override a computed
  // default. Used below to size the card's own container to match
  // whatever height the image actually renders at — this used to be a
  // flat `h-[240px]`, which only ever matched ONE particular cardWidth;
  // at every other cardWidth (e.g. after the responsive visible-count
  // change above, where fewer visible cards means each is wider →
  // taller) it either cut off the image/caption or left a lot of empty
  // space under a short one.
  const imageHeight = imgBox.height || Math.min(imgBox.max_height || Infinity, (cardWidth * 3) / 4);
  return { cardWidth, step: cardWidth + gap, visible, imageHeight };
}

// Every template's root carries the same drag-safety styling: overflow
// clipped to the section's own box (so a card's transform, or the bounded
// drag remainder, can never push the document wider than the viewport and
// force a horizontal page scroll), touch-action limited to vertical pan
// only (so a horizontal swipe is handled entirely by our own pointer
// handlers instead of also being interpreted by the browser as a native
// scroll), and text selection turned off (dragging across the heading/
// captions shouldn't start selecting text).
const GALLERY_TEMPLATE_STYLE: CSSProperties = { touchAction: "pan-y", userSelect: "none", WebkitUserSelect: "none" };

function GalleryFanned({ images, index, dragX, isDragging, selectOffset, dragHandlers, width }: {
  images: GalleryImage[]; index: number; dragX: number; isDragging: boolean; selectOffset: (p: number) => void; width: number;
} & Pick<ReturnType<typeof useGallerySlide>, "dragHandlers">) {
  const { cardWidth, step } = fannedSizing(width);
  return (
    <div className="relative flex h-[300px] items-center justify-center overflow-hidden" {...dragHandlers} style={{ ...GALLERY_TEMPLATE_STYLE, cursor: images.length > 1 ? "grab" : undefined }}>
      {gallerySlotsForWidth(width).map((p) => {
        const im = images[(((index + p) % images.length) + images.length) % images.length];
        if (!im?.image_url) return null;
        const x = p * step + dragX;
        return (
          <div
            key={p}
            onClick={() => p !== 0 && selectOffset(p)}
            className="absolute overflow-hidden rounded-xl bg-white shadow-xl"
            style={{
              width: cardWidth,
              transform: `translateX(${x}px) rotate(${p * -7}deg) scale(${p === 0 ? 1 : 0.9 - Math.abs(p) * 0.03})`,
              zIndex: 10 - Math.abs(p),
              transition: isDragging ? "none" : "transform 300ms ease",
              cursor: p !== 0 ? "pointer" : images.length > 1 ? "grab" : undefined,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={im.image_url} alt={im.caption ?? ""} className="aspect-[3/4] w-full object-cover" draggable={false} />
            {im.author && (
              <span className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] text-white">@{im.author}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** A 3D perspective coverflow: the active slot sits flat facing forward,
 * others rotate away in Y and push back in Z the further they are from
 * it — same slot/cycling trick as the fanned template above. */
function GalleryArc({ images, index, dragX, isDragging, selectOffset, dragHandlers, width }: {
  images: GalleryImage[]; index: number; dragX: number; isDragging: boolean; selectOffset: (p: number) => void; width: number;
} & Pick<ReturnType<typeof useGallerySlide>, "dragHandlers">) {
  const { cardWidth, step } = arcSizing(width);
  return (
    <div
      className="relative flex h-[280px] items-center justify-center overflow-hidden"
      {...dragHandlers} style={{ ...GALLERY_TEMPLATE_STYLE, perspective: "1200px", cursor: images.length > 1 ? "grab" : undefined }}
    >
      {gallerySlotsForWidth(width).map((p) => {
        const im = images[(((index + p) % images.length) + images.length) % images.length];
        if (!im?.image_url) return null;
        const x = p * step + dragX;
        return (
          <div
            key={p}
            onClick={() => p !== 0 && selectOffset(p)}
            className="absolute overflow-hidden rounded-lg bg-white shadow-xl"
            style={{
              width: cardWidth,
              transform: `translateX(${x}px) translateZ(${-Math.abs(p) * 60}px) rotateY(${p * -20}deg) scale(${1 - Math.abs(p) * 0.06})`,
              zIndex: 10 - Math.abs(p),
              transition: isDragging ? "none" : "transform 300ms ease",
              cursor: p !== 0 ? "pointer" : images.length > 1 ? "grab" : undefined,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={im.image_url} alt={im.caption ?? ""} className="aspect-[4/5] w-full object-cover" draggable={false} />
          </div>
        );
      })}
    </div>
  );
}

/** A loose collage, each photo tilted at its own fixed angle/offset — the
 * slot/cycling trick again, just with irregular slot positions instead of
 * a tidy row or fan. The heading/subheading/button sit above it like
 * every other template (not layered on top of the photos — overlapping
 * real text over 5 photos read as a jumble rather than the clean look the
 * reference image implies, so GallerySection renders them as its usual
 * header instead of this component owning them). */
function GalleryScattered({ images, index, dragX, isDragging, selectOffset, dragHandlers, width }: {
  images: GalleryImage[]; index: number; dragX: number; isDragging: boolean; selectOffset: (p: number) => void; width: number;
} & Pick<ReturnType<typeof useGallerySlide>, "dragHandlers">) {
  const { cardWidth, step } = scatteredSizing(width);
  const slots = gallerySlotsForWidth(width).map((p) => ({ p, x: p * step, y: Math.abs(p) % 2 === 0 ? 40 : -25, rot: p * -5 }));
  return (
    <div className="relative flex h-[320px] items-center justify-center overflow-hidden" {...dragHandlers} style={{ ...GALLERY_TEMPLATE_STYLE, cursor: images.length > 1 ? "grab" : undefined }}>
      {slots.map(({ p, x, y, rot }) => {
        const im = images[(((index + p) % images.length) + images.length) % images.length];
        if (!im?.image_url) return null;
        return (
          <div
            key={p}
            onClick={() => p !== 0 && selectOffset(p)}
            className="absolute overflow-hidden rounded-md bg-white shadow-lg"
            style={{
              width: cardWidth,
              transform: `translate(${x + dragX}px, ${y}px) rotate(${rot}deg)`,
              zIndex: 10 - Math.abs(p),
              transition: isDragging ? "none" : "transform 300ms ease",
              cursor: p !== 0 ? "pointer" : images.length > 1 ? "grab" : undefined,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={im.image_url} alt={im.caption ?? ""} className="aspect-square w-full object-cover" draggable={false} />
            <GalleryCaption im={im} className="bg-white p-2 text-[11px] text-ink" />
          </div>
        );
      })}
    </div>
  );
}

/** A plain, literal sliding track — the most conventional "carousel" of
 * the four — 5 slides visible at a time, shifted by exactly one slide
 * width per step instead of using the slot/cycling trick the other three
 * templates use. Already sized as a % of the track's own width rather
 * than fixed px, so it fills the section edge to edge on its own. */
/** Same slot/cycling mechanics as Fanned/Arc/Scattered above — modulo
 * indexing so dragging past the first or last photo keeps going (there is
 * no "end" to hit, it's just the same photos coming back around) instead
 * of stopping dead — just laid out as a tidy flat row with no rotation,
 * which is this template's whole look. One buffer slot past what's
 * visible on each side means a drag reveals the next photo sliding in
 * smoothly before anything snaps, rather than an edge popping into view. */
function GallerySimple({ images, index, dragX, isDragging, selectOffset, dragHandlers, imgBox, width }: {
  images: GalleryImage[]; index: number; dragX: number; isDragging: boolean; selectOffset: (p: number) => void; imgBox: NormalizedImageBox; width: number;
} & Pick<ReturnType<typeof useGallerySlide>, "dragHandlers">) {
  const { cardWidth, step, visible, imageHeight } = simpleSizing(width, images.length, imgBox);
  const half = Math.floor(visible / 2);
  const slots = Array.from({ length: visible + 2 }, (_, i) => i - half - 1);
  // Caption/author (see GalleryCaption) is short label text by design,
  // not a paragraph, so a flat reserve for up to 2 short lines is enough
  // room for whichever of the cycling photos happens to be showing —
  // and reserving it whether or not THIS particular photo has one keeps
  // every slot (and the container height while dragging between them)
  // the same instead of jumping a few px depending on which cycles in.
  const captionReserve = images.some((im) => im.caption || im.author) ? 44 : 0;
  return (
    <div
      className="relative overflow-x-hidden"
      {...dragHandlers}
      style={{ ...GALLERY_TEMPLATE_STYLE, height: imageHeight + captionReserve, cursor: images.length > 1 ? "grab" : undefined }}
    >
      {slots.map((p) => {
        const im = images[(((index + p) % images.length) + images.length) % images.length];
        if (!im?.image_url) return null;
        const x = width / 2 + p * step - cardWidth / 2 + dragX;
        return (
          <div
            key={p}
            onClick={() => p !== 0 && selectOffset(p)}
            className="absolute top-0"
            style={{ width: cardWidth, transform: `translateX(${x}px)`, transition: isDragging ? "none" : "transform 300ms ease", cursor: p !== 0 ? "pointer" : undefined }}
          >
            <figure>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={im.image_url} alt={im.caption ?? ""} className="aspect-[4/3] w-full rounded-lg object-cover" style={imageBoxStyle(imgBox)} draggable={false} />
              <GalleryCaption im={im} className="mt-1 text-[11.5px] text-ink-faint" />
            </figure>
          </div>
        );
      })}
    </div>
  );
}

function GallerySection({ data, imgBox }: { data: Record<string, unknown>; imgBox: NormalizedImageBox }) {
  const g = normalizeGalleryData(data);
  const validImages = g.images.filter((im): im is GalleryImage & { image_url: string } => !!im.image_url);
  // Measured once here (not per-template) so every template sizes off the
  // exact same number, and so the one `step` below — handed to
  // useGallerySlide for its drag math — always matches what's actually on
  // screen for whichever template is active.
  const [containerRef, width] = useContainerWidth(960);
  const step =
    g.template === "fanned" ? fannedSizing(width).step :
    g.template === "arc" ? arcSizing(width).step :
    g.template === "scattered" ? scatteredSizing(width).step :
    simpleSizing(width, validImages.length, imgBox).step;
  // All 4 templates now cycle through every image via modulo indexing
  // (see the slot comments on each one), so there's no real "end" to
  // reach in either direction — dragging or auto-sliding just keeps
  // coming back around, and a long drag can cycle through several photos
  // in one continuous gesture (see useGallerySlide's `step` doc comment)
  // instead of being capped at one slide per gesture.
  const { index, dragX, isDragging, selectOffset, dragHandlers } = useGallerySlide(validImages.length, g.autoslide, g.slide_seconds, step);
  const hasHeader = (g.heading.enabled !== false && (g.heading.text || g.heading.html)) || (g.subheading.enabled !== false && g.subheading.text) || (g.button.enabled !== false && g.button.text);

  if (!validImages.length) return null;

  const slideProps = { images: validImages, index, dragX, isDragging, selectOffset, dragHandlers, width };

  return (
    <div className="flex flex-col gap-10">
      {hasHeader && (
        <div className="flex flex-col items-center gap-3 text-center">
          <TextEl el={g.heading} as="h2" className="font-head" />
          <TextEl el={g.subheading} as="p" />
          <ButtonEl btn={g.button} />
        </div>
      )}
      {/* overflow-hidden here too (belt-and-braces, each template's own
          root also clips) so the section's own box is always the hard
          outer bound — nothing a template renders can ever widen the
          page itself, which is what let the whole section appear to
          "run off" sideways on a long drag before this fix. */}
      <div ref={containerRef} className="overflow-hidden">
        {g.template === "fanned" && <GalleryFanned {...slideProps} />}
        {g.template === "arc" && <GalleryArc {...slideProps} />}
        {g.template === "scattered" && <GalleryScattered {...slideProps} />}
        {g.template === "simple" && <GallerySimple {...slideProps} imgBox={imgBox} />}
      </div>
    </div>
  );
}

export interface TestimonialItem {
  quote: string; name: string; role: string;
  avatar_key?: string; avatar_url?: string;
}

export interface TestimonialsData {
  items: TestimonialItem[];
  quote_style?: MiniTextStyle;
  name_style?: MiniTextStyle;
  role_style?: MiniTextStyle;
  card_background_color?: string;
  // The section's own outer background — "carousel background" in the Org
  // Admin's words, as distinct from each card's own background above it.
  background_color?: string;
  // "top": quote first, then avatar+name+role below it (today's only
  // layout). "bottom": avatar+name+role first, quote below — for a more
  // conventional "testimonial card" look.
  quote_position?: "top" | "bottom";
}

export function normalizeTestimonialsData(data: Record<string, unknown>): Required<Omit<TestimonialsData, "quote_style" | "name_style" | "role_style">> &
  { quote_style: NormalizedMiniTextStyle; name_style: NormalizedMiniTextStyle; role_style: NormalizedMiniTextStyle } {
  return {
    items: Array.isArray(data.items) ? (data.items as TestimonialItem[]) : [],
    quote_style: normalizeMiniTextStyle(data.quote_style, 13.5, "#4E4B66"),
    name_style: normalizeMiniTextStyle(data.name_style, 12.5, "#14142B"),
    role_style: normalizeMiniTextStyle(data.role_style, 11, "#A0A3BD"),
    card_background_color: typeof data.card_background_color === "string" ? data.card_background_color : "#FFFFFF",
    background_color: typeof data.background_color === "string" ? data.background_color : "#FFFFFF",
    quote_position: data.quote_position === "bottom" ? "bottom" : "top",
  };
}

function TestimonialCard({ it, imgBox, cardBg, quoteStyle, nameStyle, roleStyle, quotePosition }: {
  it: TestimonialItem; imgBox: NormalizedImageBox; cardBg: string;
  quoteStyle: NormalizedMiniTextStyle; nameStyle: NormalizedMiniTextStyle; roleStyle: NormalizedMiniTextStyle;
  quotePosition: "top" | "bottom";
}) {
  const quote = (
    <p style={miniTextStyleCss(quoteStyle)} className={quotePosition === "top" ? "mb-3" : "mt-3"}>
      &quot;{it.quote}&quot;
    </p>
  );
  const person = (
    <div className="flex items-center gap-2">
      {it.avatar_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={it.avatar_url} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" style={imageBoxStyle(imgBox)} />
      )}
      <div>
        <div style={miniTextStyleCss(nameStyle)} className="font-medium">{it.name}</div>
        <div style={miniTextStyleCss(roleStyle)}>{it.role}</div>
      </div>
    </div>
  );
  return (
    <div className="rounded-xl border border-line-soft p-5" style={{ backgroundColor: cardBg }}>
      {quotePosition === "top" ? <>{quote}{person}</> : <>{person}{quote}</>}
    </div>
  );
}

/** Shown instead of the plain grid once there are more than 3
 * testimonials, so the section doesn't just get taller and taller —
 * browse 3 at a time instead. Dot navigation only (no arrow icons),
 * same pattern as Hero's own image carousel above. */
function TestimonialsCarousel({ items, imgBox, cardBg, quoteStyle, nameStyle, roleStyle, quotePosition }: {
  items: TestimonialItem[]; imgBox: NormalizedImageBox; cardBg: string;
  quoteStyle: NormalizedMiniTextStyle; nameStyle: NormalizedMiniTextStyle; roleStyle: NormalizedMiniTextStyle;
  quotePosition: "top" | "bottom";
}) {
  const perPage = 3;
  const pageCount = Math.max(1, Math.ceil(items.length / perPage));
  const [page, setPage] = useState(0);
  const safePage = Math.min(page, pageCount - 1);
  const start = safePage * perPage;
  const visible = items.slice(start, start + perPage);

  return (
    <div>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
        {visible.map((it, i) => (
          <TestimonialCard key={start + i} it={it} imgBox={imgBox} cardBg={cardBg} quoteStyle={quoteStyle} nameStyle={nameStyle} roleStyle={roleStyle} quotePosition={quotePosition} />
        ))}
      </div>
      {pageCount > 1 && (
        <div className="mt-6 flex items-center justify-center gap-4">
          <button type="button" onClick={() => setPage((p) => (p - 1 + pageCount) % pageCount)} className="text-xl leading-none text-ink-faint hover:text-ink" aria-label="Previous testimonials">
            ‹
          </button>
          <div className="flex gap-1.5">
            {Array.from({ length: pageCount }).map((_, i) => (
              <button
                key={i} type="button" onClick={() => setPage(i)}
                className={`h-1.5 w-1.5 rounded-full ${i === safePage ? "bg-primary" : "bg-line-soft"}`}
                aria-label={`Testimonials page ${i + 1}`}
              />
            ))}
          </div>
          <button type="button" onClick={() => setPage((p) => (p + 1) % pageCount)} className="text-xl leading-none text-ink-faint hover:text-ink" aria-label="Next testimonials">
            ›
          </button>
        </div>
      )}
    </div>
  );
}

/** A member's own accent color drives both halves of the card look at
 * once — a light tinted card background AND a solid, full-strength ring
 * behind their photo — rather than asking an Org Admin to pick two
 * colors that have to be kept in visual sync by hand. `hex` must be a
 * plain "#rrggbb" (what ColorField's swatch input produces); anything
 * else (not set, or an already-short/invalid value) falls back to the
 * un-tinted/neutral defaults. */
function teamAccentShades(hex: string | undefined): { tint: string; ring: string } {
  if (hex && /^#[0-9a-fA-F]{6}$/.test(hex)) return { tint: `${hex}22`, ring: hex };
  return { tint: "#F2F2F7", ring: "#D3D5DC" };
}

const TEAM_DEFAULT_ACCENTS = ["#E8669E", "#4C7EF3", "#1FBE8C", "#F3A23E", "#8A8FA3"];

export interface TeamMember {
  photo_key?: string;
  photo_url?: string;
  name: string;
  role: string;
  accent_color?: string;
}

export interface TeamData {
  heading: TextStyle;
  subheading: TextStyle;
  members: TeamMember[];
  name_style: NormalizedMiniTextStyle;
  role_style: NormalizedMiniTextStyle;
  avatar_size: number;
  card_padding: number;
  card_min_width: number;
  background_color?: string;
}

export function normalizeTeamData(data: Record<string, unknown>): TeamData {
  const rawMembers = Array.isArray(data.members) ? (data.members as Record<string, unknown>[]) : [];
  return {
    heading: normalizeTextStyle(data.heading, 32, "#14142B"),
    subheading: normalizeTextStyle(data.subheading, 15, "#6E7191"),
    members: rawMembers.map((m, i) => ({
      photo_key: typeof m.photo_key === "string" ? m.photo_key : undefined,
      // Legacy data only ever had "photo_url" (no upload, just a URL) —
      // still read directly here since there's no "photo_key" sibling
      // to resolve it from.
      photo_url: typeof m.photo_url === "string" ? m.photo_url : undefined,
      name: typeof m.name === "string" ? m.name : "",
      role: typeof m.role === "string" ? m.role : "",
      accent_color: typeof m.accent_color === "string" ? m.accent_color : TEAM_DEFAULT_ACCENTS[i % TEAM_DEFAULT_ACCENTS.length],
    })),
    name_style: normalizeMiniTextStyle(data.name_style, 15, "#14142B", true),
    role_style: normalizeMiniTextStyle(data.role_style, 12.5, "#6E7191"),
    avatar_size: typeof data.avatar_size === "number" ? data.avatar_size : 80,
    card_padding: typeof data.card_padding === "number" ? data.card_padding : 24,
    card_min_width: typeof data.card_min_width === "number" ? data.card_min_width : 180,
    background_color: typeof data.background_color === "string" ? data.background_color : undefined,
  };
}

function TeamCard({ m, nameStyle, roleStyle, avatarSize, cardPadding, cardMinWidth }: {
  m: TeamMember; nameStyle: NormalizedMiniTextStyle; roleStyle: NormalizedMiniTextStyle;
  avatarSize: number; cardPadding: number; cardMinWidth: number;
}) {
  const { tint, ring } = teamAccentShades(m.accent_color);
  const ringSize = avatarSize + 16;
  const gapBelowRing = 16;
  return (
    <div
      className="relative flex flex-1 flex-col items-center rounded-2xl text-center"
      style={{ backgroundColor: tint, minWidth: cardMinWidth, paddingLeft: cardPadding, paddingRight: cardPadding, paddingBottom: cardPadding, paddingTop: ringSize / 2 + gapBelowRing }}
    >
      {/* Positioned so it's centered ON the card's own top edge — half
          the ring sits above the card, half inside it — rather than
          flush with or fully inside the top edge. */}
      <div
        className="absolute left-1/2 flex shrink-0 -translate-x-1/2 items-center justify-center rounded-full"
        style={{ top: -ringSize / 2, width: ringSize, height: ringSize, backgroundColor: ring }}
      >
        <div className="flex items-center justify-center rounded-full bg-white p-1">
          {m.photo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={m.photo_url} alt="" className="rounded-full object-cover" style={{ width: avatarSize, height: avatarSize }} />
          ) : (
            <div className="rounded-full bg-paper" style={{ width: avatarSize, height: avatarSize }} />
          )}
        </div>
      </div>
      <div style={miniTextStyleCss(nameStyle)}>{m.name}</div>
      <div style={miniTextStyleCss(roleStyle)}>{m.role}</div>
    </div>
  );
}

function TeamSection({ data }: { data: Record<string, unknown> }) {
  const t = normalizeTeamData(data);
  const hasHeader = (t.heading.enabled !== false && (t.heading.text || t.heading.html)) || (t.subheading.enabled !== false && t.subheading.text);
  const validMembers = t.members.filter((m) => m.name || m.photo_url);
  // The ring is deliberately raised half above each card's own top edge
  // (see TeamCard) — which means, unlike a normal in-flow element, it
  // does NOT push the cards row itself down to make room. Without this,
  // that protruding half just ate into whatever gap sat above the row,
  // straight into the subheading's text. So the row gets its own
  // explicit top margin sized to that protrusion, on top of (not
  // instead of) the normal header-to-row gap.
  const ringSize = t.avatar_size + 16;
  return (
    <div className="flex flex-col items-center gap-6">
      {hasHeader && (
        <div className="flex max-w-2xl flex-col items-center gap-3 text-center">
          <TextEl el={t.heading} as="h2" className="font-head" />
          <TextEl el={t.subheading} as="p" />
        </div>
      )}
      {validMembers.length > 0 && (
        <div className="flex flex-wrap justify-center gap-6" style={{ marginTop: ringSize / 2 }}>
          {validMembers.map((m, i) => (
            <TeamCard key={i} m={m} nameStyle={t.name_style} roleStyle={t.role_style} avatarSize={t.avatar_size} cardPadding={t.card_padding} cardMinWidth={t.card_min_width} />
          ))}
        </div>
      )}
    </div>
  );
}

export type VideoSourceType = "mp4" | "hls" | "youtube" | "embed";
const VIDEO_SOURCE_TYPES = new Set<VideoSourceType>(["mp4", "hls", "youtube", "embed"]);
// "video-left"/"video-right" put the video and the text side by side,
// same idea (and same look) as Feature's "image-left"/"image-right" —
// "video-top" stacks the heading/subheading/button above the video.
export type VideoLayout = "video-top" | "video-left" | "video-right";

export interface VideoData {
  heading: TextStyle;
  subheading: TextStyle;
  button: ButtonStyle;
  layout: VideoLayout;
  source_type: VideoSourceType;
  video_key?: string;
  video_url: string;
  poster_key?: string;
  poster_url?: string;
  autoplay: boolean;
  muted: boolean;
  loop: boolean;
  controls: boolean;
  background_color?: string;
}

/** Guesses a source type from the URL itself, for data saved before
 * `source_type` existed (just a plain `video_url`, always rendered as an
 * iframe — fine for a YouTube embed link, but it silently broke for a
 * direct .mp4 file, a live ABR/HLS stream, or a plain (non-/embed/)
 * YouTube link, none of which play correctly inside a bare iframe) and
 * as a sane default while an Org Admin is still typing a URL in and
 * hasn't touched the Source type field yet. An explicit `source_type` in
 * the stored data always wins — this guess is only ever a fallback. */
function guessVideoSourceType(url: string): VideoSourceType {
  if (/\.m3u8(\?|#|$)/i.test(url)) return "hls";
  if (/(^|\.)youtube\.com|youtu\.be/i.test(url)) return "youtube";
  if (/\.mp4(\?|#|$)/i.test(url)) return "mp4";
  return "embed";
}

export function normalizeVideoData(data: Record<string, unknown>): VideoData {
  const url = typeof data.video_url === "string" ? data.video_url : "";
  return {
    heading: normalizeTextStyle(data.heading, 28, "#14142B"),
    subheading: normalizeTextStyle(data.subheading, 15, "#6E7191"),
    button: normalizeButtonStyle(data.button, 15, "#FFFFFF"),
    layout: data.layout === "video-left" || data.layout === "video-right" ? data.layout : "video-top",
    source_type: VIDEO_SOURCE_TYPES.has(data.source_type as VideoSourceType) ? (data.source_type as VideoSourceType) : guessVideoSourceType(url),
    video_key: typeof data.video_key === "string" ? data.video_key : undefined,
    video_url: url,
    poster_key: typeof data.poster_key === "string" ? data.poster_key : undefined,
    poster_url: typeof data.poster_url === "string" ? data.poster_url : undefined,
    autoplay: data.autoplay === true,
    muted: data.autoplay === true ? true : data.muted !== false,
    loop: data.loop === true,
    controls: data.controls !== false,
    background_color: typeof data.background_color === "string" ? data.background_color : undefined,
  };
}

/** Plays whichever of the 4 source types the Org Admin picked, inside
 * the exact same VideoPlayer/VideoSkin chrome the course module player
 * uses (app/[org]/(learner)/learn/courses/[id]/page.tsx) — so a visitor
 * sees the same controls/skin here as a learner does inside a course:
 * - "mp4" — Video (a plain <video>), for an uploaded or directly-linked
 *   file.
 * - "hls" — HlsJsVideo, for a live or recorded ABR/adaptive stream (an
 *   .m3u8 manifest — what a Wowza/wsc-style CDN path like
 *   ".../abr_live/ngrp:streamname_all/playlist.m3u8" serves). Picks
 *   native HLS where the browser has it (Safari/iOS) and hls.js
 *   everywhere else, same as the course player's own video handling.
 * - "youtube" — YouTubeVideo, for a plain YouTube link (a normal
 *   watch/share/shorts URL, not just an /embed/ one).
 * - "embed" — a bare iframe (unchanged from before), for any other
 *   embeddable player URL (Vimeo, etc.) that isn't one of the above. */
function VideoMedia({ v }: { v: VideoData }) {
  if (!v.video_url) return null;
  const muted = v.autoplay || v.muted;

  if (v.source_type === "embed") {
    return (
      <div className="aspect-video w-full overflow-hidden rounded-xl border border-line-soft bg-black">
        <iframe src={v.video_url} className="h-full w-full" allowFullScreen />
      </div>
    );
  }

  return (
    <MediaPlayer title={v.heading.text || "Video"}>
      <VideoSkin className="w-full overflow-hidden rounded-xl bg-ink" style={{ aspectRatio: "16 / 9" }}>
        {v.source_type === "youtube" && (
          <YouTubeVideo src={v.video_url} autoPlay={v.autoplay} muted={muted} loop={v.loop} controls={v.controls} poster={v.poster_url} />
        )}
        {v.source_type === "hls" && (
          <HlsJsVideo
            src={v.video_url} autoPlay={v.autoplay} muted={muted} loop={v.loop} controls={v.controls}
            poster={v.poster_url} playsInline className="h-full w-full object-cover"
          />
        )}
        {v.source_type === "mp4" && (
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <Video
            src={v.video_url} autoPlay={v.autoplay} muted={muted} loop={v.loop} controls={v.controls}
            poster={v.poster_url} playsInline className="h-full w-full object-cover"
          />
        )}
      </VideoSkin>
    </MediaPlayer>
  );
}

function VideoSection({ data }: { data: Record<string, unknown> }) {
  const v = normalizeVideoData(data);
  const sideBySide = v.layout === "video-left" || v.layout === "video-right";
  const hasHeader = (v.heading.enabled !== false && (v.heading.text || v.heading.html)) || (v.subheading.enabled !== false && v.subheading.text) || (v.button.enabled !== false && v.button.text);

  const player = <VideoMedia v={v} />;
  const text = hasHeader ? (
    <div className={`flex flex-col gap-3 ${sideBySide ? "" : "items-center text-center"}`}>
      <TextEl el={v.heading} as="h2" className="font-head" />
      <TextEl el={v.subheading} as="p" />
      <ButtonEl btn={v.button} className="mt-1" />
    </div>
  ) : null;

  if (sideBySide) {
    return (
      <div className={`grid grid-cols-1 items-center gap-10 sm:grid-cols-2 ${v.layout === "video-right" ? "sm:[&>*:first-child]:order-2" : ""}`}>
        {player}
        {text}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-6">
      {text}
      {player}
    </div>
  );
}

export type FooterTemplate = "simple" | "centered" | "columns";
const FOOTER_TEMPLATE_VALUES = new Set<FooterTemplate>(["simple", "centered", "columns"]);
// "simple" is intentionally no longer offered as a choice here (more
// templates will be added over time instead) — it's kept out of this
// list only, not out of FOOTER_TEMPLATE_VALUES/normalizeFooterData/the
// render switch below, so any section that was already saved with
// template: "simple" keeps rendering exactly as before.
export const FOOTER_TEMPLATES: { value: FooterTemplate; label: string }[] = [
  { value: "centered", label: "Centered — logo, brand strip, scroll-to-top bar" },
  { value: "columns", label: "Columns — multi-column links, contact & sponsors" },
];

export interface FooterLink { label: string; url: string }
export interface FooterLogo { image_key?: string; image_url?: string; alt?: string }
export type FooterColumnKind = "links" | "contact" | "logo";
const FOOTER_COLUMN_KIND_VALUES = new Set<FooterColumnKind>(["links", "contact", "logo"]);
export interface FooterColumn {
  heading: string;
  kind: FooterColumnKind;
  links: FooterLink[]; // kind: "links"
  email?: string; phone?: string; // kind: "contact"
  logo_key?: string; logo_url?: string; // kind: "logo"
}

export interface FooterData {
  template: FooterTemplate;
  background_color: string;
  heading_style: NormalizedMiniTextStyle; // column headings ("Quick Links"), scroll-to-top bar's text
  text_style: NormalizedMiniTextStyle; // tagline/body copy
  link_style: NormalizedMiniTextStyle; // every clickable link, in every template
  contact_style: NormalizedMiniTextStyle; // a "contact"-kind column's email/phone ("support mail")

  // "simple"
  text: string;
  links: FooterLink[];
  simple_logo_key?: string;
  simple_logo_url?: string;
  simple_logo_size: number;

  // "centered"
  show_scroll_top: boolean;
  scroll_top_text: string;
  scroll_top_background_color: string;
  center_logo_key?: string;
  center_logo_url?: string;
  center_logo_size: number;
  brand_logos: FooterLogo[];
  brand_logos_size: number;

  // "columns"
  brand_logo_key?: string;
  brand_logo_url?: string;
  brand_logo_size: number;
  tagline: string;
  tagline_logos: FooterLogo[];
  tagline_logos_size: number;
  columns: FooterColumn[];
  column_logo_size: number; // a "logo"-kind column's own image

  // shared bottom bar — "centered" and "columns" both end on a
  // copyright-left / sponsor-badge-right row (see both reference
  // screenshots); "simple" has its own single copyright line instead
  // (the `text` field above), so this is only read for those two.
  copyright: string;
  sponsor_label: string;
  sponsor_logo_key?: string;
  sponsor_logo_url?: string;
  sponsor_logo_size: number;
}

function normalizeFooterLink(raw: unknown): FooterLink {
  const obj = (raw ?? {}) as Record<string, unknown>;
  return { label: typeof obj.label === "string" ? obj.label : "", url: typeof obj.url === "string" ? obj.url : "" };
}
function normalizeFooterLogo(raw: unknown): FooterLogo {
  const obj = (raw ?? {}) as Record<string, unknown>;
  return {
    image_key: typeof obj.image_key === "string" ? obj.image_key : undefined,
    image_url: typeof obj.image_url === "string" ? obj.image_url : undefined,
    alt: typeof obj.alt === "string" ? obj.alt : "",
  };
}

export function normalizeFooterData(data: Record<string, unknown>): FooterData {
  const template: FooterTemplate = FOOTER_TEMPLATE_VALUES.has(data.template as FooterTemplate) ? (data.template as FooterTemplate) : "centered";
  const rawColumns = Array.isArray(data.columns) ? (data.columns as Record<string, unknown>[]) : [];
  return {
    template,
    // Only used as a default while nothing's been explicitly chosen yet
    // (an admin picking a different template later keeps whatever
    // color they already set) — "simple" keeps the old plain-white
    // look, "centered"/"columns" default to the dark navy both
    // reference images use.
    background_color: typeof data.background_color === "string" ? data.background_color : (template === "simple" ? "#FFFFFF" : "#152B63"),
    heading_style: normalizeMiniTextStyle(data.heading_style, 13.5, "#FFFFFF", true),
    text_style: normalizeMiniTextStyle(data.text_style, 13, "#C7D0E8"),
    link_style: normalizeMiniTextStyle(data.link_style, 13, "#C7D0E8"),
    contact_style: normalizeMiniTextStyle(data.contact_style, 13, "#C7D0E8"),

    text: typeof data.text === "string" ? data.text : "",
    links: Array.isArray(data.links) ? (data.links as unknown[]).map(normalizeFooterLink) : [],
    simple_logo_key: typeof data.simple_logo_key === "string" ? data.simple_logo_key : undefined,
    simple_logo_url: typeof data.simple_logo_url === "string" ? data.simple_logo_url : undefined,
    simple_logo_size: typeof data.simple_logo_size === "number" ? data.simple_logo_size : 32,

    show_scroll_top: data.show_scroll_top !== false,
    scroll_top_text: typeof data.scroll_top_text === "string" ? data.scroll_top_text : "Click to go to top",
    scroll_top_background_color: typeof data.scroll_top_background_color === "string" ? data.scroll_top_background_color : "#163A8F",
    center_logo_key: typeof data.center_logo_key === "string" ? data.center_logo_key : undefined,
    center_logo_url: typeof data.center_logo_url === "string" ? data.center_logo_url : undefined,
    center_logo_size: typeof data.center_logo_size === "number" ? data.center_logo_size : 48,
    brand_logos: Array.isArray(data.brand_logos) ? (data.brand_logos as unknown[]).map(normalizeFooterLogo) : [],
    brand_logos_size: typeof data.brand_logos_size === "number" ? data.brand_logos_size : 36,

    brand_logo_key: typeof data.brand_logo_key === "string" ? data.brand_logo_key : undefined,
    brand_logo_url: typeof data.brand_logo_url === "string" ? data.brand_logo_url : undefined,
    brand_logo_size: typeof data.brand_logo_size === "number" ? data.brand_logo_size : 36,
    tagline: typeof data.tagline === "string" ? data.tagline : "",
    tagline_logos: Array.isArray(data.tagline_logos) ? (data.tagline_logos as unknown[]).map(normalizeFooterLogo) : [],
    tagline_logos_size: typeof data.tagline_logos_size === "number" ? data.tagline_logos_size : 28,
    columns: rawColumns.map((c) => ({
      heading: typeof c.heading === "string" ? c.heading : "",
      kind: FOOTER_COLUMN_KIND_VALUES.has(c.kind as FooterColumnKind) ? (c.kind as FooterColumnKind) : "links",
      links: Array.isArray(c.links) ? (c.links as unknown[]).map(normalizeFooterLink) : [],
      email: typeof c.email === "string" ? c.email : "",
      phone: typeof c.phone === "string" ? c.phone : "",
      logo_key: typeof c.logo_key === "string" ? c.logo_key : undefined,
      logo_url: typeof c.logo_url === "string" ? c.logo_url : undefined,
    })),
    column_logo_size: typeof data.column_logo_size === "number" ? data.column_logo_size : 40,

    copyright: typeof data.copyright === "string" ? data.copyright : "",
    sponsor_label: typeof data.sponsor_label === "string" ? data.sponsor_label : "",
    sponsor_logo_key: typeof data.sponsor_logo_key === "string" ? data.sponsor_logo_key : undefined,
    sponsor_logo_url: typeof data.sponsor_logo_url === "string" ? data.sponsor_logo_url : undefined,
    sponsor_logo_size: typeof data.sponsor_logo_size === "number" ? data.sponsor_logo_size : 20,
  };
}

/** `justify-around` (not `justify-center`) so logos stay evenly spread
 * across the full row width whatever the count — 2 logos sit a third
 * apart each rather than huddled together in the middle, and that stays
 * true as more are added, rather than the row just growing from the
 * center outward. */
function FooterLogoRow({ logos, height, justify = "around" }: { logos: FooterLogo[]; height: number; justify?: "around" | "start" }) {
  const valid = logos.filter((l): l is FooterLogo & { image_url: string } => !!l.image_url);
  if (!valid.length) return null;
  return (
    <div className={`flex w-full flex-wrap items-center gap-x-8 gap-y-4 ${justify === "start" ? "justify-start" : "justify-around"}`}>
      {valid.map((l, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={i} src={l.image_url} alt={l.alt ?? ""} style={{ height }} className="object-contain opacity-90" />
      ))}
    </div>
  );
}

/** The bright full-bleed strip above everything else in the "centered"
 * template (see the reference screenshot) — rendered OUTSIDE the
 * Shell/maxWidth content column deliberately, as a sibling full-width
 * bar, not squeezed into the same centered content width as the rest
 * of the footer. Clicking it just scrolls the page back to top. */
function FooterScrollTopBar({ f }: { f: FooterData }) {
  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      className="block w-full py-3 text-center"
      style={{ backgroundColor: f.scroll_top_background_color, ...miniTextStyleCss(f.heading_style) }}
    >
      {f.scroll_top_text}
    </button>
  );
}

function FooterBottomBar({ f }: { f: FooterData; }) {
  const hasSponsor = !!(f.sponsor_logo_url || f.sponsor_label);
  if (!f.copyright && !hasSponsor) return null;
  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-3 border-t pt-5" style={{ borderColor: `${f.text_style.color}26` }}>
      <span style={miniTextStyleCss(f.text_style)}>{f.copyright}</span>
      {hasSponsor && (
        <div className="flex items-center gap-2">
          {f.sponsor_label && <span style={miniTextStyleCss(f.text_style)}>{f.sponsor_label}</span>}
          {f.sponsor_logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={f.sponsor_logo_url} alt="" style={{ height: f.sponsor_logo_size }} className="object-contain" />
          )}
        </div>
      )}
    </div>
  );
}

function FooterSimple({ f }: { f: FooterData }) {
  return (
    <div className="flex w-full flex-col items-center gap-5 text-center">
      {f.simple_logo_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={f.simple_logo_url} alt="" style={{ height: f.simple_logo_size }} className="object-contain" />
      )}
      {f.links.length > 0 && (
        <div className="flex flex-wrap justify-center gap-x-6 gap-y-2">
          {f.links.map((l, i) => (
            <a key={i} href={l.url} style={miniTextStyleCss(f.link_style)} className="transition-opacity hover:opacity-70">{l.label}</a>
          ))}
        </div>
      )}
      {(f.links.length > 0 || f.text) && <div className="h-px w-24" style={{ backgroundColor: `${f.text_style.color}33` }} />}
      {f.text && <p style={miniTextStyleCss(f.text_style)}>{f.text}</p>}
      {/* Same "Powered by"/sponsor-badge pattern as the other two
          templates, so it's available everywhere, not just centered/
          columns. */}
      <FooterBottomBar f={f} />
    </div>
  );
}

function FooterCentered({ f }: { f: FooterData }) {
  return (
    <div className="flex w-full flex-col items-center gap-8 text-center">
      {f.center_logo_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={f.center_logo_url} alt="" style={{ height: f.center_logo_size }} className="object-contain" />
      )}
      <FooterLogoRow logos={f.brand_logos} height={f.brand_logos_size} />
      <FooterBottomBar f={f} />
    </div>
  );
}

function FooterColumnBlock({ col, f }: { col: FooterColumn; f: FooterData }) {
  return (
    <div className="flex flex-col items-start gap-3 text-left">
      {col.heading && <div style={miniTextStyleCss(f.heading_style)}>{col.heading}</div>}
      {col.kind === "links" && col.links.map((l, i) => (
        <a key={i} href={l.url} style={miniTextStyleCss(f.link_style)} className="transition-opacity hover:opacity-70">{l.label}</a>
      ))}
      {col.kind === "contact" && (
        <div className="flex flex-col gap-2">
          {col.email && (
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 shrink-0" style={{ color: f.contact_style.color }} />
              <a href={`mailto:${col.email}`} style={miniTextStyleCss(f.contact_style)} className="transition-opacity hover:opacity-70">{col.email}</a>
            </div>
          )}
          {col.phone && (
            <div className="flex items-center gap-2">
              <Phone className="h-4 w-4 shrink-0" style={{ color: f.contact_style.color }} />
              <a href={`tel:${col.phone}`} style={miniTextStyleCss(f.contact_style)} className="transition-opacity hover:opacity-70">{col.phone}</a>
            </div>
          )}
        </div>
      )}
      {col.kind === "logo" && col.logo_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={col.logo_url} alt="" style={{ height: f.column_logo_size }} className="object-contain" />
      )}
    </div>
  );
}

function FooterColumns({ f }: { f: FooterData }) {
  // Measured off the actual rendered width (same ResizeObserver hook
  // Gallery uses, not a plain CSS media query) so this responds to
  // however wide this section's own container really is.
  const [containerRef, width] = useContainerWidth(1024);
  // Exactly 3 states, each its own fixed markup below — deliberately
  // NOT left to flex-wrap's own per-item reflow. That was tried first
  // (every item — brand, then each column — as one flex-wrap row with
  // its own basis), and it technically "worked", but flex-wrap decides
  // which items share a line one item at a time purely off their own
  // hypothetical widths vs whatever's left on the current line — so
  // across some width range (observed ~611-857px here, but it depends
  // on the org's own column content/count) you get every uneven partial
  // combination on the way from "all 5 fit" down to "only the brand
  // fits": 4 on one line, 3+1, 2+2, etc. — never a clean jump straight
  // from "brand+columns all in one row" to "brand alone, then ALL
  // columns together in their own row" the way a real tablet layout
  // should. Pinning the switchover to 2 explicit breakpoints (same
  // 850/480 "tablet"/"phone" cutoffs used elsewhere in this file)
  // and rendering 3 distinct layouts below removes that in-between
  // mess entirely — only ever "row", "tablet", or "stacked".
  const layout = width < 480 ? "stacked" : width < 850 ? "tablet" : "row";
  const stacked = layout === "stacked";

  const brand = (
    // "row": no w-full — wrapped externally in a `flex: 0 1 380px` div
    // below, which is what actually constrains its width there.
    // "tablet"/"stacked": sits directly in a flex-col parent with no
    // such wrapper, so it needs its own w-full here instead — without
    // it, a flex-col child with no explicit width shrinks to its own
    // content's natural (unwrapped) width rather than wrapping the
    // tagline paragraph within the available space.
    <div className={layout === "row" ? "flex shrink-0 flex-col items-start gap-4 text-left" : "flex w-full flex-col items-start gap-4 text-left"}>
      {f.brand_logo_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={f.brand_logo_url} alt="" style={{ height: f.brand_logo_size }} className="object-contain" />
      )}
      {f.tagline && <p style={miniTextStyleCss(f.text_style)}>{f.tagline}</p>}
      <FooterLogoRow logos={f.tagline_logos} height={f.tagline_logos_size} justify="start" />
    </div>
  );

  // The columns themselves, as ONE row that's kept together in "row"
  // and "tablet" — flex-nowrap, not flex-wrap, so (unlike before, where
  // brand+columns all shared one flex-wrap row) this never breaks into
  // multiple lines of its own. `w-full` + the last column's `ml-auto`
  // pins that last column to the row's right edge (same inset the
  // bottom bar's "Supported by" badge sits at, so the two line up);
  // `shrink` on every column lets them compress rather than force the
  // row wider than its container if an org's own content runs
  // unusually long, but they stay visually grouped on one line either
  // way. Only `stacked` (phone) breaks this into its own full-width
  // rows, one column per row.
  const columnsRow = stacked ? (
    <div className="flex w-full flex-col items-start gap-8">
      {f.columns.map((col, i) => (
        <div key={i} className="w-full">
          <FooterColumnBlock col={col} f={f} />
        </div>
      ))}
    </div>
  ) : (
    <div className="flex w-full flex-nowrap justify-start gap-10">
      {f.columns.map((col, i) => (
        <div key={i} className={`shrink ${i === f.columns.length - 1 ? "ml-auto" : ""}`} style={{ flex: "0 1 160px" }}>
          <FooterColumnBlock col={col} f={f} />
        </div>
      ))}
    </div>
  );

  return (
    <div ref={containerRef} className="flex w-full flex-col gap-8">
      {layout === "row" ? (
        // Wide enough for everything on one line: brand (shrinkable,
        // but no longer forced to by flex-wrap's own line-breaking) and
        // the columns row share a single row, justify-start (not
        // justify-between) so they stay clustered with a normal gap-10
        // between them instead of spread to the row's far edges — with
        // only 2-3 columns that spread left a huge, lopsided gap in the
        // middle.
        <div className="flex w-full flex-nowrap items-start justify-start gap-10">
          <div style={{ flex: "0 1 380px" }} className="shrink">{brand}</div>
          <div style={{ flex: "1 1 auto" }} className="min-w-0">{columnsRow}</div>
        </div>
      ) : (
        // "tablet": brand block alone on its own full-width row (so a
        // long tagline wraps instead of being squeezed), ALL of the
        // columns together in one un-broken row below it — the tablet
        // layout from the reference screenshot.
        // "stacked": same two blocks, just each one now renders as its
        // own fully stacked column internally (see brand/columnsRow
        // above) instead of a row.
        <div className="flex w-full flex-col items-start gap-8">
          {brand}
          {columnsRow}
        </div>
      )}
      <FooterBottomBar f={f} />
    </div>
  );
}

/** A stable, readable DOM id for one section in a page's list — its own
 * type name, with a 1-based number suffix only when the page has more
 * than one of that type ("hero", but "feature-1"/"feature-2" for a page
 * with two Feature blocks). Lets the public page's own HTML be navigated
 * to directly (an anchor link, in-page nav, anyone's own CSS/JS) without
 * having to know each section's opaque database id. Computed from the
 * section's position among same-type siblings in `sections`, not a value
 * stored anywhere, so it's always in sync with whatever's actually on the
 * page right now (reordering sections renumbers it automatically). */
export function sectionDomId(sections: { id: string; type: string }[], target: { id: string; type: string }): string {
  let count = 0;
  for (const s of sections) {
    if (s.type === target.type) {
      count += 1;
      if (s.id === target.id) break;
    }
  }
  return count > 1 ? `${target.type}-${count}` : target.type;
}

export function SectionRenderer({ section }: { section: LandingPageSection }) {
  const d = section.data;

  switch (section.type) {
    case "navbar":
      return <NavbarSection data={d} />;

    case "hero":
      return <HeroSection data={d} />;

    case "feature":
      return <FeatureSection data={d} />;

    case "cta": {
      const box = normalizeLayout(d._layout, LAYOUT_DEFAULTS.cta);
      const { heading, subheading, button } = normalizeCtaData(d);
      return (
        // outerClassName carries only the full-bleed tint; the actual
        // flex/gap/text-center arrangement lives in innerClassName, so it
        // still applies once a Content width wraps these in a centered
        // column (see Shell's own comment — this used to all sit in
        // outerClassName, which silently dropped the gap/centering the
        // moment a Content width was set, making the heading/subheading/
        // button crowd together).
        <Shell as="section" layout={box} outerClassName="bg-primary/5" innerClassName="flex flex-col items-center gap-4 text-center">
          <TextEl el={heading} as="h2" className="font-head" />
          <TextEl el={subheading} as="p" />
          <ButtonEl btn={button} />
        </Shell>
      );
    }

    case "stats":
      return <StatsSection data={d} />;

    case "testimonials": {
      const td = normalizeTestimonialsData(d);
      const box = normalizeLayout(d._layout, LAYOUT_DEFAULTS.testimonials);
      const imgBox = normalizeImageBox(d._image_layout);
      const cardProps = { imgBox, cardBg: td.card_background_color, quoteStyle: td.quote_style, nameStyle: td.name_style, roleStyle: td.role_style, quotePosition: td.quote_position };
      return (
        <Shell as="section" layout={box} backgroundColor={td.background_color}>
          {td.items.length > 3 ? (
            <TestimonialsCarousel items={td.items} {...cardProps} />
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
              {td.items.map((it, i) => <TestimonialCard key={i} it={it} {...cardProps} />)}
            </div>
          )}
        </Shell>
      );
    }

    case "logo_cloud": {
      const lc = normalizeLogoCloudData(d);
      const box = normalizeLayout(d._layout, LAYOUT_DEFAULTS.logo_cloud);
      const imgBox = normalizeImageBox(d._image_layout);
      const validLogos = lc.logos.filter((l): l is LogoCloudLogo & { image_url: string } => !!l.image_url);
      const hasHeading = lc.heading.enabled !== false && (lc.heading.text || lc.heading.html);
      return (
        <Shell as="section" layout={box} backgroundColor={lc.background_color} outerClassName="text-center">
          {hasHeading && <TextEl el={lc.heading} as="p" className="mb-6" />}
          {validLogos.length >= LOGO_CLOUD_CAROUSEL_THRESHOLD ? (
            <LogoCloudMarquee logos={validLogos} imgBox={imgBox} />
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-10">
              {validLogos.map((l, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={i} src={l.image_url} alt={l.alt} className="h-8 opacity-70" style={imageBoxStyle(imgBox)} />
              ))}
            </div>
          )}
          {lc.cards.length > 0 && (
            <div className="mt-8 flex flex-wrap justify-center gap-4">
              {lc.cards.map((c, i) => (
                <div
                  key={i} className="flex items-center gap-3 rounded-xl text-left"
                  style={{ backgroundColor: c.background_color || "#FFFFFF", padding: lc.card_padding, minWidth: lc.card_min_width }}
                >
                  {c.avatar_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.avatar_url} alt="" className="shrink-0 rounded-full object-cover" style={{ width: lc.card_avatar_size, height: lc.card_avatar_size }} />
                  )}
                  <div>
                    <div className="font-medium" style={miniTextStyleCss(lc.card_name_style)}>{c.name}</div>
                    <div style={miniTextStyleCss(lc.card_role_style)}>{c.role}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Shell>
      );
    }

    case "faq": {
      const fq = normalizeFaqData(d);
      const box = normalizeLayout(d._layout, LAYOUT_DEFAULTS.faq);
      return (
        <Shell as="section" layout={box}>
          <TextEl el={fq.heading} as="h2" className="mb-6 text-center font-head" />
          <div className="flex flex-col gap-3">
            {fq.categories.map((cat, i) => (
              <FaqCategoryBlock
                key={i} cat={cat} isFirst={i === 0}
                categoryStyle={fq.category_style} questionStyle={fq.question_style} answerStyle={fq.answer_style}
              />
            ))}
          </div>
        </Shell>
      );
    }

    case "gallery": {
      const box = normalizeLayout(d._layout, LAYOUT_DEFAULTS.gallery);
      const imgBox = normalizeImageBox(d._image_layout);
      return (
        <Shell as="section" layout={box}>
          <GallerySection data={d} imgBox={imgBox} />
        </Shell>
      );
    }

    case "video": {
      const v = normalizeVideoData(d);
      const sideBySide = v.layout === "video-left" || v.layout === "video-right";
      const box = normalizeLayout(d._layout, { ...LAYOUT_DEFAULTS.video, maxWidth: sideBySide ? 1024 : LAYOUT_DEFAULTS.video.maxWidth });
      return (
        <Shell as="section" layout={box} backgroundColor={v.background_color}>
          <VideoSection data={d} />
        </Shell>
      );
    }

    case "team": {
      const t = normalizeTeamData(d);
      const box = normalizeLayout(d._layout, LAYOUT_DEFAULTS.team);
      return (
        <Shell as="section" layout={box} backgroundColor={t.background_color}>
          <TeamSection data={d} />
        </Shell>
      );
    }

    case "footer": {
      const f = normalizeFooterData(d);
      const box = normalizeLayout(d._layout, LAYOUT_DEFAULTS.footer);
      // Not built on Shell here, on purpose: the "centered" template's
      // scroll-to-top bar (see reference screenshot) has to be a true
      // full-bleed sibling ABOVE the maxWidth-constrained content, while
      // still sharing the same <footer> background underneath both —
      // Shell's children always land inside its one (possibly
      // maxWidth-constrained) slot, with no second full-bleed slot above
      // it. So this replicates Shell's own padding/margin/maxWidth
      // handling directly instead, just for this one case.
      const innerStyle: CSSProperties = {
        paddingTop: box.padding_top, paddingRight: box.padding_right, paddingBottom: box.padding_bottom, paddingLeft: box.padding_left,
        marginTop: box.margin_top || undefined, marginRight: box.margin_right || undefined, marginBottom: box.margin_bottom || undefined, marginLeft: box.margin_left || undefined,
        minHeight: box.min_height || undefined, maxHeight: box.max_height || undefined, overflow: box.max_height ? "hidden" : undefined,
      };
      const body = (
        <>
          {f.template === "simple" && <FooterSimple f={f} />}
          {f.template === "centered" && <FooterCentered f={f} />}
          {f.template === "columns" && <FooterColumns f={f} />}
        </>
      );
      // The maxWidth column is centered the same proven way Shell does
      // it (plain mx-auto on a normal block, inside a plain — not flex —
      // parent): nesting it as a flex item of a `flex items-center`
      // parent instead (as an earlier version of this did) put it at
      // the mercy of that parent's own cross-axis sizing, which is what
      // left it hugging one side rather than truly centered.
      return (
        <footer style={{ backgroundColor: f.background_color }}>
          {f.template === "centered" && f.show_scroll_top && <FooterScrollTopBar f={f} />}
          <div style={innerStyle}>
            {box.max_width ? (
              <div className="mx-auto flex flex-col items-center" style={{ maxWidth: box.max_width }}>{body}</div>
            ) : (
              <div className="flex flex-col items-center">{body}</div>
            )}
          </div>
        </footer>
      );
    }

    case "curriculum": {
      const c = normalizeCurriculumData(d);
      const box = normalizeLayout(d._layout, LAYOUT_DEFAULTS.curriculum);
      return (
        <Shell as="section" layout={box} backgroundColor={c.background_color}>
          <CurriculumSection data={d} />
        </Shell>
      );
    }
  }
}
