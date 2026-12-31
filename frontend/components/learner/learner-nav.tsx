"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Award, BookOpen, CalendarDays, ClipboardList, Home, LogOut, Receipt, User as UserIcon } from "lucide-react";
import { useCurrentUser, useLogout } from "@/lib/hooks/use-auth";
import { useMyOrg } from "@/lib/hooks/use-orgs";
import { useResolvedUIStrings } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";
import { cn } from "@/lib/utils";

// Same destinations as navByRole.learner in the prototype, plus Calendar
// (Phase 2 roadmap: "what's due this week" across every assigned course).
// Every learner route lives under their own org slug — see navFor below.
const NAV_ITEMS = [
  { href: "/learn", label: "Home", icon: Home },
  { href: "/learn/courses", label: "My Courses", icon: BookOpen },
  { href: "/learn/assessments", label: "My Assessments", icon: ClipboardList },
  { href: "/learn/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/learn/progress", label: "Progress", icon: Award },
  { href: "/learn/payments", label: "Payments", icon: Receipt },
  { href: "/learn/profile", label: "Profile", icon: UserIcon },
];

// Language Customisation (see lib/ui-strings.ts) — same label-text-keyed
// lookup as components/shell/sidebar.tsx's NAV_LABEL_KEYS.
const LEARNER_NAV_LABEL_KEYS: Record<string, string> = {
  "Home": "learner_nav.home",
  "My Courses": "learner_nav.my_courses",
  "My Assessments": "learner_nav.my_assessments",
  "Calendar": "learner_nav.calendar",
  "Progress": "learner_nav.progress",
  "Payments": "learner_nav.payments",
  "Profile": "learner_nav.profile",
};

function navFor(orgSlug?: string | null, resolvedStrings?: Record<string, string>) {
  const prefix = orgSlug ? `/${orgSlug}` : "";
  return NAV_ITEMS.map((item) => {
    const key = LEARNER_NAV_LABEL_KEYS[item.label];
    const label = key ? resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? item.label : item.label;
    return { ...item, label, href: `${prefix}${item.href}` };
  });
}

// The Home item is a prefix of every other learner route, so it must match exactly.
function isActive(pathname: string, href: string, homeHref: string) {
  return href === homeHref ? pathname === homeHref : pathname.startsWith(href);
}

/** Desktop / tablet: dark left rail, collapses to icons below `lg`. */
export function LearnerSidebar() {
  const pathname = usePathname();
  const { data: user } = useCurrentUser();
  const { data: myOrg } = useMyOrg(true);
  const logout = useLogout();
  const brandName = myOrg?.name || "Riosmart LMS";
  const initials = user?.full_name?.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase() || "…";
  const { data: resolvedStrings } = useResolvedUIStrings();
  const NAV = navFor(user?.org_slug, resolvedStrings);

  return (
    <aside className="hidden h-full w-[72px] shrink-0 flex-col bg-rail md:flex lg:w-[232px]">
      <div className="flex justify-center border-b border-white/12 pb-5 pt-6 lg:justify-start lg:px-5">
        <div className="flex items-center gap-2">
          {/* Org's own uploaded logo (Org Settings) takes over this
           * badge once set — same fallback-to-initial pattern as the
           * admin-side sidebar. */}
          {myOrg?.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            // Same h-7/w-7/rounded-lg as the admin sidebar's own logo
            // badge (components/shell/sidebar.tsx) — was a slightly
            // different 26px/7px here, now consistent everywhere an
            // org's logo appears in the app chrome.
            <img src={myOrg.logo_url} alt="" className="h-7 w-7 shrink-0 rounded-lg object-cover" />
          ) : (
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary font-head text-[13px] font-bold text-white">
              {brandName.charAt(0).toUpperCase()}
            </div>
          )}
          <span className="hidden truncate font-head text-[15px] font-medium text-white lg:block">{brandName}</span>
        </div>
      </div>

      <nav className="flex-1 px-2 py-4 lg:px-3">
        {NAV.map((item) => {
          const active = isActive(pathname, item.href, NAV[0].href);
          return (
            <Link
              key={item.href}
              href={item.href}
              title={item.label}
              className={cn(
                "mb-1 flex w-full items-center justify-center gap-3 rounded border-l-2 py-3 lg:justify-start lg:px-3 lg:py-2.5",
                active ? "border-amber bg-white/10" : "border-transparent"
              )}
            >
              <item.icon className="h-[17px] w-[17px]" color={active ? "#fff" : "rgba(255,255,255,0.62)"} />
              <span
                className={cn(
                  "hidden text-[13.5px] lg:block",
                  active ? "font-medium text-white" : "text-white/60"
                )}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>

      <div className="flex flex-col items-center gap-2 border-t border-white/12 py-4 lg:items-stretch lg:px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber font-head text-[11px] font-bold text-white">
            {initials}
          </div>
          <div className="hidden min-w-0 lg:block">
            <div className="truncate text-[12.5px] text-white">{user?.full_name || "Loading…"}</div>
            <div className="text-[11px] text-white/60">Learner</div>
          </div>
        </div>
        <button onClick={logout} title="Log out" className="flex items-center gap-2 active:opacity-70 lg:mt-1">
          <LogOut className="h-4 w-4 text-white/60 lg:hidden" />
          <span className="hidden text-[11.5px] text-white/60 lg:block">Log out</span>
        </button>
      </div>
    </aside>
  );
}

/** Phones: bottom tab bar instead of the rail. */
export function LearnerTabBar() {
  const pathname = usePathname();
  const { data: user } = useCurrentUser();
  const { data: resolvedStrings } = useResolvedUIStrings();
  const NAV = navFor(user?.org_slug, resolvedStrings);
  return (
    <nav className="flex shrink-0 border-t border-line bg-surface md:hidden">
      {NAV.map((item) => {
        const active = isActive(pathname, item.href, NAV[0].href);
        return (
          <Link key={item.href} href={item.href} className="flex flex-1 flex-col items-center gap-1 py-2.5">
            <item.icon
              className="h-[18px] w-[18px]"
              strokeWidth={active ? 2.4 : 2}
              color={active ? "var(--color-primary)" : "var(--color-ink-faint)"}
            />
            <span
              className={cn("text-[9.5px]", active ? "font-semibold text-primary" : "text-ink-faint")}
            >
              {item.label.split(" ")[0]}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
