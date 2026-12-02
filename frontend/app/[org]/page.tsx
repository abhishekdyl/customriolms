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
 *
 * Rendering itself lives in components/landing-page/section-renderer.tsx,
 * shared with the builder's live preview.
 */
import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { usePublicLandingPage } from "@/lib/hooks/use-landing-page";
import { ApiError } from "@/lib/api-client";
import { PageLoader } from "@/components/ui/loading";
import { SectionRenderer, sectionDomId } from "@/components/landing-page/section-renderer";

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
        <div key={section.id} id={sectionDomId(sections, section)}>
          <SectionRenderer section={section} />
        </div>
      ))}
    </div>
  );
}
