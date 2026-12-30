"use client";
import { Suspense, useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import NProgress from "nprogress";

/**
 * Global top-loading bar for every internal navigation (Sidebar,
 * Topbar, breadcrumbs, learner course-viewer links — anywhere a
 * next/link <Link> or a router.push/replace() fires), across every
 * role (org_admin/team_lead/learner/platform). Fixes the "I clicked
 * but nothing happened for 2-5 seconds" complaint: App Router defers
 * updating the URL/committing the new route until its RSC payload has
 * actually arrived, so by the time a pathname-change effect could fire,
 * the slow part is already over — there is nothing to watch for a
 * *start* signal. The only thing that fires the instant a click
 * happens, before Next's own router has done anything, is the click
 * event itself. So:
 *
 *  - start(): a capture-phase document click listener below finds the
 *    nearest internal <a> under the click and calls this synchronously,
 *    before Next.js's Link onClick handler even runs.
 *  - done(): NavProgressWatcher (the pathname/searchParams-watching
 *    half, wrapped in Suspense per Next's own requirement for
 *    useSearchParams) fires once the new route has actually committed.
 *  - A history.pushState/replaceState patch covers the remaining case
 *    of a router.push()/replace() called from code with no literal <a>
 *    click to intercept (e.g. "save and redirect" after a form submit)
 *    — later than the click case, but still earlier than waiting on
 *    the pathname effect, since Next calls these in the same tick it
 *    starts the transition.
 *  - A safety timeout force-completes the bar if neither of the above
 *    ever fires (a navigation that errors into error.tsx, for
 *    instance, never changes the pathname) — otherwise the bar would
 *    be stuck forever.
 */
NProgress.configure({ showSpinner: false, trickleSpeed: 160, minimum: 0.12 });

const STUCK_TIMEOUT_MS = 8_000;

function isInternalNavClick(event: MouseEvent): string | null {
  if (event.defaultPrevented || event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const anchor = (event.target as HTMLElement)?.closest?.("a[href]") as HTMLAnchorElement | null;
  if (!anchor) return null;
  if (anchor.target && anchor.target !== "_self") return null;
  if (anchor.hasAttribute("download")) return null;
  if (anchor.getAttribute("aria-disabled") === "true") return null;
  const href = anchor.getAttribute("href") || "";
  // Only same-origin, same-document path changes — not "#anchor" links,
  // "mailto:"/"tel:", or a different host.
  if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return null;
  let url: URL;
  try {
    url = new URL(href, window.location.href);
  } catch {
    return null;
  }
  if (url.origin !== window.location.origin) return null;
  // Avoid duplicate clicks / unnecessary triggers: a click that lands
  // on the page the user is already on (same path + search + hash)
  // isn't a navigation at all — don't flash the bar for it.
  if (url.pathname === window.location.pathname && url.search === window.location.search && url.hash === window.location.hash) {
    return null;
  }
  return url.pathname + url.search;
}

export function NavigationProgress() {
  const inFlightRef = useRef<string | null>(null);
  const stuckTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const clearStuckTimer = () => {
      if (stuckTimerRef.current) {
        clearTimeout(stuckTimerRef.current);
        stuckTimerRef.current = null;
      }
    };
    const start = (target: string) => {
      // A second click while the SAME target is already loading is a
      // no-op (ignore it rather than restarting the bar); a click on a
      // genuinely different link while one is in flight is a real
      // "changed my mind" case, so let it restart.
      if (inFlightRef.current === target) return;
      inFlightRef.current = target;
      clearStuckTimer();
      NProgress.start();
      stuckTimerRef.current = setTimeout(() => {
        inFlightRef.current = null;
        NProgress.done();
      }, STUCK_TIMEOUT_MS);
    };
    const finish = () => {
      inFlightRef.current = null;
      clearStuckTimer();
      NProgress.done();
    };

    const onClick = (event: MouseEvent) => {
      const target = isInternalNavClick(event);
      if (target) start(target);
    };
    // Browser back/forward — no click to intercept, but still a
    // navigation worth showing feedback for while the new route loads.
    const onPopState = () => start(window.location.pathname + window.location.search);

    // Fallback for router.push()/router.replace() calls with no
    // literal <a> click (e.g. redirecting after a mutation succeeds).
    const originalPushState = window.history.pushState.bind(window.history);
    const originalReplaceState = window.history.replaceState.bind(window.history);
    window.history.pushState = (...args: Parameters<typeof window.history.pushState>) => {
      if (!inFlightRef.current) start(String(args[2] ?? ""));
      return originalPushState(...args);
    };
    window.history.replaceState = (...args: Parameters<typeof window.history.replaceState>) => {
      if (!inFlightRef.current) start(String(args[2] ?? ""));
      return originalReplaceState(...args);
    };

    document.addEventListener("click", onClick, { capture: true });
    window.addEventListener("popstate", onPopState);
    return () => {
      document.removeEventListener("click", onClick, { capture: true });
      window.removeEventListener("popstate", onPopState);
      window.history.pushState = originalPushState;
      window.history.replaceState = originalReplaceState;
      clearStuckTimer();
      NProgress.remove();
    };
  }, []);

  return (
    <Suspense fallback={null}>
      <NavProgressWatcher inFlightRef={inFlightRef} stuckTimerRef={stuckTimerRef} />
    </Suspense>
  );
}

/** Split out only because useSearchParams() requires its own Suspense
 * boundary (Next's own rule) — the click/history-patch logic above
 * doesn't need it, so it stays outside and always runs. */
function NavProgressWatcher({
  inFlightRef,
  stuckTimerRef,
}: {
  inFlightRef: React.MutableRefObject<string | null>;
  stuckTimerRef: React.MutableRefObject<ReturnType<typeof setTimeout> | null>;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    // Fires on every committed route change, including the very first
    // render — NProgress.done() on an already-idle bar is a no-op, so
    // no guard is needed for that case.
    inFlightRef.current = null;
    if (stuckTimerRef.current) {
      clearTimeout(stuckTimerRef.current);
      stuckTimerRef.current = null;
    }
    NProgress.done();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, searchParams]);

  return null;
}
