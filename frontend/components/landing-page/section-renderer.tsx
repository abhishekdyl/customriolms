"use client";
/**
 * Renders ONE landing-page section from its stored `data`. Shared by the
 * public /{org_slug} page (app/[org]/page.tsx) and the Org Admin builder's
 * live preview (app/[org]/(dashboard)/landing-page/page.tsx) — same
 * component, so what the Org Admin sees while editing is pixel-for-pixel
 * what visitors see, not a separate "preview approximation" that can
 * drift from the real render.
 *
 * Each case reads its own slice of `data`; see this file's per-type
 * shapes below (hero is the fullest example — position/size/color
 * controls, a carousel, and per-element enable toggles — the other 11
 * are still the simpler, fixed-layout version and are the next ones in
 * line for the same treatment).
 */
import { useEffect, useState } from "react";
import type { LandingPageSection } from "@/lib/types";

function str(data: Record<string, unknown>, key: string): string {
  const v = data[key];
  return typeof v === "string" ? v : "";
}

const HEADING_SIZE: Record<string, string> = { sm: "text-xl", md: "text-3xl", lg: "text-4xl", xl: "text-5xl" };
const SUBHEADING_SIZE: Record<string, string> = { sm: "text-sm", md: "text-base", lg: "text-lg", xl: "text-xl" };
const BUTTON_SIZE: Record<string, string> = {
  sm: "px-4 py-2 text-xs", md: "px-5 py-2.5 text-sm", lg: "px-7 py-3.5 text-base", xl: "px-9 py-4 text-lg",
};
// 9-way block position, e.g. "top-left" / "center-center" / "bottom-right".
const POSITION_CLASSES: Record<string, string> = {
  "top-left": "items-start justify-start text-left",
  "top-center": "items-start justify-center text-center",
  "top-right": "items-start justify-end text-right",
  "center-left": "items-center justify-start text-left",
  "center-center": "items-center justify-center text-center",
  "center-right": "items-center justify-end text-right",
  "bottom-left": "items-end justify-start text-left",
  "bottom-center": "items-end justify-center text-center",
  "bottom-right": "items-end justify-end text-right",
};

