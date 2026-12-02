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
import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import type { LandingPageSection } from "@/lib/types";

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
}
export interface ButtonStyle extends TextStyle {
  url?: string;
  bg_color?: string;
  radius?: number; // px; 999+ reads as a pill
  padding?: "sm" | "md" | "lg" | "xl";
}
export interface BlockPosition {
  preset?: string; // 9-way grid, e.g. "top-left" / "center-center" / "bottom-right"
  offset_x?: number; // px fine nudge from the preset anchor
  offset_y?: number;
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
const H_ALIGN: Record<string, string> = {
  left: "items-start text-left", center: "items-center text-center", right: "items-end text-right",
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
    fontSize: el.font_size ? `${el.font_size}px` : undefined,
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
  if (el.enabled === false || !el.text) return null;
  const style = textElStyle(el);
  if (as === "h1") return <h1 className={className} style={style}>{el.text}</h1>;
  if (as === "h2") return <h2 className={className} style={style}>{el.text}</h2>;
  return <p className={className} style={style}>{el.text}</p>;
}

/** Shared renderer for an optional CTA button — reuse this (plus
 * ButtonStyleFields in the builder) to add a button to any section;
 * that's the whole mechanism, no per-section button system needed. */
export function ButtonEl({ btn, className }: { btn: ButtonStyle; className?: string }) {
  if (btn.enabled === false || !btn.text) return null;
  return (
    <a
      href={btn.url || "/login"}
      className={`inline-block font-medium ${PADDING[btn.padding ?? "md"]} ${className ?? ""}`}
      style={{
        backgroundColor: btn.bg_color || "#3D5AFE",
        color: btn.color || "#FFFFFF",
        borderRadius: `${btn.radius ?? 10}px`,
        fontSize: btn.font_size ? `${btn.font_size}px` : undefined,
        fontWeight: btn.bold ? 700 : 500,
        fontStyle: btn.italic ? "italic" : undefined,
      }}
    >
      {btn.text}
    </a>
  );
}

export interface HeroImage {
  image_key?: string;
  image_url?: string;
  link_url?: string;
}

export interface NavbarLink {
  label: string;
  url: string;
}
export interface NavbarData {
  logo_image_key?: string;
  logo_image_url?: string;
  links: NavbarLink[];
  // "logo-left" (default) puts the logo left and links right; "logo-center"
  // stacks the logo centered above a centered link row; "logo-right"
  // mirrors the default with links on the left instead.
  layout?: "logo-left" | "logo-center" | "logo-right";
  logo_size?: "sm" | "md" | "lg";
  link_size?: "sm" | "md" | "lg";
  background_color?: string;
  text_color?: string;
}

const LOGO_HEIGHT: Record<string, string> = { sm: "h-6", md: "h-8", lg: "h-11" };
const LINK_TEXT_SIZE: Record<string, string> = { sm: "text-xs", md: "text-[13.5px]", lg: "text-base" };

/** Same on-the-fly-migration idea as the other normalizers — a navbar
 * saved before layout/color/size controls existed just gets this
 * editor's defaults (logo left, links right, app's own ink/paper
 * colors) rather than needing a backfill. */
export function normalizeNavbarData(data: Record<string, unknown>): Required<Pick<NavbarData, "links" | "layout" | "logo_size" | "link_size" | "background_color" | "text_color">> & NavbarData {
  return {
    logo_image_key: typeof data.logo_image_key === "string" ? data.logo_image_key : undefined,
    logo_image_url: typeof data.logo_image_url === "string" ? data.logo_image_url : undefined,
    links: Array.isArray(data.links) ? (data.links as NavbarLink[]) : [],
    layout: (data.layout as NavbarData["layout"]) ?? "logo-left",
    logo_size: (data.logo_size as NavbarData["logo_size"]) ?? "md",
    link_size: (data.link_size as NavbarData["link_size"]) ?? "md",
    background_color: typeof data.background_color === "string" ? data.background_color : "#FFFFFF",
    text_color: typeof data.text_color === "string" ? data.text_color : "#4E4B66",
  };
}

export interface FeatureItem {
  title: string;
  description: string;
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
}

const FEATURE_IMAGE_HEIGHT: Record<string, string> = { sm: "240px", md: "320px", lg: "420px" };

/** Same on-the-fly migration as the other normalizers — an older
 * feature section (plain heading/description strings, a single image,
 * no layout choice, no button) gets this editor's defaults rather than
 * a backfill. */
export function normalizeFeatureData(data: Record<string, unknown>): Required<Pick<FeatureData, "layout" | "image_size" | "background_color" | "items">> & FeatureData {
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
  };
}

