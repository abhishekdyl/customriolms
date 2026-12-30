import { PageSkeleton } from "@/components/ui/loading";

// This route's own page.tsx is sizeable (module tree, grading, quiz
// builder tabs) and genuinely one of the slower ones to feel ready —
// see the global-nav-loading-feedback complaint this was added for.
export default function Loading() {
  return <PageSkeleton />;
}
