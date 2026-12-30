import { PageSkeleton } from "@/components/ui/loading";

// The learner's own course-viewer (WatchPlayer, module list,
// resource-download tracking) — same reasoning as its admin-side
// counterpart at (dashboard)/courses/[id]/loading.tsx.
export default function Loading() {
  return <PageSkeleton />;
}
