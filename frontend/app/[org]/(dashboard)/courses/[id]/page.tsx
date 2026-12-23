"use client";
import { use, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, Plus, ChevronUp, ChevronDown, Users, Award, Lock, BookOpen, Settings as SettingsIcon,
  BarChart3, MoreHorizontal, Loader2, ImagePlus, X, History, Eye, MessageCircle, Ban,
} from "lucide-react";
import { useCurrentUser } from "@/lib/hooks/use-auth";
import { CourseReviewsAdminPanel } from "@/components/shell/courses/course-reviews-admin";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  useCourse, useCourses, useAddModule, useUpdateModule, useDeleteModule, useReorderModules, useUpdateCourse,
  useEnrolledLearners, useUploadCourseCoverImage, useRemoveCourseCoverImage, useSetDueOverride, useCourseGroups,
  useDuplicateCourse, useExportCourse, useSetParticipantRole, useRemoveCourseParticipant,
} from "@/lib/hooks/use-courses";
import { useCategories } from "@/lib/hooks/use-categories";
import { useBadges } from "@/lib/hooks/use-badges";
import { useCertTemplates } from "@/lib/hooks/use-cert-templates";
import { useDraft } from "@/lib/hooks/use-draft";
import { SaveBar } from "@/components/ui/save-bar";
import { ModuleEditorRow, restrictionValid } from "@/components/shell/courses/module-editor";
import { EnrolmentSettingsPanel } from "@/components/shell/courses/enrolment-settings-panel";
import { GroupsPanel } from "@/components/shell/courses/groups-panel";
import { ActivityPanel } from "@/components/shell/courses/activity-panel";
import { AssignModal } from "@/components/shell/courses/assign-modal";
import { BulkEnrolCsvModal } from "@/components/shell/courses/bulk-enrol-csv-modal";
import { BulkUnenrolCsvModal } from "@/components/shell/courses/bulk-unenrol-csv-modal";
import { SuspendParticipantModal } from "@/components/shell/courses/suspend-participant-modal";
import { CourseAnnouncementsAdminPanel } from "@/components/shell/courses/course-announcements-admin";
import { WhatsAppNotifyModal } from "@/components/shell/notifications/whatsapp-notify-modal";
import { usePreviewCourseLaunch, useSendCourseLaunch } from "@/lib/hooks/use-notifications";
import { QuizAttemptsSection } from "@/components/shell/courses/quiz-attempts";
import { ModuleProgressMatrix } from "@/components/shell/courses/module-progress-matrix";
import { GradebookTable } from "@/components/shell/courses/gradebook-table";
import { toQuestionInput } from "@/lib/quiz-utils";
import { cn, isoToLocal, localToIso, nowLocal } from "@/lib/utils";
import { ApiError, PLAN_LIMIT_ERROR_CODE } from "@/lib/api-client";
import { PlanLimitDialog } from "@/components/shell/plan-limit-dialog";
import { MODULE_TYPE_LABEL } from "@/lib/learner-courses";
import type { Module } from "@/lib/types";
import { useResolvedUIStrings } from "@/lib/hooks/use-ui-strings";
import { UI_STRING_DEFAULTS } from "@/lib/ui-strings";

// Mirrors the learner-side course page's own tab bar (see
// (learner)/learn/courses/[id]/page.tsx) — everything that used to sit on
// one long scrolling page is now grouped under these:
//  - Course: the course's real working view — at-a-glance stats, the
//    completion-rule summary, the module list (add/reorder/edit/delete),
//    and the certificate/badge. Each section below is wrapped with its
//    own id + className (see the comments inline) so it can be targeted
//    directly — #course-section-stats, #course-section-completion,
//    #course-section-modules, #course-section-certificate.
//  - Settings: the course's own identity — name, description, category,
//    cover image, and the mandatory open/optional close dates.
//  - Participants: who's enrolled and their progress.
//  - Grades: the completion matrix + quiz/video-question grading.
//  - More: the Moodle-style completion-rules picker (which modules must
//    finish, ALL vs ANY, sequential unlock) and the delete-course danger
//    zone.
//  - Activity: this course's own change log — every save on the course
//    itself and every module under it, who and when. Read-only.
const TABS = [
  { id: "course", label: "Course", icon: BookOpen },
  { id: "settings", label: "Settings", icon: SettingsIcon },
  { id: "participants", label: "Participants", icon: Users },
  { id: "grades", label: "Grades", icon: BarChart3 },
  { id: "activity", label: "Activity", icon: History },
  { id: "more", label: "More", icon: MoreHorizontal },
] as const;
type TopTabId = (typeof TABS)[number]["id"];

// "More"'s own dropdown — a click on the "More" tab toggles this open
// instead of setting the active tab directly (see moreOpen below);
// picking one of these sets the active tab to that item's own id and
// highlights "More" itself as the active top-level tab (see
// isMoreSubTab). Previously Announcements/Reviews were their own
// top-level tabs, and Groups/Course-completion-rules/Duplicate-export
// were all stacked one after another in a single "More" tab body —
// moved in here instead so each gets its own focused screen.
const MORE_SUBMENU = [
  { id: "announcements", label: "Announcements" },
  { id: "completion_rules", label: "Course completion rule" },
  { id: "duplicate_export", label: "Course duplicate/export" },
  { id: "groups", label: "Groups" },
  { id: "reviews", label: "Reviews" },
] as const;
type MoreTabId = (typeof MORE_SUBMENU)[number]["id"];

type TabId = TopTabId | MoreTabId;

// Language Customisation (see lib/ui-strings.ts).
const TAB_LABEL_KEYS: Record<TabId, string> = {
  course: "course.tab_course",
  settings: "course.tab_settings",
  participants: "course.tab_participants",
  grades: "course.tab_grades",
  activity: "course.tab_activity",
  more: "course.tab_more",
  announcements: "course.tab_announcements",
  reviews: "course.tab_reviews",
  completion_rules: "course.tab_completion_rules",
  duplicate_export: "course.tab_duplicate_export",
  groups: "course.tab_groups",
};

const isClosed = (closesAt: string | null) => !!closesAt && new Date(closesAt) < new Date();

