import { readFile } from "node:fs/promises";
import path from "node:path";

// A dynamic favicon per organisation — Next's file-convention metadata
// route, placed under app/[org]/ so it overrides the root app/icon.png
// (the generic placeholder "R") for every page nested under an org's
// own slug: the dashboard, the learner area, and that org's public
// landing page. Pages outside [org] (the bare /login, /register, the
// Super Admin's own platform pages) keep the root icon.png untouched.
//
// Deliberately NOT built with next/og's ImageResponse (which renders
// through Satori/resvg) — an org's logo can be an uploaded PNG *or*
// SVG (see storage_service.validate_logo_upload), and Satori's remote
// <img> support for SVG sources is unreliable. Instead this just reads
// the logo's actual bytes + content-type straight from storage and
// serves them back as-is, so both formats work identically.
//
// Needs the Node runtime (not edge) for `node:fs` access to the
// static fallback file.
export const runtime = "nodejs";
export const size = { width: 32, height: 32 };
// A static hint for the generated <link type="..."> tag — the actual
// Content-Type header on the response below is what browsers really
// go by, so an SVG logo still serves correctly even though this says
// png (see the file-level comment above).
export const contentType = "image/png";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

async function fetchOrgLogoUrl(slug: string): Promise<string | null> {
  try {
    const res = await fetch(`${API_URL}/api/v1/orgs/lookup/${encodeURIComponent(slug)}`, {
      next: { revalidate: 300 }, // a logo rarely changes — 5 min is plenty fresh for a favicon
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.logo_url ?? null;
  } catch {
    return null; // org not found, backend unreachable, etc. — just fall back below
  }
}

async function fallbackIcon(): Promise<Response> {
  const bytes = await readFile(path.join(process.cwd(), "app", "icon.png"));
  return new Response(bytes, {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=300" },
  });
}

export default async function Icon({ params }: { params: Promise<{ org: string }> }) {
  const { org: orgSlug } = await params;
  const logoUrl = await fetchOrgLogoUrl(orgSlug);
  if (logoUrl) {
    try {
      const res = await fetch(logoUrl);
      if (res.ok) {
        const bytes = await res.arrayBuffer();
        return new Response(bytes, {
          headers: {
            "Content-Type": res.headers.get("content-type") || "image/png",
            "Cache-Control": "public, max-age=300",
          },
        });
      }
    } catch {
      // fall through to the generic placeholder below
    }
  }
  return fallbackIcon();
}