function FeatureSection({ data }: { data: Record<string, unknown> }) {
  const { heading, description, button, image_url, layout, image_size, background_color, items } = normalizeFeatureData(data);
  const sideBySide = layout === "image-left" || layout === "image-right";

  const image = image_url ? (
    sideBySide ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={image_url} alt="" className="h-full w-full rounded-xl object-cover" style={{ minHeight: FEATURE_IMAGE_HEIGHT[image_size] }} />
    ) : (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={image_url} alt="" className="mx-auto rounded-xl object-cover" style={{ maxHeight: FEATURE_IMAGE_HEIGHT[image_size] }} />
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
              <div className="font-head text-[15px] text-ink">{it.title}</div>
              <div className="text-[13px] text-ink-faint">{it.description}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  if (sideBySide) {
    return (
      <section className="px-6 py-16" style={{ backgroundColor: background_color }}>
        <div className={`mx-auto grid max-w-5xl grid-cols-1 items-center gap-10 sm:grid-cols-2 ${layout === "image-right" ? "sm:[&>*:first-child]:order-2" : ""}`}>
          {image}
          {text}
        </div>
      </section>
    );
  }

  return (
    <section className="px-6 py-16" style={{ backgroundColor: background_color }}>
      <div className={`mx-auto flex max-w-4xl flex-col items-center gap-6 ${layout === "image-bottom" ? "flex-col-reverse" : ""}`}>
        {image}
        {text}
      </div>
    </section>
  );
}

function NavbarSection({ data }: { data: Record<string, unknown> }) {
  const { logo_image_url, links, layout, logo_size, link_size, background_color, text_color } = normalizeNavbarData(data);

  const logo = logo_image_url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={logo_image_url} alt="" className={LOGO_HEIGHT[logo_size]} />
  ) : <span />;

  const linkRow = (
    <div className="flex flex-wrap items-center gap-6">
      {links.map((l, i) => (
        <a key={i} href={l.url} className={`${LINK_TEXT_SIZE[link_size]} hover:opacity-70`} style={{ color: text_color }}>
          {l.label}
        </a>
      ))}
    </div>
  );

  if (layout === "logo-center") {
    return (
      <nav className="flex flex-col items-center gap-3 border-b border-line-soft px-6 py-4" style={{ backgroundColor: background_color }}>
        {logo}
        {linkRow}
      </nav>
    );
  }

  return (
    <nav
      className={`flex items-center justify-between border-b border-line-soft px-6 py-4 ${layout === "logo-right" ? "flex-row-reverse" : ""}`}
      style={{ backgroundColor: background_color }}
    >
      {logo}
      {linkRow}
    </nav>
  );
}

/** A single image acts as a static banner; two or more auto-rotate as a
 * carousel with dot navigation — the Org Admin doesn't pick a mode, it
 * just follows from how many images they uploaded. */
