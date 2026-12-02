"use client";
/**
 * The bare /{org_slug} URL — an org's public marketing landing page, built
 * by its Org Admin at Settings > Landing page (see
 * app/[org]/(dashboard)/landing-page/page.tsx). No auth here: this is a
 * sibling of the (dashboard)/(learner) route groups, not wrapped by
 * either's layout, and it fetches the one unauthenticated endpoint
 * (/api/v1/landing-pages/{org_slug}).
 *
 * This is a stand-in for real custom-domain routing (http://org-domain/) —
 * that integration is intentionally out of scope for now; every org's
 * page is reachable at its slug path instead, whether or not they've set
 * up a domain.
 *
 * Falls back straight to /login whenever there's nothing to show here:
 * unknown org, landing page turned off, or never configured — all three
 * come back as the same 404 from the API, which is exactly the signal to
 * fall through to the normal app rather than show a dead page.
 */
import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { usePublicLandingPage } from "@/lib/hooks/use-landing-page";
import { ApiError } from "@/lib/api-client";
import { PageLoader } from "@/components/ui/loading";
import type { LandingPageSection } from "@/lib/types";

function str(data: Record<string, unknown>, key: string): string {
  const v = data[key];
  return typeof v === "string" ? v : "";
}

function Section({ section }: { section: LandingPageSection }) {
  const d = section.data;
  const url = (key: string) => (typeof d[`${key}_url`] === "string" ? (d[`${key}_url`] as string) : undefined);

  switch (section.type) {
    case "navbar": {
      const links = (d.links as { label: string; url: string }[]) ?? [];
      const logo = url("logo_image");
      return (
        <nav className="flex items-center justify-between border-b border-line-soft px-6 py-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {logo ? <img src={logo} alt="" className="h-8" /> : <span />}
          <div className="flex gap-6">
            {links.map((l, i) => (
              <a key={i} href={l.url} className="text-[13.5px] text-ink-soft hover:text-ink">{l.label}</a>
            ))}
          </div>
        </nav>
      );
    }

    case "hero": {
      const bg = url("background_image");
      return (
        <section
          className="flex flex-col items-center gap-4 px-6 py-24 text-center"
          style={bg ? { backgroundImage: `url(${bg})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined}
        >
          <h1 className="font-head text-3xl text-ink">{str(d, "heading")}</h1>
          {str(d, "subheading") && <p className="max-w-xl text-ink-soft">{str(d, "subheading")}</p>}
          {str(d, "button_text") && (
            <a href={str(d, "button_url") || "/login"} className="mt-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-white">
              {str(d, "button_text")}
            </a>
          )}
        </section>
      );
    }

    case "feature": {
      const items = (d.items as { title: string; description: string }[]) ?? [];
      const img = url("image");
      return (
        <section className="mx-auto flex max-w-4xl flex-col items-center gap-6 px-6 py-16 text-center">
          <h2 className="font-head text-2xl text-ink">{str(d, "heading")}</h2>
          {str(d, "description") && <p className="max-w-xl text-ink-soft">{str(d, "description")}</p>}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {img && <img src={img} alt="" className="max-h-72 rounded-xl" />}
          {items.length > 0 && (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
              {items.map((it, i) => (
                <div key={i}>
                  <div className="font-head text-[15px] text-ink">{it.title}</div>
                  <div className="text-[13px] text-ink-faint">{it.description}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      );
    }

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

export default function OrgLandingPage() {
  const params = useParams<{ org: string }>();
  const router = useRouter();
  const { data, isLoading, isError, error } = usePublicLandingPage(params.org);

  const shouldRedirect = isError && error instanceof ApiError && error.status === 404;

  useEffect(() => {
    if (shouldRedirect) router.replace("/login");
  }, [shouldRedirect, router]);

  if (isLoading) return <PageLoader />;
  if (shouldRedirect || !data) return <PageLoader />;

  const sections = [...data.sections].sort((a, b) => a.position - b.position);

  return (
    <div className="min-h-screen bg-paper">
      {sections.map((section) => (
        <Section key={section.id} section={section} />
      ))}
    </div>
  );
}