export interface HeroTextElement {
  enabled?: boolean;
  text?: string;
  size?: "sm" | "md" | "lg" | "xl";
  color?: string;
}
export interface HeroButton extends HeroTextElement {
  url?: string;
  bg_color?: string;
  text_color?: string;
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

/** Same on-the-fly-migration idea as normalizeHeroData — a navbar saved
 * before layout/color/size controls existed just gets this editor's
 * defaults (logo left, links right, app's own ink/paper colors) rather
 * than needing a backfill. */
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
  heading: HeroTextElement;
  description: HeroTextElement;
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

/** Same on-the-fly migration as normalizeHeroData/normalizeNavbarData —
 * an older feature section (plain heading/description strings, a single
 * image, no layout choice) gets this editor's defaults rather than a
 * backfill. */
export function normalizeFeatureData(data: Record<string, unknown>): Required<Pick<FeatureData, "layout" | "image_size" | "background_color" | "items">> & FeatureData {
  const heading: HeroTextElement = typeof data.heading === "string"
    ? { enabled: true, text: data.heading, size: "lg", color: "#14142B" }
    : ((data.heading as HeroTextElement) ?? { enabled: true, size: "lg", color: "#14142B" });
  const description: HeroTextElement = typeof data.description === "string"
    ? { enabled: true, text: data.description, size: "md", color: "#4E4B66" }
    : ((data.description as HeroTextElement) ?? { enabled: true, size: "md", color: "#4E4B66" });
  return {
    heading, description,
    image_key: typeof data.image_key === "string" ? data.image_key : undefined,
    image_url: typeof data.image_url === "string" ? data.image_url : undefined,
    layout: (data.layout as FeatureData["layout"]) ?? "image-top",
    image_size: (data.image_size as FeatureData["image_size"]) ?? "md",
    background_color: typeof data.background_color === "string" ? data.background_color : "#FFFFFF",
    items: Array.isArray(data.items) ? (data.items as FeatureItem[]) : [],
  };
}

function FeatureSection({ data }: { data: Record<string, unknown> }) {
  const { heading, description, image_url, layout, image_size, background_color, items } = normalizeFeatureData(data);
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
      {heading.enabled !== false && heading.text && (
        <h2 className={`font-head ${HEADING_SIZE[heading.size ?? "lg"]}`} style={{ color: heading.color || "#14142B" }}>{heading.text}</h2>
      )}
      {description.enabled !== false && description.text && (
        <p className={SUBHEADING_SIZE[description.size ?? "md"]} style={{ color: description.color || "#4E4B66" }}>{description.text}</p>
      )}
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
 * position/overlay) shape — so a section saved before this richer editor
 * existed (just `heading`/`subheading`/`button_text`/`button_url`/
 * `background_image_key` strings) still renders and edits correctly,
 * with no one-time migration step needed. Used by both the public
 * render and the builder's form/live-preview, so they never disagree
 * about what an old section currently looks like. */
export function normalizeHeroData(data: Record<string, unknown>): {
  images: HeroImage[]; heading: HeroTextElement; subheading: HeroTextElement; button: HeroButton;
  position: string; overlay: number;
} {
  let images = Array.isArray(data.images) ? (data.images as HeroImage[]) : [];
  if (images.length === 0 && (data.background_image_key || data.background_image_url)) {
    images = [{
      image_key: typeof data.background_image_key === "string" ? data.background_image_key : undefined,
      image_url: typeof data.background_image_url === "string" ? data.background_image_url : undefined,
    }];
  }
  const heading: HeroTextElement = typeof data.heading === "string"
    ? { enabled: true, text: data.heading, size: "lg", color: "#14142B" }
    : ((data.heading as HeroTextElement) ?? {});
  const subheading: HeroTextElement = typeof data.subheading === "string"
    ? { enabled: true, text: data.subheading, size: "md", color: "#4E4B66" }
    : ((data.subheading as HeroTextElement) ?? {});
  const button: HeroButton = typeof data.button_text === "string"
    ? {
        enabled: true, text: data.button_text, url: typeof data.button_url === "string" ? data.button_url : undefined,
        size: "md", bg_color: "#3D5AFE", text_color: "#FFFFFF",
      }
    : ((data.button as HeroButton) ?? {});
  const position = typeof data.position === "string" ? data.position : "center-center";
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

  return (
    <section className="relative overflow-hidden" style={{ minHeight }}>
      {images.length > 0 ? (
        <HeroCarousel images={images} minHeight={minHeight} />
      ) : (
        <div className="absolute inset-0 bg-line-soft" style={{ minHeight }} />
      )}
      {hasAnyText && overlay > 0 && <div className="absolute inset-0 bg-black" style={{ opacity: overlay / 100 }} />}
      {hasAnyText && (
        <div className={`absolute inset-0 z-[1] flex flex-col gap-4 p-10 ${POSITION_CLASSES[position] ?? POSITION_CLASSES["center-center"]}`}>
          {heading.enabled !== false && heading.text && (
            <h1 className={`font-head ${HEADING_SIZE[heading.size ?? "lg"]}`} style={{ color: heading.color || "#14142B" }}>
              {heading.text}
            </h1>
          )}
          {subheading.enabled !== false && subheading.text && (
            <p className={`max-w-xl ${SUBHEADING_SIZE[subheading.size ?? "md"]}`} style={{ color: subheading.color || "#4E4B66" }}>
              {subheading.text}
            </p>
          )}
          {button.enabled !== false && button.text && (
            <a
              href={button.url || "/login"}
              className={`mt-1 rounded-lg font-medium ${BUTTON_SIZE[button.size ?? "md"]}`}
              style={{ backgroundColor: button.bg_color || "#3D5AFE", color: button.text_color || "#FFFFFF" }}
            >
              {button.text}
            </a>
          )}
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