export default function CourseManagePage({ params }: { params: Promise<{ org: string; id: string }> }) {
  const { id, org } = use(params);
  const router = useRouter();
  const { data: course, isLoading } = useCourse(id);
  const { data: me } = useCurrentUser();
  // Reviews moderation (editing/deleting someone else's review) is
  // narrower than the broader courses.manage capability that gates
  // this whole page — only an Org/Super Admin or one of this course's
  // own Teachers (Course.teacher_user_ids), matching the backend's
  // can_moderate.
  const isOrgAdmin = !!me && (me.role === "org_admin" || me.role === "super_admin");
  const isCourseTeacher = !!me && !!course?.teacher_user_ids?.includes(me.id);
  const canModerateReviews = isOrgAdmin || isCourseTeacher;
  const visibleMoreItems = MORE_SUBMENU.filter((m) => m.id !== "reviews" || canModerateReviews);
  const isMoreSubTab = (t: TabId): t is MoreTabId => MORE_SUBMENU.some((m) => m.id === t);
  const [moreOpen, setMoreOpen] = useState(false);
  const { data: resolvedStrings } = useResolvedUIStrings();
  const tabLabel = (id: TabId, fallback: string) => {
    const key = TAB_LABEL_KEYS[id];
    return resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? fallback;
  };
  // Language Customisation (see lib/ui-strings.ts) for this page's own
  // stat-tile labels and Settings-tab section headers.
  const str = (key: string, vars?: Record<string, string | number>) => {
    let s = resolvedStrings?.[key] ?? UI_STRING_DEFAULTS[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
    return s;
  };
  // Who may change a Participants row's Teacher/Learner label — same
  // population as canModerateReviews (mirrors the backend's
  // can_manage_participant_roles).
  const canManageParticipantRoles = canModerateReviews;
  const updateCourse = useUpdateCourse(id);
  const duplicateCourse = useDuplicateCourse();
  const [duplicateLimitMessage, setDuplicateLimitMessage] = useState<string | null>(null);
  const exportCourse = useExportCourse();
  const addModule = useAddModule(id);
  const updateModuleMutation = useUpdateModule(id);
  const deleteModule = useDeleteModule(id);
  const reorder = useReorderModules(id);
  const uploadCover = useUploadCourseCoverImage(id);
  const removeCover = useRemoveCourseCoverImage(id);
  const { data: categories } = useCategories();
  const { data: badges } = useBadges();
  const { data: certTemplates } = useCertTemplates();
  const { data: enrolled, isLoading: enrolledLoading } = useEnrolledLearners(id);
  const { data: groups } = useCourseGroups(id);
  const setDueOverride = useSetDueOverride(id);
  const setParticipantRole = useSetParticipantRole(id);
  const removeParticipant = useRemoveCourseParticipant(id);
  // Staged Teacher/Learner picks, keyed by user_id — the dropdown only
  // edits this draft; nothing is sent to the server until that row's
  // own Save button is clicked, so a role never changes by accident
  // from one click on the <select>.
  const [roleDrafts, setRoleDrafts] = useState<Record<string, "learner" | "teacher">>({});
  const [editingDueFor, setEditingDueFor] = useState<string | null>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<TabId>("course");
  const [newModuleTitle, setNewModuleTitle] = useState("");
  // Picking the type at creation time (rather than defaulting every new
  // module to "watch" and making the admin switch it after) means a SCORM
  // module's upload box is live immediately — no create → change type →
  // Save → then-finally-upload detour.
  const [newModuleType, setNewModuleType] = useState<keyof typeof MODULE_TYPE_LABEL>("watch");
  const [assigning, setAssigning] = useState(false);
  const [bulkEnrolling, setBulkEnrolling] = useState(false);
  const [bulkUnenrolling, setBulkUnenrolling] = useState(false);
  // The Participants tab's "Enroll user/team" dropdown — collapses what
  // used to be 3 separate buttons (Assign, Bulk enrol, Bulk unenrol)
  // into one trigger + menu, same click-outside-to-close pattern as the
  // tab bar's own "More" dropdown above.
  const [enrollMenuOpen, setEnrollMenuOpen] = useState(false);
  const [suspendingFor, setSuspendingFor] = useState<{ userId: string; name: string } | null>(null);
  const [notifying, setNotifying] = useState(false);
  const previewNotify = usePreviewCourseLaunch(id);
  const sendNotify = useSendCourseLaunch(id);

  // Local module state is the editor's working draft — every field edit
  // (including a brand-new module's) only lands here, never the server,
  // until that module's own "Save changes" button is clicked. dirtyIds
  // tracks which modules have edits not yet saved, purely for the
  // button's enabled/label state and the "Unsaved" badge.
  const [modules, setModules] = useState<Module[]>([]);
  const [dirtyIds, setDirtyIds] = useState<Set<string>>(new Set());
  const [savingId, setSavingId] = useState<string | null>(null);
  // Which modules had their "Visible to learners" switch explicitly
  // touched since the last save — only these get an explicit `published`
  // in the PATCH (see saveModule). A still-draft module the admin never
  // touches that switch on must stay omitted, so the backend's own
  // "any ordinary Save auto-publishes a draft" default (update_module)
  // is what makes it visible, not a value mirrored from its own
  // not-yet-published local state.
  const [publishOverrides, setPublishOverrides] = useState<Set<string>>(new Set());

  // A module with unsaved local edits must survive a background refetch
  // (an upload, a bank import, or another module's own save all
  // invalidate this course's query) — otherwise the explicit-save model
  // above is pointless, since any such action would silently discard
  // whatever the admin was mid-editing. For a dirty module, keep the
  // local draft and only pull in the fields a draft never actually
  // controls: file_url/file_name/file_size_label/scorm_launch_path/
  // scorm_version only ever change via the upload/remove/SCORM
  // mutations' own results, never via onChange, so refreshing
  // them from the server is always safe and is what lets an admin see a
  // video they just uploaded even while unrelated fields on the same
  // module are still unsaved. A bank-imported question landing on an
  // otherwise-dirty module is the one known gap this leaves — it won't
  // show until that module's edits are saved (or the page is reloaded).
  useEffect(() => {
    if (!course) return;
    setModules((prev) =>
      course.modules.map((serverMod) => {
        if (!dirtyIds.has(serverMod.id)) return serverMod;
        const draft = prev.find((p) => p.id === serverMod.id);
        if (!draft) return serverMod;
        return {
          ...draft,
          file_url: serverMod.file_url, file_name: serverMod.file_name,
          file_size_label: serverMod.file_size_label, scorm_launch_path: serverMod.scorm_launch_path,
          scorm_version: serverMod.scorm_version,
        };
      })
    );
  }, [course, dirtyIds]);

  // Settings tab (name/description/category/dates) and More tab
  // (completion rules) each get their own draft-until-Save form — see
  // useDraft/SaveBar, the one shared pattern every settings-style page in
  // the app now uses. Nothing here reaches updateCourse until the admin
  // explicitly clicks Save in that tab's SaveBar; Cancel discards back to
  // whatever the server last returned.
  const settingsServerValue = course
    ? {
        title: course.title,
        description: course.description ?? "",
        category_id: course.category_id ?? "",
        opens_at: isoToLocal(course.opens_at) || nowLocal(),
        closes_at: isoToLocal(course.closes_at),
      }
    : undefined;
  const { draft: settingsDraftRaw, setDraft: setSettingsDraft, dirty: settingsDirty, cancel: cancelSettingsRaw } = useDraft(settingsServerValue);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [settingsSaved, setSettingsSaved] = useState(false);

  // The cover image used to upload/remove immediately on click — its own
  // action, separate from the Save/Cancel form below. That's exactly
  // what made it feel like "there's no Save button, it just saves
  // directly": a stray click on Replace/Remove changed the live course
  // with no chance to back out. Now it's just another field in the same
  // draft-until-Save form: picking a file stages it locally (previewed
  // via a throwaway object URL) and "Remove" stages a removal; neither
  // reaches the server until Save, and Cancel discards either the same
  // way it discards a half-typed title.
  const [pendingCoverFile, setPendingCoverFile] = useState<File | null>(null);
  const [pendingCoverRemoved, setPendingCoverRemoved] = useState(false);
  const pendingCoverPreviewUrl = useMemo(
    () => (pendingCoverFile ? URL.createObjectURL(pendingCoverFile) : null),
    [pendingCoverFile],
  );
  useEffect(() => {
    return () => {
      if (pendingCoverPreviewUrl) URL.revokeObjectURL(pendingCoverPreviewUrl);
    };
  }, [pendingCoverPreviewUrl]);

  const rulesServerValue = course
    ? {
        completion_module_ids: course.completion_module_ids,
        completion_mode: course.completion_mode,
        sequential_unlock: course.sequential_unlock,
        pass_mark: course.pass_mark,
        prerequisite_course_ids: course.prerequisite_course_ids,
      }
    : undefined;
  const { draft: rulesDraftRaw, setDraft: setRulesDraft, dirty: rulesDirty, cancel: cancelRulesRaw } = useDraft(rulesServerValue);
  const [rulesSaved, setRulesSaved] = useState(false);
  const [rulesError, setRulesError] = useState<string | null>(null);

  // Every other course in the org, for the prerequisite picker below —
  // a course can't require itself, so that one is filtered out at render.
  const { data: allCourses } = useCourses();

  if (isLoading || !course) return <div className="p-8 text-sm text-ink-faint">Loading…</div>;

  // Safe to assert non-null past the guard above — both drafts seed from
  // course, which is now guaranteed defined.
  const settingsDraft = settingsDraftRaw!;
  const rulesDraft = rulesDraftRaw!;

  const cancelSettings = () => {
    cancelSettingsRaw();
    setSettingsError(null);
    setPendingCoverFile(null);
    setPendingCoverRemoved(false);
  };
  const cancelRules = () => cancelRulesRaw();

  const coverDirty = pendingCoverFile !== null || pendingCoverRemoved;

  const saveSettings = async () => {
    if (!settingsDraft.title.trim()) { setSettingsError(str("course.course_name_empty_error")); return; }
    if (!settingsDraft.opens_at) { setSettingsError(str("course.pick_open_date_error")); return; }
    if (settingsDraft.closes_at && settingsDraft.closes_at <= settingsDraft.opens_at) {
      setSettingsError(str("admin_courses.close_after_open_error"));
      return;
    }
    setSettingsError(null);
    try {
      // The cover-image change (if any) and the text-field changes are
      // two separate API calls either way (upload is multipart, the rest
      // is a plain PATCH) — just make sure both land, in order, before
      // declaring Save done, so a page refresh mid-save can never leave
      // one applied and the other silently dropped.
      if (pendingCoverFile) await uploadCover.mutateAsync(pendingCoverFile);
      else if (pendingCoverRemoved) await removeCover.mutateAsync();

      if (settingsDirty) {
        await updateCourse.mutateAsync({
          title: settingsDraft.title.trim(),
          description: settingsDraft.description,
          category_id: settingsDraft.category_id || null,
          opens_at: localToIso(settingsDraft.opens_at),
          closes_at: settingsDraft.closes_at ? localToIso(settingsDraft.closes_at) : null,
        });
      }

      setPendingCoverFile(null);
      setPendingCoverRemoved(false);
      setSettingsSaved(true);
      setTimeout(() => setSettingsSaved(false), 2000);
    } catch (err) {
      setSettingsError(err instanceof ApiError ? err.message : str("profile_common.save_generic_error"));
    }
  };

  const saveRules = () => {
    setRulesError(null);
    updateCourse.mutate(rulesDraft, {
      onSuccess: () => { setRulesSaved(true); setTimeout(() => setRulesSaved(false), 2000); },
      onError: (err) => setRulesError(err instanceof ApiError ? err.message : str("profile_common.save_generic_error")),
    });
  };

  const move = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= modules.length) return;
    const next = [...modules];
    [next[index], next[target]] = [next[target], next[index]];
    setModules(next);
    reorder.mutate(next.map((m) => m.id));
  };

  const patchModule = (moduleId: string, patch: Partial<Module>) => {
    setModules((prev) => prev.map((m) => (m.id === moduleId ? { ...m, ...patch } : m)));
    setDirtyIds((prev) => new Set(prev).add(moduleId));
    if ("published" in patch) setPublishOverrides((prev) => new Set(prev).add(moduleId));
  };

  // Discards every unsaved local edit on one module, resetting its draft
  // back to what the server last actually returned for it.
  const cancelModule = (moduleId: string) => {
    const serverMod = course.modules.find((sm) => sm.id === moduleId);
    if (!serverMod) return;
    setModules((prev) => prev.map((m) => (m.id === moduleId ? serverMod : m)));
    setDirtyIds((prev) => { const next = new Set(prev); next.delete(moduleId); return next; });
    setPublishOverrides((prev) => { const next = new Set(prev); next.delete(moduleId); return next; });
  };

  const saveModule = (moduleId: string) => {
    const m = modules.find((mod) => mod.id === moduleId);
    if (!m) return;
    setSavingId(moduleId);
    // The editor works with the authoring/display shape (QuizQuestion —
    // what GET returns, with a server-assigned id and presigned
    // image_url); the PATCH endpoint expects QuestionIn (image_key only,
    // no id) — see quiz-utils.ts. Restrictions get the same
    // "incomplete entries never reach the server" filter the old
    // per-field debounce used to apply before sending, now applied once
    // here at actual save time instead.
    updateModuleMutation.mutate(
      {
        moduleId,
        title: m.title, type: m.type, required: m.required, threshold: m.threshold,
        video_question_min_correct: m.video_question_min_correct,
        retake_enabled: m.retake_enabled, retake_limit: m.retake_limit,
        instructions: m.instructions,
        skill_ids: m.skill_ids, badge_ids: m.badge_ids,
        certificate_enabled: m.certificate_enabled, certificate_template_id: m.certificate_template_id,
        certificate_name: m.certificate_name,
        questions: m.questions.map(toQuestionInput),
        restrictions: m.restrictions.filter(restrictionValid),
        // Omitted unless the admin actually touched the "Visible to
        // learners" switch this session — see publishOverrides above and
        // update_module's own auto-publish-on-save default.
        ...(publishOverrides.has(moduleId) ? { published: m.published } : {}),
      },
      {
        onSuccess: () => {
          setDirtyIds((prev) => { const next = new Set(prev); next.delete(moduleId); return next; });
          setPublishOverrides((prev) => { const next = new Set(prev); next.delete(moduleId); return next; });
        },
        onSettled: () => setSavingId(null),
      },
    );
  };

  const toggleCourseBadge = (badgeId: string) => {
    const next = course.badge_ids.includes(badgeId) ? course.badge_ids.filter((x) => x !== badgeId) : [...course.badge_ids, badgeId];
    updateCourse.mutate({ badge_ids: next });
  };

  return (
    <div className="p-8 max-w-3xl">
      <Link href={`/${org}/courses`} className="mb-5 inline-flex items-center gap-1.5 text-xs text-ink-soft">
        <ArrowLeft className="h-3.5 w-3.5" /> {str("course.breadcrumb_courses")}
      </Link>

      <div className="mb-1 flex items-start justify-between gap-3">
        <div>
          <h1 className="font-head text-xl text-ink">{course.title}</h1>
        </div>
        <div className="flex flex-shrink-0 items-center gap-2">
          <Link
            href={`/${org}/courses/${id}/preview`}
            title={str("course.view_course_tooltip_full")}
            className="flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-[11.5px] font-medium text-ink-soft"
          >
            <Eye className="h-3.5 w-3.5" /> {str("admin_courses.view_course")}
          </Link>
          <div className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5">
            <div className="text-right">
              <p className="text-[11px] font-medium text-ink">{course.published ? str("course.status_published") : str("course.status_draft")}</p>
              <p className="text-[10px] text-ink-faint">
                {course.published ? str("course.visible_to_assigned") : str("course.hidden_from_all")}
              </p>
            </div>
            <Switch
              checked={course.published}
              onCheckedChange={(v) => updateCourse.mutate({ published: v })}
            />
          </div>
        </div>
      </div>

      {isClosed(course.closes_at) && (
        <p className="mb-3 flex items-center gap-1.5 text-xs text-danger">
          <Lock className="h-3.5 w-3.5" /> {str("course.closed_notice", { date: new Date(course.closes_at!).toLocaleDateString() })}
        </p>
      )}

      <div className="mb-5 flex items-center gap-5 border-b border-line-soft">
        {TABS.map((t) => {
          // "More" highlights as active while any of its own dropdown
          // items is the active tab, not just when its literal id
          // ("more") is — that id is never actually set as the active
          // tab, since clicking it only opens/closes the dropdown below.
          const isActive = t.id === "more" ? isMoreSubTab(tab) : tab === t.id;
          if (t.id === "more") {
            return (
              <div key={t.id} className="relative">
                <button
                  onClick={() => setMoreOpen((v) => !v)}
                  className={cn(
                    "flex items-center gap-1.5 border-b-2 pb-2.5 pt-1",
                    isActive ? "border-primary" : "border-transparent"
                  )}
                >
                  <t.icon className="h-3.5 w-3.5" color={isActive ? "var(--color-primary)" : "var(--color-ink-faint)"} />
                  <span className={cn("text-[13px]", isActive ? "font-medium text-ink" : "text-ink-faint")}>{tabLabel(t.id, t.label)}</span>
                  <ChevronDown className={cn("h-3 w-3 flex-shrink-0 text-ink-faint transition-transform", moreOpen && "rotate-180")} />
                </button>
                {moreOpen && (
                  <>
                    {/* Click-outside-to-close backdrop — sits below the
                     * panel itself (z-20) but above everything else. */}
                    <div className="fixed inset-0 z-10" onClick={() => setMoreOpen(false)} />
                    <div className="absolute left-0 top-full z-20 mt-1 w-56 rounded-lg border border-line bg-surface py-1 shadow-md">
                      {visibleMoreItems.map((m) => (
                        <button
                          key={m.id}
                          onClick={() => { setTab(m.id); setMoreOpen(false); }}
                          className={cn(
                            "block w-full px-3 py-2 text-left text-[12.5px]",
                            tab === m.id ? "bg-primary-soft font-medium text-primary" : "text-ink-soft hover:bg-line-soft"
                          )}
                        >
                          {tabLabel(m.id, m.label)}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            );
          }
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "flex items-center gap-1.5 border-b-2 pb-2.5 pt-1",
                isActive ? "border-primary" : "border-transparent"
              )}
            >
              <t.icon className="h-3.5 w-3.5" color={isActive ? "var(--color-primary)" : "var(--color-ink-faint)"} />
              <span className={cn("text-[13px]", isActive ? "font-medium text-ink" : "text-ink-faint")}>{tabLabel(t.id, t.label)}</span>
            </button>
          );
        })}
      </div>

      {tab === "course" && (
        <div className="flex flex-col gap-6">
          {/* Section 1 — at-a-glance stats. */}
          <div id="course-section-stats" className="course-section course-section-stats grid grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-line bg-surface p-3.5">
              <p className="text-[11px] text-ink-faint">{str("course.stat_modules")}</p>
              <p className="font-head text-xl text-ink">{modules.length}</p>
            </div>
            <div className="rounded-xl border border-line bg-surface p-3.5">
              <p className="text-[11px] text-ink-faint">{str("course.stat_enrolled_learners")}</p>
              <p className="font-head text-xl text-ink">{enrolled?.length ?? 0}</p>
            </div>
            <div className="rounded-xl border border-line bg-surface p-3.5">
              <p className="text-[11px] text-ink-faint">{str("course.stat_avg_progress")}</p>
              <p className="font-head text-xl text-ink">
                {enrolled && enrolled.length > 0
                  ? `${Math.round(enrolled.reduce((sum, e) => sum + e.progress_pct, 0) / enrolled.length)}%`
                  : "—"}
              </p>
            </div>
          </div>

          {/* Section 2 — completion-rule summary (full controls live under
              the Settings tab; this is just the current state at a glance). */}
          <div id="course-section-completion" className="course-section course-section-completion rounded-xl border border-line bg-surface p-4">
            <p className="mb-1 text-xs font-medium text-ink-faint">{str("course.completes_when_heading")}</p>
            <p className="text-[12.5px] text-ink">
              {course.completion_module_ids.length > 0
                ? str("course.completes_selected_summary", {
                    mode: course.completion_mode === "any" ? str("course.completes_mode_any") : str("course.completes_mode_all"),
                    count: course.completion_module_ids.length,
                    verb: course.completion_mode === "any" ? str("course.completes_is") : str("course.completes_are"),
                  })
                : str("course.completes_every_module")}
              {course.sequential_unlock && ` ${str("course.sequential_unlock_note")}`}
            </p>
            <p className="mt-1 text-[11px] text-ink-faint">{str("course.change_under_more_tab")}</p>
          </div>

          {/* Section 3 — the module list itself: add, reorder, edit, delete. */}
          <div id="course-section-modules" className="course-section course-section-modules">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-head text-sm text-ink">{str("course.modules_heading", { count: modules.length })}</span>
            </div>

            <div className="mb-4 flex flex-col gap-2">
              {modules.map((m, i) => (
                <div key={m.id} className="flex items-start gap-2">
                  <div className="flex flex-col gap-0.5 pt-3">
                    <button onClick={() => move(i, -1)} disabled={i === 0} className="disabled:opacity-30"><ChevronUp className="h-3.5 w-3.5 text-ink-faint" /></button>
                    <button onClick={() => move(i, 1)} disabled={i === modules.length - 1} className="disabled:opacity-30"><ChevronDown className="h-3.5 w-3.5 text-ink-faint" /></button>
                  </div>
                  <div className="flex-1">
                    <ModuleEditorRow
                      courseId={id}
                      module={m}
                      allModules={modules}
                      groups={groups ?? []}
                      onChange={(patch) => patchModule(m.id, patch)}
                      onDelete={() => { if (confirm(str("course.remove_module_confirm"))) deleteModule.mutate(m.id); }}
                      isDirty={dirtyIds.has(m.id)}
                      saving={savingId === m.id}
                      onSave={() => saveModule(m.id)}
                      onCancel={() => cancelModule(m.id)}
                    />
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newModuleTitle.trim()) return;
                addModule.mutate(
                  { title: newModuleTitle.trim(), type: newModuleType },
                  { onSuccess: () => { setNewModuleTitle(""); setNewModuleType("watch"); } }
                );
              }}
              className="flex gap-2"
            >
              <Input placeholder={str("course.new_module_placeholder")} value={newModuleTitle} onChange={(e) => setNewModuleTitle(e.target.value)} />
              <select
                value={newModuleType}
                onChange={(e) => setNewModuleType(e.target.value as keyof typeof MODULE_TYPE_LABEL)}
                className="rounded-md border border-line px-2 py-1.5 text-sm"
              >
                {Object.entries(MODULE_TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <Button type="submit" disabled={addModule.isPending}><Plus className="h-4 w-4" /> {str("course.add_module_button")}</Button>
            </form>
          </div>

          {/* Section 4 — certificate & badge. The course's real final step —
              it only shows up for a learner once every required module is
              done (see learn_service._finish_course_if_done). */}
          <div id="course-section-certificate" className="course-section course-section-certificate rounded-xl border border-line bg-surface p-4">
            <div className="mb-3 flex items-center gap-2">
              <Award className="h-4 w-4 text-amber" />
              <p className="text-xs font-medium text-ink-faint">{str("course.final_step_certificate_heading")}</p>
            </div>
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm text-ink">{str("course.issue_cert_label")}</span>
              <Switch checked={course.certificate_enabled} onCheckedChange={(v) => updateCourse.mutate({ certificate_enabled: v })} />
            </div>
            {course.certificate_enabled && (
              <div className="mb-3 grid grid-cols-2 gap-2">
                <div>
                  <p className="mb-1 text-[10.5px] text-ink-faint">{str("course.cert_template_label")}</p>
                  <select
                    value={course.certificate_template_id ?? ""}
                    onChange={(e) => updateCourse.mutate({ certificate_template_id: e.target.value || null })}
                    className="w-full rounded-md border border-line px-2 py-1.5 text-xs"
                  >
                    <option value="">{str("course.cert_select_placeholder")}</option>
                    {certTemplates?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
                <div>
                  <p className="mb-1 text-[10.5px] text-ink-faint">{str("course.cert_name_label")}</p>
                  <Input defaultValue={course.certificate_name ?? course.title} onBlur={(e) => updateCourse.mutate({ certificate_name: e.target.value })} className="h-7 text-xs" />
                </div>
              </div>
            )}
            <p className="mb-3 text-[11px] text-ink-faint">
              {str("course.cert_learner_sees_note")}
            </p>

            {(badges?.length ?? 0) > 0 && (
              <div className="border-t border-line-soft pt-3">
                <p className="mb-1.5 text-[11px] text-ink-soft">{str("course.badge_on_completion_label")}</p>
                <div className="flex flex-wrap gap-1.5">
                  {badges!.map((b) => {
                    const active = course.badge_ids.includes(b.id);
                    return (
                      <button
                        key={b.id}
                        onClick={() => toggleCourseBadge(b.id)}
                        className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px]"
                        style={{ borderColor: active ? b.color : "var(--color-line)", background: active ? `${b.color}1a` : "transparent", color: active ? b.color : undefined }}
                      >
                        <Award className="h-3 w-3" /> {b.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "settings" && (
        <div className="flex flex-col gap-6 pb-2">
          <div className="rounded-xl border border-line bg-surface p-4">
            <p className="mb-3 text-xs font-medium text-ink-faint">{str("course.settings_section_details")}</p>

            <div className="mb-3">
              <p className="mb-1 text-[10.5px] text-ink-faint">{str("course.course_name_label")}</p>
              <Input value={settingsDraft.title} onChange={(e) => setSettingsDraft((d) => ({ ...d, title: e.target.value }))} />
            </div>

            <div className="mb-3">
              <p className="mb-1 text-[10.5px] text-ink-faint">{str("course.description_label")}</p>
              <textarea
                value={settingsDraft.description}
                onChange={(e) => setSettingsDraft((d) => ({ ...d, description: e.target.value }))}
                placeholder={str("course.description_placeholder")}
                className="w-full resize-none rounded-lg border border-line bg-surface p-2.5 text-sm text-ink outline-none focus-visible:border-primary"
                rows={3}
              />
            </div>

            <div>
              <p className="mb-1 text-[10.5px] text-ink-faint">{str("course.category_label")}</p>
              <select
                value={settingsDraft.category_id}
                onChange={(e) => setSettingsDraft((d) => ({ ...d, category_id: e.target.value }))}
                className="h-9 w-full rounded-lg border border-line bg-surface px-2.5 text-sm outline-none focus-visible:border-primary"
              >
                <option value="">{str("admin_courses.no_category_option")}</option>
                {categories?.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <p className="mt-3 text-[11px] text-ink-faint">
              {str("course.instructor_set_note")}
            </p>
          </div>

          <div className="rounded-xl border border-line bg-surface p-4">
            <p className="mb-3 text-xs font-medium text-ink-faint">{str("course.settings_section_cover_image")}</p>
            <p className="mb-3 text-[11px] text-ink-faint">
              {str("course.cover_choose_note")}
            </p>
            {(() => {
              const displayUrl = pendingCoverRemoved ? null : (pendingCoverPreviewUrl ?? course.cover_image_url);
              return displayUrl ? (
                <div className="mb-3 flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={displayUrl} alt="" className="h-20 w-32 rounded-lg border border-line object-cover" />
                  <Button
                    variant="secondary" size="sm"
                    onClick={() => { setPendingCoverRemoved(true); setPendingCoverFile(null); }}
                  >
                    <X className="h-3.5 w-3.5" /> {str("course.remove_button")}
                  </Button>
                </div>
              ) : (
                <p className="mb-3 text-[11px] text-ink-faint">{str("course.no_cover_note")}</p>
              );
            })()}
            <input
              ref={coverInputRef} type="file" accept="image/*" className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) { setPendingCoverFile(f); setPendingCoverRemoved(false); }
                e.target.value = "";
              }}
            />
            <Button variant="secondary" size="sm" onClick={() => coverInputRef.current?.click()}>
              <ImagePlus className="h-3.5 w-3.5" />
              {pendingCoverRemoved || !course.cover_image_url ? str("course.upload_image_button") : str("course.replace_image_button")}
            </Button>
            {coverDirty && <p className="mt-2 text-[11px] text-amber">{str("course.cover_not_saved_note")}</p>}
          </div>

          <div className="rounded-xl border border-line bg-surface p-4">
            <p className="mb-3 text-xs font-medium text-ink-faint">{str("course.settings_section_dates")}</p>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <p className="mb-1 text-[10.5px] text-ink-faint">{str("course.opens_date_label")}</p>
                <input
                  type="datetime-local"
                  value={settingsDraft.opens_at}
                  min={nowLocal()}
                  onChange={(e) => setSettingsDraft((d) => ({ ...d, opens_at: e.target.value }))}
                  className="h-8 w-full rounded-md border border-line bg-surface px-2 text-xs outline-none focus-visible:border-primary"
                />
              </div>
              <div>
                <p className="mb-1 text-[10.5px] text-ink-faint">{str("course.closes_date_label")}</p>
                <input
                  type="datetime-local"
                  value={settingsDraft.closes_at}
                  min={nowLocal()}
                  onChange={(e) => setSettingsDraft((d) => ({ ...d, closes_at: e.target.value }))}
                  className="h-8 w-full rounded-md border border-line bg-surface px-2 text-xs outline-none focus-visible:border-primary"
                />
              </div>
            </div>
            <p className="mt-2 text-[11px] text-ink-faint">
              {str("course.date_rule_note")}
            </p>
          </div>

          <SaveBar
            dirty={settingsDirty || coverDirty}
            saving={updateCourse.isPending || uploadCover.isPending || removeCover.isPending}
            error={settingsError}
            savedFlash={settingsSaved}
            onCancel={cancelSettings}
            onSave={saveSettings}
          />
        </div>
      )}

      {tab === "participants" && (
        <div className="flex flex-col gap-4">
          <EnrolmentSettingsPanel courseId={id} course={course} />
          <div className="rounded-xl border border-line bg-surface p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-ink-faint">
                {str("course.stat_enrolled_learners")} {enrolled ? `(${enrolled.length})` : ""}
              </p>
              <p className="text-[10.5px] text-ink-faint">{str("course.due_date_hint")}</p>
            </div>
            <div className="flex items-center gap-2">
              {canManageParticipantRoles && (
                <Button size="sm" variant="secondary" onClick={() => setNotifying(true)}>
                  <MessageCircle className="h-3.5 w-3.5" /> {str("course.notify_whatsapp_button")}
                </Button>
              )}
              <div className="relative">
                <Button size="sm" variant="secondary" onClick={() => setEnrollMenuOpen((v) => !v)}>
                  <Users className="h-3.5 w-3.5" /> {str("course.assign_teams_button")}
                  <ChevronDown className={cn("h-3 w-3 transition-transform", enrollMenuOpen && "rotate-180")} />
                </Button>
                {enrollMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setEnrollMenuOpen(false)} />
                    <div className="absolute right-0 top-full z-20 mt-1 w-56 rounded-lg border border-line bg-surface py-1 shadow-md">
                      <button
                        onClick={() => { setAssigning(true); setEnrollMenuOpen(false); }}
                        className="block w-full px-3 py-2 text-left text-[12.5px] text-ink-soft hover:bg-line-soft"
                      >
                        {str("course.assign_menu_item")}
                      </button>
                      <button
                        onClick={() => { setBulkEnrolling(true); setEnrollMenuOpen(false); }}
                        className="block w-full px-3 py-2 text-left text-[12.5px] text-ink-soft hover:bg-line-soft"
                      >
                        {str("course.bulk_enrol_button")}
                      </button>
                      <button
                        onClick={() => { setBulkUnenrolling(true); setEnrollMenuOpen(false); }}
                        className="block w-full px-3 py-2 text-left text-[12.5px] text-ink-soft hover:bg-line-soft"
                      >
                        {str("course.bulk_unenrol_button")}
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
          {enrolledLoading && <p className="text-xs text-ink-faint">{str("common.loading")}</p>}
          {!enrolledLoading && (enrolled?.length ?? 0) === 0 && (
            <p className="text-xs text-ink-faint">{str("course.no_one_enrolled")}</p>
          )}
          {(enrolled?.length ?? 0) > 0 && (
            <div className="flex flex-col divide-y divide-line-soft">
              {enrolled!.map((e) => (
                <div key={e.user_id} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="min-w-0 max-w-[55%] shrink truncate text-sm text-ink">{e.name}</p>
                      {canManageParticipantRoles ? (
                        (() => {
                          const draft = roleDrafts[e.user_id] ?? e.as_role;
                          const dirty = draft !== e.as_role;
                          const saving = setParticipantRole.isPending && setParticipantRole.variables?.userId === e.user_id;
                          return (
                            <>
                              <div className="relative flex-shrink-0">
                                <select
                                  value={draft}
                                  disabled={saving}
                                  onChange={(ev) => {
                                    const v = ev.target.value as "learner" | "teacher";
                                    setRoleDrafts((d) => {
                                      if (v === e.as_role) {
                                        const { [e.user_id]: _drop, ...rest } = d;
                                        return rest;
                                      }
                                      return { ...d, [e.user_id]: v };
                                    });
                                  }}
                                  className={`h-5 appearance-none rounded-full border-0 py-0 pl-2 pr-5 text-[9.5px] font-medium leading-5 outline-none disabled:opacity-60 ${
                                    draft === "teacher" ? "bg-primary-soft text-primary" : "bg-line-soft text-ink-faint"
                                  }`}
                                >
                                  <option value="learner">{str("course.role_learner")}</option>
                                  <option value="teacher">{str("course.role_instructor")}</option>
                                </select>
                                <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 h-2.5 w-2.5 -translate-y-1/2 opacity-60" />
                              </div>
                              {dirty && (
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() =>
                                    setParticipantRole.mutate(
                                      { userId: e.user_id, asRole: draft },
                                      { onSuccess: () => setRoleDrafts((d) => { const { [e.user_id]: _drop, ...rest } = d; return rest; }) }
                                    )
                                  }
                                  className="flex-shrink-0 rounded-full bg-primary px-2 py-0.5 text-[9.5px] font-medium text-white disabled:opacity-60"
                                >
                                  {saving ? str("common.saving") : str("common.save")}
                                </button>
                              )}
                            </>
                          );
                        })()
                      ) : (
                        <span
                          className={`flex-shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px] font-medium ${
                            e.as_role === "teacher" ? "bg-primary-soft text-primary" : "bg-line-soft text-ink-faint"
                          }`}
                        >
                          {e.as_role === "teacher" ? str("course.role_instructor") : str("course.role_learner")}
                        </span>
                      )}
                      <span
                        className={`flex-shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px] font-medium ${
                          e.suspended ? "bg-danger-soft text-danger" : "bg-success-soft text-success"
                        }`}
                      >
                        {e.suspended ? str("course.status_suspended") : str("course.status_active")}
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-ink-faint">
                      {e.email} ·{" "}
                      {e.via === "team"
                        ? (e.team_name ?? str("course.via_team_fallback"))
                        : e.via === "admin"
                          ? str("course.via_org_admin")
                          : e.via === "teacher"
                            ? str("course.via_course_instructor")
                            : str("course.via_assigned_directly")}
                    </p>
                    {e.group_names.length > 0 && (
                      <div className="mt-0.5 flex flex-wrap gap-1">
                        {e.group_names.map((g) => (
                          <span key={g} className="rounded-full bg-primary-soft px-1.5 py-0.5 text-[9.5px] text-primary">{g}</span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-shrink-0 items-center gap-2">
                    {editingDueFor === e.user_id ? (
                      <div className="flex items-center gap-1">
                        <Input
                          type="datetime-local"
                          defaultValue={isoToLocal(e.due_at)}
                          autoFocus
                          className="h-7 w-[170px] text-[11px]"
                          onKeyDown={(ev) => {
                            if (ev.key === "Escape") setEditingDueFor(null);
                            if (ev.key === "Enter") {
                              const v = (ev.target as HTMLInputElement).value;
                              setDueOverride.mutate({ userId: e.user_id, dueAt: v ? localToIso(v) : null });
                              setEditingDueFor(null);
                            }
                          }}
                          onBlur={(ev) => {
                            const v = ev.target.value;
                            setDueOverride.mutate({ userId: e.user_id, dueAt: v ? localToIso(v) : null });
                            setEditingDueFor(null);
                          }}
                        />
                        {e.due_overridden && (
                          <button
                            type="button"
                            title="Reset to course default"
                            className="text-[10.5px] text-ink-faint underline"
                            onClick={() => { setDueOverride.mutate({ userId: e.user_id, dueAt: null }); setEditingDueFor(null); }}
                          >
                            {str("course.reset_button")}
                          </button>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingDueFor(e.user_id)}
                        className="text-[11px] text-ink-faint underline-offset-2 hover:text-ink-soft hover:underline"
                        title={e.due_overridden ? "Personal due date (overridden) — click to change" : "Course default due date — click to set a personal one"}
                      >
                        {e.due_at ? new Date(e.due_at).toLocaleDateString() : str("course.no_due_date")}
                        {e.due_overridden && " *"}
                      </button>
                    )}
                    <span className="text-xs text-ink-soft">{e.progress_pct}%</span>
                    {e.completed && (
                      <span className="rounded-full bg-success-soft px-2 py-0.5 text-[10.5px] text-success">{str("course.done_badge")}</span>
                    )}
                    <button
                      type="button"
                      title={str("course.suspend_tooltip")}
                      onClick={() => setSuspendingFor({ userId: e.user_id, name: e.name })}
                      className="text-ink-faint hover:text-ink-soft"
                    >
                      <Ban className="h-3.5 w-3.5" />
                    </button>
                    {(e.via === "direct" || e.via === "teacher") && (
                      <button
                        type="button"
                        title={str("course.remove_participant_tooltip")}
                        disabled={removeParticipant.isPending && removeParticipant.variables === e.user_id}
                        onClick={() => {
                          if (confirm(str("course.remove_participant_confirm", { name: e.name }))) {
                            removeParticipant.mutate(e.user_id);
                          }
                        }}
                        className="text-ink-faint hover:text-danger disabled:pointer-events-none disabled:opacity-40"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          </div>
        </div>
      )}

      {tab === "grades" && (
        <div>
          <GradebookTable courseId={id} />
          <ModuleProgressMatrix courseId={id} />
          <QuizAttemptsSection courseId={id} />
        </div>
      )}

      {tab === "announcements" && <CourseAnnouncementsAdminPanel courseId={id} canManage={canModerateReviews} />}

      {tab === "reviews" && canModerateReviews && <CourseReviewsAdminPanel courseId={id} />}

      {tab === "activity" && <ActivityPanel courseId={id} />}

      {tab === "groups" && (
        <div className="pb-2">
          <GroupsPanel courseId={id} enrolled={enrolled ?? []} />
        </div>
      )}

      {tab === "completion_rules" && (
        <div className="pb-2">
          <div className="rounded-xl border border-line bg-surface p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-xs font-medium text-ink-faint">{str("course.completion_rules_heading")}</p>
              {modules.length > 0 && (
                <button
                  onClick={() => setRulesDraft((d) => ({
                    ...d,
                    completion_module_ids: d.completion_module_ids.length === modules.length ? [] : modules.map((m) => m.id),
                  }))}
                  className="text-[11px] text-primary"
                >
                  {rulesDraft.completion_module_ids.length === modules.length ? str("course.select_none") : str("course.select_all")}
                </button>
              )}
            </div>

            <p className="mb-1.5 text-[10.5px] text-ink-faint">
              {str("course.condition_note")}
            </p>
            {modules.length === 0 && <p className="text-xs text-ink-faint">{str("course.add_modules_first_note")}</p>}
            <div className="mb-3 flex flex-col gap-1.5">
              {modules.map((m) => {
                const checked = rulesDraft.completion_module_ids.includes(m.id);
                return (
                  <label key={m.id} className="flex items-center gap-2 text-xs text-ink-soft">
                    <input
                      type="checkbox" checked={checked}
                      onChange={() => {
                        setRulesDraft((d) => ({
                          ...d,
                          completion_module_ids: checked
                            ? d.completion_module_ids.filter((x) => x !== m.id)
                            : [...d.completion_module_ids, m.id],
                        }));
                      }}
                    />
                    {MODULE_TYPE_LABEL[m.type as keyof typeof MODULE_TYPE_LABEL] ?? m.type} - {m.title}
                  </label>
                );
              })}
            </div>
            <p className="mb-3 text-[11px] text-ink-faint">
              {str("course.unchecked_note")}
            </p>

            {rulesDraft.completion_module_ids.length > 0 && (
              <div className="mb-3 flex items-center gap-2 border-t border-line-soft pt-3">
                <p className="text-xs text-ink">{str("course.condition_requires_label")}</p>
                <select
                  value={rulesDraft.completion_mode}
                  onChange={(e) => setRulesDraft((d) => ({ ...d, completion_mode: e.target.value as "all" | "any" }))}
                  className="h-8 rounded-md border border-line bg-surface px-2 text-xs outline-none focus-visible:border-primary"
                >
                  <option value="all">{str("course.mode_all_option")}</option>
                  <option value="any">{str("course.mode_any_option")}</option>
                </select>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-line-soft pt-3">
              <div>
                <span className="text-sm text-ink">{str("course.lock_modules_label")}</span>
                <p className="text-[11px] text-ink-faint">{str("course.lock_modules_note")}</p>
              </div>
              <Switch checked={rulesDraft.sequential_unlock} onCheckedChange={(v) => setRulesDraft((d) => ({ ...d, sequential_unlock: v }))} />
            </div>

            <div className="flex items-center justify-between border-t border-line-soft pt-3">
              <div>
                <span className="text-sm text-ink">{str("course.pass_mark_label")}</span>
                <p className="text-[11px] text-ink-faint">
                  {str("course.pass_mark_note")}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number" min={0} max={100}
                  value={rulesDraft.pass_mark}
                  onChange={(e) => setRulesDraft((d) => ({ ...d, pass_mark: Math.max(0, Math.min(100, Number(e.target.value) || 0)) }))}
                  className="h-8 w-16 rounded-md border border-line px-2 text-xs"
                />
                <span className="text-xs text-ink-faint">%</span>
              </div>
            </div>

            <div className="border-t border-line-soft pt-3">
              <span className="text-sm text-ink">{str("course.prerequisite_label")}</span>
              <p className="mb-2 mt-0.5 text-[11px] text-ink-faint">
                {str("course.prerequisite_note")}
              </p>
              {(allCourses ?? []).filter((c) => c.id !== id).length === 0 ? (
                <p className="text-xs text-ink-faint">{str("course.no_other_courses")}</p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {(allCourses ?? []).filter((c) => c.id !== id).map((c) => {
                    const checked = rulesDraft.prerequisite_course_ids.includes(c.id);
                    return (
                      <label key={c.id} className="flex items-center gap-2 text-xs text-ink-soft">
                        <input
                          type="checkbox" checked={checked}
                          onChange={() => {
                            setRulesDraft((d) => ({
                              ...d,
                              prerequisite_course_ids: checked
                                ? d.prerequisite_course_ids.filter((x) => x !== c.id)
                                : [...d.prerequisite_course_ids, c.id],
                            }));
                          }}
                        />
                        {c.title}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {rulesError && <p className="mt-3 text-xs text-danger">{rulesError}</p>}

            <SaveBar
              dirty={rulesDirty}
              saving={updateCourse.isPending}
              savedFlash={rulesSaved}
              onCancel={cancelRules}
              onSave={saveRules}
              className="-mb-4 mt-4"
            />
          </div>
        </div>
      )}

      {tab === "duplicate_export" && (
        <div className="pb-2">
          <div className="rounded-xl border border-line bg-surface p-4">
            <p className="mb-1 text-xs font-medium text-ink-faint">{str("course.copy_move_heading")}</p>
            <p className="mb-3 text-[11.5px] text-ink-faint">
              {str("course.duplicate_move_note")}
            </p>
            <div className="flex gap-2">
              <Button
                variant="secondary" disabled={duplicateCourse.isPending}
                onClick={() => duplicateCourse.mutate(
                  { courseId: id },
                  {
                    onSuccess: (nc) => router.push(`/${org}/courses/${nc.id}`),
                    onError: (err) => {
                      if (err instanceof ApiError && err.code === PLAN_LIMIT_ERROR_CODE) setDuplicateLimitMessage(err.message);
                    },
                  },
                )}
              >
                {duplicateCourse.isPending ? str("course.duplicating") : str("course.duplicate_button")}
              </Button>
              <Button
                variant="secondary" disabled={exportCourse.isPending}
                onClick={() => exportCourse.mutate(id, {
                  onSuccess: (file) => {
                    const blob = new Blob([JSON.stringify(file, null, 2)], { type: "application/json" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `${course.title.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "course"}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                  },
                })}
              >
                {exportCourse.isPending ? str("course.exporting") : str("course.export_button")}
              </Button>
            </div>
            {exportCourse.isError && <p className="mt-2 text-[11px] text-danger">{str("course.export_error")}</p>}
          </div>
        </div>
      )}

      {duplicateLimitMessage && <PlanLimitDialog message={duplicateLimitMessage} onClose={() => setDuplicateLimitMessage(null)} />}

      {assigning && <AssignModal courseId={id} onClose={() => setAssigning(false)} />}
      {bulkEnrolling && <BulkEnrolCsvModal courseId={id} onClose={() => setBulkEnrolling(false)} />}
      {bulkUnenrolling && <BulkUnenrolCsvModal courseId={id} onClose={() => setBulkUnenrolling(false)} />}
      {suspendingFor && (
        <SuspendParticipantModal
          courseId={id} userId={suspendingFor.userId} userName={suspendingFor.name}
          onClose={() => setSuspendingFor(null)}
        />
      )}
      <WhatsAppNotifyModal
        open={notifying}
        onClose={() => setNotifying(false)}
        heading={str("course.notify_launch_heading", { title: course.title })}
        helperText={str("course.notify_launch_helper")}
        courseOptionLabel={str("course.notify_course_option_label")}
        defaultScope="course"
        preview={previewNotify}
        send={sendNotify}
      />
    </div>
  );
}