function HeroCarousel({ images, minHeight }: { images: HeroImage[]; minHeight: number }) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (images.length < 2) return;
    const id = setInterval(() => setActive((i) => (i + 1) % images.length), 5000);
    return () => clearInterval(id);
  }, [images.length]);

  return (
    <>
      {images.map((img, i) => {
        const layer = (
          <div
            className="absolute inset-0 transition-opacity duration-700"
            style={{
              backgroundImage: img.image_url ? `url(${img.image_url})` : undefined,
              backgroundColor: img.image_url ? undefined : "#E4E4F0",
              backgroundSize: "cover",
              backgroundPosition: "center",
              opacity: i === active ? 1 : 0,
              pointerEvents: i === active ? "auto" : "none",
              minHeight,
            }}
          />
        );
        return img.link_url ? (
          <a key={i} href={img.link_url} className="contents" aria-label="Banner link">{layer}</a>
        ) : (
          <div key={i}>{layer}</div>
        );
      })}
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
  position: BlockPosition; overlay: number;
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
  return { images, heading, subheading, button, position, overlay };
}

function HeroSection({ data }: { data: Record<string, unknown> }) {
  const { images, heading, subheading, button, position, overlay } = normalizeHeroData(data);
  const minHeight = 420;

  const hasAnyText =
    (heading.enabled !== false && heading.text) ||
    (subheading.enabled !== false && subheading.text) ||
    (button.enabled !== false && button.text);

  const preset = position.preset ?? "center-center";
  const hKey = preset.split("-")[1] ?? "center";

  return (
    <section className="relative overflow-hidden" style={{ minHeight }}>
      {images.length > 0 ? (
        <HeroCarousel images={images} minHeight={minHeight} />
      ) : (
        <div className="absolute inset-0 bg-line-soft" style={{ minHeight }} />
      )}
      {hasAnyText && overlay > 0 && <div className="absolute inset-0 bg-black" style={{ opacity: overlay / 100 }} />}
      {hasAnyText && (
        <div className={`absolute inset-0 z-[1] flex flex-col gap-4 p-10 ${POSITION_CLASSES[preset] ?? POSITION_CLASSES["center-center"]}`}>
          <div
            className={`flex max-w-xl flex-col gap-4 ${H_ALIGN[hKey] ?? H_ALIGN.center}`}
            style={{ transform: `translate(${position.offset_x ?? 0}px, ${position.offset_y ?? 0}px)` }}
          >
            <TextEl el={heading} as="h1" className="font-head" />
            <TextEl el={subheading} as="p" />
            <ButtonEl btn={button} className="mt-1" />
          </div>
        </div>
      )}
    </section>
  );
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

    case "cta":
      return (
        <section className="flex flex-col items-center gap-4 bg-primary/5 px-6 py-16 text-center">
          <h2 className="font-head text-2xl text-ink">{str(d, "heading")}</h2>
          {str(d, "subheading") && <p className="text-ink-soft">{str(d, "subheading")}</p>}
          {str(d, "button_text") && (
            <a href={str(d, "button_url") || "/login"} className="rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-white">
              {str(d, "button_text")}
            </a>
          )}
        </section>
      );

    case "stats": {
      const items = (d.items as { label: string; value: string }[]) ?? [];
      return (
        <section className="mx-auto grid max-w-4xl grid-cols-2 gap-8 px-6 py-16 text-center sm:grid-cols-4">
          {items.map((it, i) => (
            <div key={i}>
              <div className="font-head text-2xl text-ink">{it.value}</div>
              <div className="text-[12.5px] text-ink-faint">{it.label}</div>
            </div>
          ))}
        </section>
      );
    }

    case "testimonials": {
      const items = (d.items as { quote: string; name: string; role: string; avatar_url?: string }[]) ?? [];
      return (
        <section className="mx-auto grid max-w-5xl grid-cols-1 gap-6 px-6 py-16 sm:grid-cols-3">
          {items.map((it, i) => (
            <div key={i} className="rounded-xl border border-line-soft p-5">
              <p className="mb-3 text-[13.5px] text-ink-soft">"{it.quote}"</p>
              <div className="flex items-center gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {it.avatar_url && <img src={it.avatar_url} alt="" className="h-8 w-8 rounded-full object-cover" />}
                <div>
                  <div className="text-[12.5px] font-medium text-ink">{it.name}</div>
                  <div className="text-[11px] text-ink-faint">{it.role}</div>
                </div>
              </div>
            </div>
          ))}
        </section>
      );
    }

    case "logo_cloud": {
      const logos = (d.logos as { image_url?: string; alt: string }[]) ?? [];
      return (
        <section className="px-6 py-14 text-center">
          {str(d, "heading") && <p className="mb-6 text-[12.5px] uppercase tracking-wide text-ink-faint">{str(d, "heading")}</p>}
          <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-center gap-10">
            {logos.map((l, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              l.image_url ? <img key={i} src={l.image_url} alt={l.alt} className="h-8 opacity-70" /> : null
            ))}
          </div>
        </section>
      );
    }

    case "faq": {
      const items = (d.items as { question: string; answer: string }[]) ?? [];
      return (
        <section className="mx-auto max-w-2xl px-6 py-16">
          <h2 className="mb-6 text-center font-head text-2xl text-ink">Frequently asked questions</h2>
          <div className="flex flex-col divide-y divide-line-soft">
            {items.map((it, i) => (
              <details key={i} className="py-3">
                <summary className="cursor-pointer text-[13.5px] font-medium text-ink">{it.question}</summary>
                <p className="mt-2 text-[13px] text-ink-soft">{it.answer}</p>
              </details>
            ))}
          </div>
        </section>
      );
    }

    case "gallery": {
      const images = (d.images as { image_url?: string; caption?: string }[]) ?? [];
      return (
        <section className="mx-auto grid max-w-5xl grid-cols-2 gap-3 px-6 py-16 sm:grid-cols-3">
          {images.map((im, i) =>
            im.image_url ? (
              <figure key={i}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={im.image_url} alt={im.caption ?? ""} className="aspect-video w-full rounded-lg object-cover" />
                {im.caption && <figcaption className="mt-1 text-[11.5px] text-ink-faint">{im.caption}</figcaption>}
              </figure>
            ) : null
          )}
        </section>
      );
    }

    case "video":
      return (
        <section className="mx-auto max-w-3xl px-6 py-16 text-center">
          {str(d, "heading") && <h2 className="mb-5 font-head text-2xl text-ink">{str(d, "heading")}</h2>}
          {str(d, "video_url") && (
            <div className="aspect-video overflow-hidden rounded-xl border border-line-soft">
              <iframe src={str(d, "video_url")} className="h-full w-full" allowFullScreen />
            </div>
          )}
        </section>
      );

    case "team": {
      const members = (d.members as { name: string; role: string; bio?: string; photo_url?: string }[]) ?? [];
      return (
        <section className="mx-auto max-w-4xl px-6 py-16 text-center">
          {str(d, "heading") && <h2 className="mb-8 font-head text-2xl text-ink">{str(d, "heading")}</h2>}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
            {members.map((m, i) => (
              <div key={i}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {m.photo_url && <img src={m.photo_url} alt="" className="mx-auto mb-2 h-20 w-20 rounded-full object-cover" />}
                <div className="text-[13px] font-medium text-ink">{m.name}</div>
                <div className="text-[11.5px] text-ink-faint">{m.role}</div>
              </div>
            ))}
          </div>
        </section>
      );
    }

    case "footer": {
      const links = (d.links as { label: string; url: string }[]) ?? [];
      return (
        <footer className="flex flex-col items-center gap-3 border-t border-line-soft px-6 py-10 text-center">
          <div className="flex gap-5">
            {links.map((l, i) => (
              <a key={i} href={l.url} className="text-[12.5px] text-ink-soft hover:text-ink">{l.label}</a>
            ))}
          </div>
          {str(d, "text") && <p className="text-[11.5px] text-ink-faint">{str(d, "text")}</p>}
        </footer>
      );
    }
  }
}
