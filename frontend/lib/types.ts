// Mirrors the backend's Pydantic schemas exactly — see
// backend/app/schemas/*.py. Keep these in sync by hand for now;
// docs/architecture.md flags OpenAPI-generated types as the
// longer-term fix once the API surface stabilizes.

export type RoleName = "super_admin" | "org_admin" | "team_lead" | "learner" | "custom";

/** An org-defined role beyond the four built-in ones — see
 * backend/app/models/custom_role.py. `scope` is "org" (sees the whole
 * org, like Org Admin) or "own_team" (sees only their own team, like
 * Team Lead). `capabilities` are keys from CapabilityGroup's catalog. */
export interface CustomRole {
  id: string;
  name: string;
  description: string;
  scope: "org" | "own_team";
  capabilities: string[];
  user_count: number;
  created_at: string;
}

export interface Capability {
  key: string;
  label: string;
}

export interface CapabilityGroup {
  group: string;
  capabilities: Capability[];
}

/** A starting point for the "New role" form — see
 * backend/app/api/v1/custom_roles.py's /archetypes endpoint. Picking one
 * pre-fills the capability checklist + scope; purely a form convenience,
 * not a link to the built-in role. */
export interface RoleArchetype {
  key: string;
  label: string;
  description: string;
  scope: "org" | "own_team";
  capabilities: string[];
}

/** Team Lead or Learner, editable the same way a CustomRole is — see
 * backend/app/api/v1/custom_roles.py's /builtin endpoints. Not backed
 * by its own row; always computed fresh from the org's override
 * columns (null or not). */
export interface BuiltinRole {
  role: "team_lead" | "learner";
  label: string;
  capabilities: string[];
  default_capabilities: string[];
  is_customized: boolean;
}

export interface User {
  id: string;
  firstname: string;
  lastname: string;
  full_name: string;
  username: string;
  email: string;
  role: RoleName;
  custom_role_id?: string | null;
  custom_role_name?: string | null;
  // None/absent = every capability (Super Admin / Org Admin) — see
  // AppUser.capabilities's docstring, same field.
  capabilities?: string[] | null;
  org_id: string;
  // The URL prefix every org-scoped page lives under (e.g. "tech-learning"
  // for /tech-learning/users) — see the [org] route segment. Null for
  // Super Admin, who isn't a member of any customer org.
  org_slug?: string | null;
  must_change_password?: boolean;
  team_id?: string | null;
  team_name?: string | null;
  profile_image_url?: string | null;
  phone?: string | null;
  location?: string | null;
  city?: string | null;
  country?: string | null;
  // Required (enforced server-side) only for Super Admin/Org Admin —
  // every other role may leave it blank.
  pincode?: string | null;
  timezone?: string | null;
  // Moodle-style "Preferred language" — which language's UI string
  // overrides (lib/ui-strings.ts) this user is resolved against. Null
  // means no preference set yet (resolved as the org's English
  // default). Separate from course/quiz {mlang} content (lib/mlang.ts),
  // which every viewer resolves the same way regardless of this field.
  preferred_language?: string | null;
  // Set only for non-Super-Admin — lets AuthGuard tell "trial ended, show
  // the upgrade screen" (org_status "suspended" + org_suspension_reason
  // "trial_expired") apart from a manual suspension.
  org_status?: string | null;
  org_suspension_reason?: string | null;
}

/** GET/PATCH /api/v1/learn/profile — the learner's own extended profile
 * fields (name/email/role/team come from User already; these are the
 * free-text ones, currently only surfaced so a module's "profile_field"
 * restriction (see ModuleRestriction) has something real to match). */
export interface LearnerProfile {
  name: string;
  email: string;
  team_name: string | null;
  role: string;
  phone: string | null;
  job_title: string | null;
  location: string | null;
  bio: string | null;
  country: string | null;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  must_change_password: boolean;
  role?: RoleName;
  org_slug?: string | null;
}

export interface Team {
  id: string;
  name: string;
  description: string | null;
  member_count: number;
}

export interface AppUser {
  id: string;
  firstname: string;
  lastname: string;
  full_name: string;
  username: string;
  email: string;
  role: RoleName;
  custom_role_id?: string | null;
  custom_role_name?: string | null;
  // None/absent = every capability (Super Admin / Org Admin). Otherwise
  // the exact set Team Lead or a custom role grants — see
  // backend/app/services/permission_service.py. Used to filter the
  // sidebar and admin buttons for a Team Lead or custom role; the real
  // enforcement is always server-side.
  capabilities?: string[] | null;
  status: "invited" | "active" | "suspended" | "deactivated";
  team_id: string | null; // this user's PRIMARY team only (see team_ids below)
  team_name: string | null;
  // The full, possibly-several-teams membership (a learner can be in
  // more than one team at once; team_id/team_name above is just the
  // primary — one of these). Always includes team_id when it's set.
  team_ids?: string[];
  team_names?: string[];
  // Only meaningful when role === "team_lead". null = sees/manages every
  // team in the org (the default); a list (possibly empty) = restricted
  // to exactly these team ids — see the backend's
  // User.managed_team_ids docstring.
  managed_team_ids?: string[] | null;
  city?: string | null;
  country?: string | null;
  pincode?: string | null;
  timezone?: string | null;
  phone?: string | null;
  job_title?: string | null;
  location?: string | null;
  bio?: string | null;
}

export interface BulkInviteResult {
  invited: number;
  skipped: string[];
  domain_rejected: string[];
  seat_limited: string[];
}

export type BulkEnrolColumnField = "none" | "username" | "email" | "country" | "role" | "group";

export interface BulkEnrolSkippedRow {
  row_number: number;
  reason: string;
}

export interface BulkEnrolGroupNotFoundRow {
  row_number: number;
  group_name: string;
}

export interface BulkEnrolEnrolledRow {
  user_id: string;
  name: string;
  email: string;
  promoted_to_teacher: boolean;
  group_name: string | null;
}

export interface BulkEnrolResult {
  total_rows: number;
  enrolled_count: number;
  promoted_to_teacher_count: number;
  grouped_count: number;
  enrolled: BulkEnrolEnrolledRow[];
  skipped: BulkEnrolSkippedRow[];
  groups_not_found: BulkEnrolGroupNotFoundRow[];
}

// Bulk UNenrol — same CSV/mapping shape as bulk-enrol above, minus the
// role/group columns (nothing left to set once someone's leaving).
export type BulkUnenrolColumnField = "none" | "username" | "email" | "country";

export interface BulkUnenrolSkippedRow {
  row_number: number;
  reason: string;
}

export interface BulkUnenrolRemovedRow {
  user_id: string;
  name: string;
  email: string;
}

export interface BulkUnenrolResult {
  total_rows: number;
  removed_count: number;
  removed: BulkUnenrolRemovedRow[];
  skipped: BulkUnenrolSkippedRow[];
}

export interface Category {
  id: string;
  name: string;
  color: string;
  description: string | null;
  // Nesting up to category_service.MAX_CATEGORY_DEPTH levels (4) —
  // null means top-level. Computed client-side into a depth/tree from
  // this flat list — see categories/page.tsx's buildCategoryTree.
  parent_id: string | null;
  course_count: number;
}

// ---------- Courses ----------
export type ModuleType = "watch" | "read" | "quiz" | "manual" | "scorm";

export type QuestionType = "mcq" | "true_false" | "short_answer";

/** One MCQ/TRUE_FALSE option — at least one of text/image_url is present
 * (a "picture quiz" option is just an option with an image and no text,
 * not a different shape). id is stable across reorders. */
export interface QuestionOption {
  id: string;
  text: string | null;
  // Only populated in the authoring view (QuestionOut) — needed so the
  // editor can round-trip an unchanged image back as QuestionInput's
  // image_key without re-uploading it. Absent/null for a learner.
  image_key?: string | null;
  image_url: string | null;
}

/** Authoring shape — includes the answer key. Mirrors
 * backend/app/schemas/question.py's QuestionOut. trigger_time_sec/
 * timer_seconds/points only matter for a WATCH module's in-video
 * questions — null/default on an ordinary QUIZ question. */
export interface QuizQuestion {
  id: string;
  type: QuestionType;
  text: string | null;
  image_key: string | null;
  image_url: string | null;
  options: QuestionOption[];
  correct_option_id: string | null;
  accepted_answers: string[];
  trigger_time_sec: number | null;
  timer_seconds: number | null;
  points: number;
}

/** What the authoring UI sends to create/replace a question — mirrors
 * QuestionIn. image_key/option image_key are set by uploading first via
 * POST /question-banks/images, then embedding the returned key here.
 * trigger_time_sec is required by the backend for every question on a
 * WATCH module (and rejected on a QUIZ module's) — see course_service's
 * update_module validation. Picture questions (image_key set, on the
 * question or any option) are rejected for WATCH modules too. */
export interface QuestionInput {
  type: QuestionType;
  text: string | null;
  image_key: string | null;
  options: { id: string; text: string | null; image_key: string | null }[];
  correct_option_id: string | null;
  accepted_answers: string[];
  trigger_time_sec?: number | null;
  timer_seconds?: number | null;
  points?: number;
}

/** One access condition on a module (Module.restrictions) — ALL of a
 * module's restrictions must pass before a learner can see/complete it.
 * Mirrors backend/app/schemas/course.py's ModuleRestrictionIn exactly. */
export type ModuleRestriction =
  | { type: "date_window"; opens_at: string | null; closes_at: string | null }
  | { type: "profile_field"; field: "country" | "location" | "job_title"; value: string }
  | { type: "module_score"; module_id: string; min_score: number }
  | { type: "group"; group_id: string };

export interface Module {
  id: string;
  title: string;
  type: ModuleType;
  position: number;
  required: boolean;
  threshold: number;
  // WATCH-only extra completion gate: min correct in-video answers,
  // alongside threshold (watched-%) above. Null = no such gate.
  video_question_min_correct: number | null;
  // Which language the learner's quiz/in-video-question language dropdown
  // (see lib/mlang.ts) opens on by default — an ISO 639-1 code from
  // lib/languages.ts, or null for "English". The learner can still switch
  // it themselves; this only picks the dropdown's starting value.
  default_quiz_language: string | null;
  // Retake control (QUIZ modules only, currently) — off means exactly
  // one attempt ever; on, retake_limit caps the TOTAL attempts allowed
  // (null = unlimited). See backend Module's docstring.
  retake_enabled: boolean;
  retake_limit: number | null;
  // Gradebook weight — how much this module counts toward the course's
  // weighted grade, relative to its other GRADABLE modules (a QUIZ
  // always; a SCORM module only when scorm_completion_graded is on).
  // Meaningless on any other module. See backend Module.weight docstring.
  weight: number;
  // Draft/published gate — a brand-new module starts false (hidden from
  // every learner) and flips true the first time it's explicitly saved,
  // or whenever this is set directly (manual publish/un-publish). See
  // the backend Module.published docstring.
  published: boolean;
  file_url: string | null;
  file_name: string | null;
  file_size_label: string | null;
  scorm_launch_path: string | null;
  scorm_version: string | null;
  // Moodle-style "Activity completion ▸ Add requirements" for SCORM
  // modules. Independently checkable, combined with AND semantics.
  // If all four are false, the backend falls back to completed-only.
  scorm_completion_view: boolean;
  scorm_completion_passed: boolean;
  scorm_completion_completed: boolean;
  scorm_completion_graded: boolean;
  instructions: string | null;
  skill_ids: string[];
  badge_ids: string[];
  certificate_enabled: boolean;
  certificate_template_id: string | null;
  certificate_name: string | null;
  questions: QuizQuestion[];
  restrictions: ModuleRestriction[];
}

export interface CourseListItem {
  id: string;
  title: string;
  category_id: string | null;
  category_name: string | null;
  duration_label: string;
  module_count: number;
  assigned_team_count: number;
  /** Everyone enrolled — direct/team assignment, Org Admins, and this
   * course's own teachers (same population as the Participants tab). */
  enrolled_count: number;
  opens_at: string | null;
  closes_at: string | null;
  cover_image_url: string | null;
  /** Draft/published gate — a brand-new course starts false (hidden from
   * every learner, even one it's already assigned to) until the admin
   * explicitly publishes it. See backend Course.published's docstring. */
  published: boolean;
  /** Rating badge for the course card — null until at least 3 people
   * (teacher/course-creator included) have rated the course; see
   * course_rating_service.MIN_RATERS_FOR_BADGE. */
  rating_average: number | null;
  rating_count: number;
  /** This course's Teacher(s) — lets the frontend show "View Course" on
   * this card to any of them, not just an Org Admin. */
  teacher_user_ids: string[];
}

/** One learner enrolled in a course — via their team or assigned directly —
 * with their own progress. From GET /courses/{id}/enrolled. */
export interface EnrolledLearner {
  user_id: string;
  name: string;
  email: string;
  team_name: string | null;
  via: "team" | "direct" | "admin" | "teacher";
  /** "learner" for everyone except this course's own Course Teacher —
   * an Org Admin listed here by default is still "learner" (they keep
   * their admin capabilities everywhere else; this just labels the row). */
  as_role: "learner" | "teacher";
  progress_pct: number;
  completed: boolean;
  /** Effective due date — their own override if one is set, else the
   * course's own closes_at, else null (no due date at all). */
  due_at: string | null;
  /** True when due_at came from a personal override, not the course default. */
  due_overridden: boolean;
  /** Which of this course's groups (see CourseGroup) this learner belongs
   * to, by name — display only. */
  group_names: string[];
  /** True when a CourseSuspension row currently covers this (course,
   * user) — see useCourseSuspensions/useSuspendParticipant. */
  suspended: boolean;
}

/** One period a participant was suspended from one course — see backend
 * CourseSuspension's docstring. A log, not a single toggle: history for
 * a learner on a course is exactly their list of these rows. */
export interface CourseSuspension {
  id: string;
  course_id: string;
  user_id: string;
  suspended_from: string;
  suspended_until: string | null;
  created_by: string;
  created_by_name: string;
  created_at: string;
  /** Whether THIS row is the one in effect right now. */
  active_now: boolean;
}

/** A course-scoped sub-group of enrolled learners — e.g. "Batch A" —
 * distinct from an org-wide Team (which is what a course gets ASSIGNED
 * to). Used to scope Participants/Gradebook by sub-group, to gate a
 * module to just this group (see ModuleRestriction's "group" type), and
 * for an optional group-wide due date that applies to every member who
 * doesn't already have their own personal due-date override. */
export interface CourseGroup {
  id: string;
  // Nullable now — a group can exist independent of any course (see
  // the org-wide Course Groups page / CourseGroupAdmin below) and be
  // assigned to one later. Always set in practice wherever this plain
  // CourseGroup shape is used (every existing per-course route already
  // filters to one course), only CourseGroupAdmin below actually sees it
  // as null.
  course_id: string | null;
  name: string;
  member_user_ids: string[];
  member_count: number;
  due_at: string | null;
}

/** Same shape, for the org-wide Course Groups page — GET/POST/PATCH/
 * DELETE /api/v1/course-groups — plus the assigned course's own title
 * (or null if independent/unassigned). */
export interface CourseGroupAdmin extends CourseGroup {
  course_title: string | null;
}

/** A portable course export file — from GET /courses/{id}/export, fed
 * back in via POST /courses/import's `file` field. Opaque on the
 * frontend — it's never read or rendered, just downloaded/uploaded as a
 * .json file — so this stays a loose shape rather than mirroring every
 * backend field. */
export type CourseExportFile = Record<string, unknown>;

/** Response from POST /courses/import. */
export interface CourseImportResult {
  course: Course;
  /** Anything the import couldn't carry over as-is — always lists file
   * content (a module's video/doc/SCORM package, the cover image) since
   * export never includes real bytes; may also list a category or
   * restriction reference that didn't resolve in this org. */
  warnings: string[];
}

/** One course on the learner's own Calendar page — their effective due
 * date plus just enough progress/status for "what's due this week". */
export interface CalendarItem {
  course_id: string;
  title: string;
  opens_at: string | null;
  due_at: string | null;
  progress_pct: number;
  completed: boolean;
  overdue: boolean;
}

export type LiveClassProvider = "bigbluebutton" | "zoom";
export type LiveClassTargetScope = "all" | "team" | "course" | "individual";
export type LiveClassStatus = "scheduled" | "live" | "ended";

/** A scheduled video session — see backend/app/models/live_class.py for
 * the full field reasoning. status is derived server-side, never stored. */
export interface LiveClass {
  id: string;
  title: string;
  description: string;
  provider: LiveClassProvider;
  scheduled_start: string;
  duration_minutes: number;
  target_scope: LiveClassTargetScope;
  course_id: string | null;
  course_title: string | null;
  team_id: string | null;
  team_name: string | null;
  user_ids: string[];
  recording_url: string | null;
  created_by: string;
  created_by_name: string | null;
  created_at: string;
  status: LiveClassStatus;
}

export interface LiveClassInput {
  title: string;
  description: string;
  provider: LiveClassProvider;
  scheduled_start: string;
  duration_minutes: number;
  target_scope: LiveClassTargetScope;
  course_id?: string | null;
  team_id?: string | null;
  user_ids?: string[];
  recording_url?: string | null;
}

export interface LiveClassJoin {
  join_url: string;
  is_host: boolean;
}

/** One column of the module-progress matrix — just enough to label it. */
export interface ModuleSummary {
  id: string;
  title: string;
  type: ModuleType;
  required: boolean;
}

export interface ModuleProgressCell {
  module_id: string;
  completed: boolean;
  score: number | null;
}

export interface LearnerModuleProgress {
  user_id: string;
  name: string;
  email: string;
  team_name: string | null;
  course_completed: boolean;
  /** Same order as CourseModuleProgress.modules. */
  cells: ModuleProgressCell[];
}

/** The Moodle-style "who completed which module" matrix. From
 * GET /courses/{id}/module-progress (Org Admin / Team Lead). */
export interface CourseModuleProgress {
  modules: ModuleSummary[];
  learners: LearnerModuleProgress[];
}

export interface Course extends CourseListItem {
  description: string | null;
  assigned_team_ids: string[];
  assigned_user_ids: string[];
  certificate_enabled: boolean;
  certificate_template_id: string | null;
  certificate_name: string | null;
  certificate_org_name: string | null;
  badge_ids: string[];
  /** When non-empty, the course completes the moment EVERY module in
   * this list is done, instead of the default "every required module
   * done" rule — can be one module or several. */
  completion_module_ids: string[];
  /** "all" (default) requires every module in completion_module_ids to be
   * done; "any" requires just one of them. Meaningless when
   * completion_module_ids is empty. */
  completion_mode: "all" | "any";
  /** When true, modules unlock one at a time in position order — a
   * learner can't open/complete module N+1 until module N is done. */
  sequential_unlock: boolean;
  /** Other courses that must be 100% complete before a learner can start
   * this one. Soft references (no FK) — validated at the API layer, same
   * pattern as assigned_team_ids/assigned_user_ids. Empty means no
   * prerequisite. See backend Course.prerequisite_course_ids. */
  prerequisite_course_ids: string[];
  /** Gradebook pass/fail cutoff — the weighted course grade (see
   * GradebookRow.weighted_grade) must be at least this percentage for a
   * learner to show as "Passed" there. See backend Course.pass_mark. */
  pass_mark: number;
  /** Fresh presigned URL, null when no cover image is set. */
  cover_image_url: string | null;
  modules: Module[];
  /** Enrolment methods, beyond the always-available manual assign above.
   * See backend Course model's own docstring on these five. */
  self_enrol_enabled: boolean;
  /** Empty = no country restriction. */
  self_enrol_allowed_countries: string[];
  self_enrol_required_course_id: string | null;
  /** Populated by the backend (not a real column) for display. */
  self_enrol_required_course_title: string | null;
  paid_enrol_enabled: boolean;
  /** Paise — null until an admin sets a price. */
  paid_enrol_price: number | null;
  /** This course's Teacher(s) — used client-side to decide whether to
   * show the ratings-moderation panel and the Participants per-row
   * Teacher/Learner toggle (Org Admin always sees both regardless of
   * this value). Settable directly from the Participants list. */
  teacher_user_ids: string[];
}

// ---- Course ratings & reviews ----------------------------------------

/** One review as the public list shows it — deliberately no reviewer
 * identity at all (see backend course_rating_service). */
export interface CourseRating {
  id: string;
  rating: number; // 1-5
  review_text: string | null;
  created_at: string;
}

export interface MyCourseRating extends CourseRating {
  updated_at: string;
}

export interface CourseRatingSummary {
  average: number | null; // null when there are zero ratings yet
  count: number;
  distribution: Record<number, number>; // {1: 0, 2: 1, 3: 0, 4: 2, 5: 9}
}

/** Moderation view only (Org Admin / course creator) — carries who
 * wrote it, unlike the public CourseRating above. */
export interface CourseRatingAdmin extends CourseRating {
  user_id: string;
  user_name: string;
  user_email: string;
}

export interface RatingEligibility {
  can_rate: boolean;
  reason: string | null;
}

/** A course's announcement board — see backend's
 * models/course_announcement.py. Flat list, no replies/threads. */
export interface CourseAnnouncement {
  id: string;
  title: string;
  body: string;
  is_hidden: boolean;
  comments_enabled: boolean;
  comment_count: number;
  author_name: string | null;
  created_at: string;
  updated_at: string;
}

/** One reply in an announcement's own discussion thread. */
export interface CourseAnnouncementComment {
  id: string;
  body: string;
  author_name: string | null;
  is_manager: boolean;
  created_at: string;
}

/** One course a learner isn't enrolled in yet but could self or paid-enrol
 * into — GET /courses/catalog. See backend CatalogCourseOut. */
export interface CatalogCourse {
  id: string;
  title: string;
  category_name: string | null;
  duration_label: string;
  cover_image_url: string | null;
  self_enrol_enabled: boolean;
  /** Null when self_enrol_enabled is false, or when eligible right now;
   * otherwise why self-enrol is currently blocked. */
  self_enrol_blocked_reason: string | null;
  paid_enrol_enabled: boolean;
  paid_enrol_price: number | null; // paise
}

/** One module that actually counts toward the weighted course grade —
 * see GradebookRow and backend course_service._is_gradable. */
export interface GradableModule {
  id: string;
  title: string;
  weight: number;
}

/** One learner's weighted/aggregate course grade. From
 * GET /courses/{id}/gradebook (Org Admin / Team Lead). */
export interface GradebookRow {
  user_id: string;
  name: string;
  email: string;
  team_name: string | null;
  graded_count: number;
  total_gradable: number;
  /** Null when graded_count is 0 — nothing to average yet, not a 0%. */
  weighted_grade: number | null;
  /** Null alongside weighted_grade; otherwise weighted_grade >= pass_mark. */
  passed: boolean | null;
}

export interface Gradebook {
  pass_mark: number;
  modules: GradableModule[];
  learners: GradebookRow[];
}

/** One row of the "kisne kya badla, kab" audit trail — see
 * app.models.audit_log.AuditLog on the backend. Org Admin only. */
export interface AuditLogEntry {
  id: string;
  actor_id: string | null;
  actor_name: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  entity_label: string;
  detail: string;
  course_id: string | null;
  created_at: string;
}

/** Paginated envelope the Audit Log page's GET returns: `items` is just
 * the current page, `total` is the full filtered count. */
export interface AuditLogPage {
  items: AuditLogEntry[];
  total: number;
  page: number;
  page_size: number;
}

/** Org-wide (or, for a Team Lead, team-scoped) headline numbers for the
 * Reports page. From GET /reports (Org Admin / Team Lead). */
export interface ReportOverview {
  total_learners: number;
  total_courses: number;
  avg_completion_pct: number;
  not_started_pct: number;
  certificates_issued: number;
  quiz_attempts_total: number;
  quiz_pass_rate: number | null;
}

/** One course's row in the Reports performance table. */
export interface CoursePerformance {
  course_id: string;
  title: string;
  published: boolean;
  enrolled_count: number;
  completed_count: number;
  completion_pct: number | null;
  avg_grade: number | null;
  pass_rate: number | null;
  certificates_issued: number;
}

/** One day's activity in the Reports trend chart. */
export interface ActivityPoint {
  date: string;
  modules_completed: number;
  quiz_attempts: number;
  certificates_issued: number;
}

export interface Reports {
  overview: ReportOverview;
  courses: CoursePerformance[];
  trend: ActivityPoint[];
}

// The 4 new "All Reports" report types — see
// backend/app/schemas/admin_report.py's own module docstring. "Combine
// Reports" (the page's 5th tab) reuses Reports above unchanged.
export interface CourseProgressModule {
  id: string;
  title: string;
}
export type CourseProgressStatus = "not_started" | "in_progress" | "completed";
export interface CourseProgressRow {
  user_id: string;
  name: string;
  email: string;
  status: CourseProgressStatus;
  module_complete: Record<string, boolean>;
  avg_score: number | null;
}
export interface CourseProgressReport {
  course_id: string;
  course_title: string;
  modules: CourseProgressModule[];
  rows: CourseProgressRow[];
}

export interface CertificateGivenRow {
  user_id: string;
  name: string;
  email: string;
  course_id: string;
  course_title: string;
  issued_at: string;
  code: string;
}

export interface ResourceUsedRow {
  course_id: string;
  course_title: string;
  module_id: string;
  resource_name: string;
  enrolled_count: number;
  downloaded_count: number;
  download_pct: number | null;
  last_downloaded_at: string | null;
}

export interface SkillAchievementRow {
  course_id: string;
  course_title: string;
  user_id: string;
  name: string;
  email: string;
  skill_names: string[];
}

// "free" is what a self-registered org's plan reads as while it's on its
// trial (set at registration — see auth.py) — not purchasable, never
// shown on the pricing/checkout screen (PlanPrice below only ever lists
// starter/growth/enterprise). A Super Admin can also set it by hand for
// an org created directly.
export type OrgPlan = "free" | "starter" | "growth" | "enterprise";
export type OrgStatus = "active" | "trial" | "suspended";
// Schema-per-tenant rollout (Organizations page's "Create schema"
// button) — see backend's SchemaProvisionStatus docstring. "pending" =
// never provisioned (old shared-table path, same as every org before
// this feature existed); "provisioning" = the button's action is
// running right now; "ready" = has its own schema, routing to it;
// "failed" = a previous attempt didn't finish cleanly, safe to retry.
export type SchemaProvisionStatus = "pending" | "provisioning" | "ready" | "failed";

export interface Org {
  id: string;
  name: string;
  slug: string;
  plan: OrgPlan;
  status: OrgStatus;
  user_limit: number;
  course_limit: number | null; // null = unlimited (Enterprise's plan default)
  allowed_domains: string[];
  created_at: string;
  industry: string | null;
  timezone: string;
  contact_email: string | null;
  logo_url: string | null;
  allow_custom_username: boolean;
  // Leaderboard point defaults — see Recognition page's Leaderboard tab,
  // "Points settings". A specific course/module can override these; see
  // use-point-rules.ts.
  default_module_points: number;
  default_course_points: number;
  default_perfect_quiz_points: number;
  referral_points: number;
  user_count: number;
  admin_id: string | null;
  admin_name: string | null;
  admin_email: string | null;
  // Licensing — null for an org Super Admin created directly (no trial).
  // See backend's Org model docstring; the Pilots page and the
  // trial-ended screen derive "N days left"/"Expired" from this
  // client-side rather than the backend precomputing it.
  trial_ends_at: string | null;
  suspension_reason: string | null;
  schema_status: SchemaProvisionStatus;
  schema_name: string | null;
  // This org's own Razorpay account — for paid course enrolment (the org
  // selling to its own learners), separate from the platform's own
  // Razorpay account used for subscription billing. Secrets never
  // round-trip; only whether one is currently set.
  razorpay_key_id: string | null;
  razorpay_key_secret_set: boolean;
  razorpay_webhook_secret_set: boolean;
  // This org's own GST/billing details — "Billed to" on its own
  // subscription invoice.
  gstin: string | null;
  billing_address: string | null;
  city: string | null;
  pincode: string | null;
  country: string | null;
  billing_state: string | null;
  // This org's own Live Classes provider credentials (BigBlueButton
  // server + Zoom Server-to-Server OAuth app) — same
  // never-round-trips-the-secret convention as the Razorpay fields
  // above. See Org model's docstring; each org brings its own, there's
  // no platform-wide shared credential.
  bbb_server_url: string | null;
  bbb_shared_secret_set: boolean;
  zoom_account_id: string | null;
  zoom_client_id: string | null;
  zoom_client_secret_set: boolean;
  // Org-Admin-requests / Super-Admin-approves "Deactivate / Delete"
  // workflow — all null means no request is in motion. Once
  // deletion_approved_at is set the org is already suspended;
  // deletion_eligible_at is when the Organizations page starts
  // prompting the Super Admin to permanently delete it (they can force
  // it sooner).
  deletion_requested_at: string | null;
  deletion_request_note: string | null;
  deletion_approved_at: string | null;
  deletion_eligible_at: string | null;
  // Org Admin's public marketing page builder — see use-landing-page.ts.
  // False until the Org Admin explicitly turns it on; a bare /{slug} URL
  // falls back to /login whenever this is false (or the org isn't found).
  landing_page_enabled: boolean;
}

// --- Organization landing page builder (Org Admin: Settings > Landing page) ---

export type LandingPageSectionType =
  | "navbar"
  | "hero"
  | "feature"
  | "cta"
  | "footer"
  | "stats"
  | "testimonials"
  | "logo_cloud"
  | "faq"
  | "gallery"
  | "video"
  | "team"
  | "curriculum";

// `data`'s shape is deliberately untyped here — each of the 12 section
// types has its own fields (and some, like gallery/testimonials/team,
// hold a list of sub-items each with their own image), and the builder
// form + public renderer for a given type are the only two places that
// need to agree on its shape. The one convention the backend enforces:
// any image lives under a "..._key" field (however deeply nested), and
// the API adds a matching "..._url" alongside it on every read — see
// LandingPageSection components for the per-type field lists actually
// used.
export interface LandingPageSection {
  id: string;
  type: LandingPageSectionType;
  position: number;
  data: Record<string, unknown>;
}

export interface LandingPageBuilderData {
  enabled: boolean;
  sections: LandingPageSection[];
}

export interface PublicLandingPage {
  org_name: string;
  org_logo_url: string | null;
  sections: LandingPageSection[];
}

export interface PlatformSettings {
  allow_self_serve_signup: boolean;
  maintenance_mode: boolean;
  debug_mode: boolean;
  trial_days: number;
  price_starter_monthly: number;
  price_growth_monthly: number;
  price_enterprise_monthly: number;
  // Per-plan seat/course quota overrides — null = not customized, so the
  // plan uses its built-in default (PLAN_DEFAULT_LIMITS below). See
  // backend PlatformSettings model's docstring on these columns.
  user_limit_free: number | null;
  user_limit_starter: number | null;
  user_limit_growth: number | null;
  user_limit_enterprise: number | null;
  course_limit_free: number | null;
  course_limit_starter: number | null;
  course_limit_growth: number | null;
  course_limit_enterprise: number | null;
  razorpay_key_id: string | null;
  razorpay_key_secret_set: boolean;
  razorpay_webhook_secret_set: boolean;
  // null = not configured yet ("show every country" everywhere this is
  // read) — see PlatformStatus.countries, which is the already-resolved
  // list a public form actually renders from.
  allowed_countries: string[] | null;
  // Seller details for the subscription GST invoice — see backend
  // PlatformSettings model's docstring. None/unconfigured still
  // produces an invoice, just without a GSTIN/tax line.
  company_legal_name: string | null;
  company_address: string | null;
  company_city: string | null;
  company_pincode: string | null;
  company_gstin: string | null;
  company_country: string | null;
  company_state: string | null;
  // Plain contact line shown on Platform Settings — nothing else reads
  // this yet.
  support_email: string | null;
  // Both OFF by default — until turned on, checkout charges exactly a
  // plan's own price, and every invoice's corresponding line reads "—".
  gst_enabled: boolean;
  gst_rate_percent: number;
  gateway_fee_enabled: boolean;
  gateway_fee_percent: number;
  hsn_sac_code: string;

  // --- Branding: the public /login and /register pages. Every field
  // null/default = unconfigured, same convention as allowed_countries
  // above — the pages fall back to today's hardcoded copy. Also exposed
  // (read-only, publicly) via PlatformStatus.branding below, since those
  // pages render before anyone has signed in.
  brand_name: string | null;
  brand_logo_url: string | null;
  brand_panel_position: "left" | "right";
  brand_tagline: string | null;
  brand_features: string[] | null;
  brand_copyright: string | null;
  show_brand_panel_on_register: boolean;
  login_headline: string | null;
  login_subtext: string | null;
  login_email_label: string | null;
  login_email_placeholder: string | null;
  login_password_label: string | null;
  login_password_placeholder: string | null;
  login_button_text: string | null;
  login_footer_prompt: string | null;
  login_footer_link_text: string | null;
  register_org_headline: string | null;
  register_org_subtext: string | null;
  register_org_button_text: string | null;
  register_user_headline: string | null;
  register_user_subtext: string | null;
  register_user_button_text: string | null;
  register_footer_prompt: string | null;
  register_footer_link_text: string | null;
}

/** The subset of PlatformSettings' branding fields the public
 * /platform-status endpoint exposes — see PlatformStatus.branding below. */
export interface Branding {
  brand_name: string | null;
  brand_logo_url: string | null;
  brand_panel_position: "left" | "right";
  brand_tagline: string | null;
  brand_features: string[] | null;
  brand_copyright: string | null;
  show_brand_panel_on_register: boolean;
  login_headline: string | null;
  login_subtext: string | null;
  login_email_label: string | null;
  login_email_placeholder: string | null;
  login_password_label: string | null;
  login_password_placeholder: string | null;
  login_button_text: string | null;
  login_footer_prompt: string | null;
  login_footer_link_text: string | null;
  register_org_headline: string | null;
  register_org_subtext: string | null;
  register_org_button_text: string | null;
  register_user_headline: string | null;
  register_user_subtext: string | null;
  register_user_button_text: string | null;
  register_footer_prompt: string | null;
  register_footer_link_text: string | null;
}

// ---------- Billing (self-serve trial -> paid license) ----------
export interface PlanPrice {
  plan: OrgPlan;
  monthly_price: number; // paise — the plan's own base price
  // Computed from today's GST/gateway-fee toggle+rate — informational
  // only, so the upgrade screen never surprises with a bigger charge
  // than shown. Both 0 when that charge is currently disabled.
  gst_amount: number;
  gateway_fee_amount: number;
  total_amount: number; // monthly_price + gst_amount + gateway_fee_amount — what checkout actually charges right now
  user_limit: number;
  course_limit: number | null; // null = unlimited (Enterprise)
}

export interface Pricing {
  trial_days: number;
  razorpay_key_id: string | null;
  plans: PlanPrice[];
}

export interface CheckoutOut {
  // Both null when activated=true below — a 100%-off coupon skipped
  // Razorpay entirely, so there's no order to hand to the Checkout
  // widget.
  razorpay_order_id: string | null;
  razorpay_key_id: string | null;
  amount: number; // paise — total actually charged
  base_amount: number;
  gst_amount: number;
  gateway_fee_amount: number;
  discount_amount: number; // paise — 0 whenever no coupon was applied; gst/gateway_fee are already computed net of this
  currency: string;
  plan: OrgPlan;
  // true = the plan is already active, no Razorpay step needed (amount
  // came to 0). false = proceed to Razorpay Checkout as normal with
  // razorpay_order_id/razorpay_key_id above.
  activated: boolean;
}

/** POST /billing/checkout body — coupon_code is optional, most
 * checkouts have no coupon. */
export interface CheckoutRequest {
  plan: OrgPlan;
  coupon_code?: string;
}

/** POST /billing/coupons/validate — live "Apply coupon" feedback on
 * the upgrade screen, before committing to checkout. */
export interface CouponValidateOut {
  valid: boolean;
  discount_amount: number; // paise, computed against the plan's current base price
  message: string | null; // set when valid is false — safe to show directly
}

export interface VerifyPaymentOut {
  activated: boolean;
  plan: OrgPlan;
}

export type OrgPaymentStatus = "created" | "paid" | "failed";

/** One row of an org's billing history — GET /api/v1/orgs/{id}/payments.
 * An empty list means this org has never been through self-checkout:
 * either it's still on its original free trial, or a Super Admin
 * activated it manually (activate-license writes no row here on
 * purpose — see the backend's OrgPayment model docstring). */
/** POST /orgs/{id}/provision-schema's response — see use-orgs.ts's
 * useProvisionOrgSchema and Organizations page's "Create schema" button. */
export interface TableCopyReport {
  table_name: string;
  source_count: number;
  target_count: number;
  ok: boolean;
}
export interface SchemaProvisionResult {
  ok: boolean;
  org: Org;
  tables: TableCopyReport[];
  error: string | null;
}

export interface OrgPayment {
  id: string;
  plan: OrgPlan;
  amount: number; // paise — the TOTAL charged ((base - discount) + gst + gateway fee)
  base_amount: number;
  gst_amount: number;
  gateway_fee_amount: number;
  discount_amount: number; // paise — 0 whenever no coupon was applied
  currency: string;
  // Both null for a checkout that skipped Razorpay entirely — its total
  // came to exactly 0 (a 100%-off coupon) — see CheckoutOut's own docstring.
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  status: OrgPaymentStatus;
  created_at: string;
  paid_at: string | null;
}

export type CourseEnrolmentPaymentStatus = "created" | "paid" | "failed";

/** One row of the Org Admin's org-wide "Course Billing" page — GET
 * /api/v1/courses/enrol-payments. Mirrors OrgPayment above, just for
 * course enrolments instead of the org's own subscription: who paid,
 * for which course, and which coupon (if any) they used. */
export interface CourseEnrolmentPaymentAdmin {
  id: string;
  course_id: string;
  course_title: string;
  user_id: string;
  user_name: string;
  user_email: string;
  amount: number; // paise
  discount_amount: number;
  coupon_code: string | null;
  currency: string;
  // Null for a checkout that skipped Razorpay entirely (100%-off
  // coupon) — see CourseEnrolCheckoutOut's own docstring.
  razorpay_order_id: string | null;
  status: CourseEnrolmentPaymentStatus;
  created_at: string;
  paid_at: string | null;
}

// ---------- Coupons (org-subscription + course-enrolment) ----------
export type DiscountType = "percent" | "flat";

/** The Super Admin's own org-subscription coupon — POST/GET/PATCH
 * /api/v1/billing/coupons. */
export interface Coupon {
  id: string;
  code: string;
  discount_type: DiscountType;
  discount_value: number; // 1-100 for percent, paise for flat
  applicable_plans: string[]; // empty = every plan
  applicable_org_ids: string[]; // empty = every org
  starts_at: string | null;
  ends_at: string | null;
  max_redemptions: number | null;
  per_org_limit: number | null;
  active: boolean;
  created_at: string;
  redemption_count: number;
}

export interface CouponCreate {
  code: string;
  discount_type: DiscountType;
  discount_value: number;
  applicable_plans?: string[];
  applicable_org_ids?: string[];
  starts_at?: string | null;
  ends_at?: string | null;
  max_redemptions?: number | null;
  per_org_limit?: number | null;
  active?: boolean;
}

export type CouponUpdate = Partial<Omit<CouponCreate, "code">>;

export interface CouponRedemption {
  id: string;
  org_id: string;
  org_name: string;
  payment_id: string;
  discount_amount: number;
  redeemed_at: string;
}

export type CourseCouponScope = "course" | "org_wide";

/** An Org Admin's own course-enrolment coupon — POST/GET/PATCH
 * /api/v1/courses/coupons. */
export interface CourseCoupon {
  id: string;
  org_id: string;
  code: string;
  discount_type: DiscountType;
  discount_value: number;
  scope: CourseCouponScope;
  course_id: string | null;
  starts_at: string | null;
  ends_at: string | null;
  max_redemptions: number | null;
  per_user_limit: number | null;
  active: boolean;
  created_at: string;
  redemption_count: number;
}

export interface CourseCouponCreate {
  code: string;
  discount_type: DiscountType;
  discount_value: number;
  scope: CourseCouponScope;
  course_id?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  max_redemptions?: number | null;
  per_user_limit?: number | null;
  active?: boolean;
}

export type CourseCouponUpdate = Partial<Omit<CourseCouponCreate, "code" | "scope" | "course_id">>;

export interface CourseCouponRedemption {
  id: string;
  course_id: string;
  user_id: string;
  user_name: string;
  payment_id: string;
  discount_amount: number;
  redeemed_at: string;
}

/** One row of a learner's own paid-course-enrolment history — their
 * "Payments" page. */
export interface CourseEnrolmentPayment {
  id: string;
  course_id: string;
  course_title: string;
  amount: number; // paise — already net of discount_amount
  discount_amount: number; // paise — 0 whenever no coupon was applied
  currency: string;
  razorpay_payment_id: string | null;
  status: "created" | "paid" | "failed";
  created_at: string;
  paid_at: string | null;
}

export interface CourseEnrolCheckoutOut {
  // Both null when enrolled=true below — a 100%-off coupon skipped
  // Razorpay entirely, so there's no order to hand to the Checkout
  // widget.
  razorpay_order_id: string | null;
  razorpay_key_id: string | null;
  amount: number; // paise — total actually charged, already net of discount_amount
  discount_amount: number;
  currency: string;
  course_id: string;
  // true = already enrolled, no Razorpay step needed (amount came to
  // 0). false = proceed to Razorpay Checkout as normal with
  // razorpay_order_id/razorpay_key_id above.
  enrolled: boolean;
}

/** POST /courses/{id}/enrol/checkout body. */
export interface CourseEnrolCheckoutRequest {
  coupon_code?: string;
}

/** POST /courses/{id}/enrol/coupons/validate — live "Apply coupon"
 * feedback on the course checkout screen, before committing. */
export interface CourseCouponValidateOut {
  valid: boolean;
  discount_amount: number;
  message: string | null;
}

/** What the public, unauthenticated GET /api/v1/orgs/platform-status
 * returns — a narrower view than PlatformSettings, fetchable before
 * anyone has logged in. */
export interface PlatformStatus {
  maintenance_mode: boolean;
  debug_mode: boolean;
  // Already resolved server-side (Super Admin's allowed_countries, or
  // every country if that's unconfigured) — the registration page's
  // Country <select> renders this list directly, no further filtering.
  countries: string[];
  // Login/register page text + logo — see Branding's own docstring on
  // why this is safe to expose unauthenticated.
  branding: Branding;
}

export interface SuperAdmin {
  id: string;
  name: string;
  email: string;
}

// ---------- Skills / Badges / Certificate templates ----------
export interface Skill {
  id: string;
  name: string;
  module_count: number;
}

/** Mirrors the backend's BadgeCriteria enum exactly (backend/app/models/badge.py).
 * `value`'s meaning depends on which of these is picked — see recognition.ts's
 * badgeCriteriaLabel for the human-readable hint per criteria. */
export type BadgeCriteria = "streak" | "category_complete" | "perfect_scores" | "team_rank_pct" | "course_complete";

export interface Badge {
  id: string;
  name: string;
  criteria: BadgeCriteria;
  value: string;
  color: string;
}

export type CertSize = "landscape" | "portrait";

export interface CertTemplate {
  id: string;
  name: string;
  background_url: string | null;
  size: CertSize;
  accent_color: string;
  show_header: boolean;
  header_text: string;
  fields: Record<string, unknown>;
  field_positions: Record<string, unknown>;
  field_font_sizes: Record<string, unknown>;
}

/** A course assigned to the logged-in learner, with their own progress. */
export interface MyCourse extends CourseListItem {
  progress_pct: number;
  /** True when an incomplete prerequisite course blocks this one — visible
   * but inert, same philosophy as a locked module. */
  locked: boolean;
  /** Human-readable reason for the lock above (null when not locked). */
  locked_reason: string | null;
}

export type ModuleKind = "watch" | "read" | "quiz" | "manual" | "scorm";

/** A module as a learner sees it — quiz questions have no answers. */
export interface LearnerModule {
  id: string;
  title: string;
  type: ModuleKind;
  position: number;
  required: boolean;
  threshold: number;
  video_question_min_correct: number | null;
  // See Module.default_quiz_language above — this is the dropdown's
  // starting value, not a restriction on which languages are offered.
  default_quiz_language: string | null;
  file_url: string | null;
  file_name: string | null;
  file_size_label: string | null;
  scorm_launch_path: string | null;
  scorm_version: string | null;
  // See the same fields on Module — read by the learner-facing SCORM
  // player to know whether to auto-complete on open (scorm_completion_view).
  scorm_completion_view: boolean;
  scorm_completion_passed: boolean;
  scorm_completion_completed: boolean;
  scorm_completion_graded: boolean;
  instructions: string | null;
  skill_count: number;
  /** No answer key — mirrors QuestionLearnerOut. trigger_time_sec/
   * timer_seconds are included (unlike the answer key) so the WATCH
   * player knows when to pause and whether to run a countdown. */
  questions: {
    id: string;
    type: QuestionType;
    text: string | null;
    image_url: string | null;
    options: QuestionOption[];
    trigger_time_sec: number | null;
    timer_seconds: number | null;
    points: number;
  }[];
  completed: boolean;
  /** Best score (QUIZ) or furthest watched-% (WATCH) recorded so far —
   * null until there's a qualifying attempt. */
  score: number | null;
  /** True when sequential_unlock blocks this module OR any of its own
   * restrictions isn't satisfied yet. file_url/questions are already
   * stripped by the backend when this is true. */
  locked: boolean;
  /** Human-readable reason for the lock above (null when not locked) —
   * comes straight from the backend, so the frontend never re-derives it. */
  lock_reason: string | null;
  /** Retake settings (QUIZ modules only) plus how many attempts this
   * learner has already made — see backend Module's docstring.
   * retake_limit null means unlimited. attempts_used is 0 before the
   * first attempt. */
  retake_enabled: boolean;
  retake_limit: number | null;
  attempts_used: number;
  /** WATCH modules only — lets the player resume exactly where the
   * learner left off (reload / new tab / fresh login): the furthest
   * point actually reached, and which in-video questions were already
   * answered this attempt (skip these on replay instead of re-asking).
   * Both reset to 0/[] by an explicit retake. */
  watch_furthest_pct: number;
  watch_answered_question_ids: string[];
  /** SCORM modules only — the package's own last-saved CMI data model
   * (key -> string value), so the player can seed its API with it on
   * mount and the package resumes itself from there. {} until the
   * package has ever called LMSCommit/Commit. Reset to {} by an
   * explicit retake. */
  scorm_cmi: Record<string, string>;
}

/** One assigned course, learner-safe. From GET /api/v1/courses/mine/{id}. */
export interface LearnerCourse extends MyCourse {
  description: string | null;
  modules: LearnerModule[];
  completed_module_count: number;
}

/** Response from POST /courses/mine/{course_id}/modules/{module_id}/complete. */
export interface CompleteResult {
  progress: number;
  course_completed: boolean;
  certificate_code: string | null;
  /** Populated only when the WATCH module had in-video questions —
   * per-question correctness, same shape as QuizResult.results. */
  video_question_results: QuizQuestionResult[];
  /** Raw marks for those in-video questions ("earned 2/3 marks") — null
   * when the module had none. */
  video_earned_points: number | null;
  video_total_points: number | null;
  /** Same retake bookkeeping as QuizResult, for a WATCH module's in-video
   * questions — meaningless (left at the defaults) for a module with no
   * in-video questions. */
  attempts_used: number;
  attempts_remaining: number | null;
  retake_allowed: boolean;
}

/** Response from PATCH .../modules/{id}/watch-progress and POST
 * .../modules/{id}/watch-retake — the learner's persisted WATCH-module
 * resume state right after this call. */
export interface WatchProgressState {
  furthest_pct: number;
  answered_question_ids: string[];
  attempt_number: number;
}

/** Response from PATCH .../modules/{id}/scorm-progress and POST
 * .../modules/{id}/scorm-retake — the learner's persisted SCORM-module
 * resume state right after this call. */
export interface ScormProgressState {
  cmi: Record<string, string>;
  attempt_number: number;
}

/** One answer to one question, submitted by question_id (not position) —
 * mirrors QuizAnswerIn. option_id answers MCQ/TRUE_FALSE, text answers
 * SHORT_ANSWER. */
export interface QuizAnswer {
  question_id: string;
  option_id?: string | null;
  text?: string | null;
}

export interface QuizQuestionResult {
  question_id: string;
  picked_option_id: string | null;
  picked_text: string | null;
  correct_option_id: string | null;
  correct: boolean;
}

/** Response from POST /courses/mine/{course_id}/modules/{module_id}/quiz. */
export interface QuizResult {
  score: number;
  passed: boolean;
  threshold: number;
  results: QuizQuestionResult[];
  /** Raw marks alongside score's percent — "earned 3/5 marks". */
  earned_points: number;
  total_points: number;
  progress: number;
  course_completed: boolean;
  certificate_code: string | null;
  /** How many attempts (this one included) on this module so far, and
   * whether another is allowed — see backend Module's retake docstring.
   * attempts_remaining is null when retakes are unlimited. */
  attempts_used: number;
  attempts_remaining: number | null;
  retake_allowed: boolean;
}

/** One question's answer on one attempt, as it was snapshotted at submit
 * time — mirrors QuizAttemptAnswerOut. Survives the question being edited
 * or deleted later. */
export interface QuizAttemptAnswer {
  question_id: string;
  question_type: QuestionType;
  question_text: string | null;
  options: { id: string; text: string | null }[];
  picked_option_id: string | null;
  picked_option_text: string | null;
  picked_text: string | null;
  correct_option_id: string | null;
  correct_option_text: string | null;
  accepted_answers: string[];
  correct: boolean;
  /** This question's own weight — null on an attempt recorded before
   * per-question points existed. */
  points: number | null;
}

/** One learner's one submission of one quiz module — every attempt, pass
 * or fail. From GET /courses/{id}/quiz-attempts (Org Admin / Team Lead
 * only). Mirrors QuizAttemptOut. */
export interface QuizAttempt {
  id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  module_id: string;
  module_title: string;
  score: number;
  passed: boolean;
  /** Raw marks alongside score's percent — null on an attempt recorded
   * before per-question points existed. */
  earned_points: number | null;
  total_points: number | null;
  created_at: string;
  answers: QuizAttemptAnswer[];
}

/** A per-learner exception to a quiz module's retake_limit — "give THIS
 * learner N extra attempts" without changing the module for anyone else.
 * From GET /courses/{id}/attempt-overrides (Org Admin / Team Lead); set
 * via PUT /courses/{id}/modules/{module_id}/attempt-overrides/{user_id}
 * (Org Admin only). Only rows with extra_attempts > 0 are ever listed. */
export interface AttemptOverride {
  module_id: string;
  user_id: string;
  extra_attempts: number;
}

export type ProfileFieldType = "input" | "textarea" | "checkbox" | "radio" | "select" | "datetime";

/** Org-admin-defined custom profile field. Mirrors ProfileFieldOut. */
export interface ProfileField {
  id: string;
  shortname: string;
  name: string;
  field_type: ProfileFieldType;
  options: string[];
  required: boolean;
  sortorder: number;
}

/** A field definition plus one user's current value for it. Mirrors
 * ProfileFieldValueOut — used both for a user's own custom-field form
 * and an admin's "view this user" screen. */
export interface ProfileFieldValue extends ProfileField {
  value: string | null;
}

export type CourseFieldType = ProfileFieldType;

/** Org-admin-defined custom course field — same shape as ProfileField,
 * for courses instead of users. Mirrors CourseFieldOut. */
export interface CourseField {
  id: string;
  shortname: string;
  name: string;
  field_type: CourseFieldType;
  options: string[];
  required: boolean;
  sortorder: number;
}

// ---- Support tickets (Org Admin <-> Super Admin helpdesk) ----
export type SupportTicketCategory = "query" | "complaint" | "technical" | "billing" | "other";
export type SupportTicketPriority = "low" | "medium" | "high" | "urgent";
export type SupportTicketStatus = "open" | "resolved";

export const supportCategoryLabel: Record<SupportTicketCategory, string> = {
  query: "Query", complaint: "Complaint", technical: "Technical", billing: "Billing", other: "Other",
};
export const supportPriorityLabel: Record<SupportTicketPriority, string> = {
  low: "Low", medium: "Medium", high: "High", urgent: "Urgent",
};

export interface SupportTicket {
  id: string;
  subject: string;
  category: SupportTicketCategory;
  priority: SupportTicketPriority;
  status: SupportTicketStatus;
  raised_by_name: string | null;
  message_count: number;
  org_id: string;
  org_name: string;
  org_slug: string;
  created_at: string;
  updated_at: string;
}

export interface SupportTicketMessage {
  id: string;
  body: string;
  author_name: string | null;
  is_super_admin: boolean;
  created_at: string;
}

// ---- Usage monitoring (Super Admin) ----
export interface ServerHealth {
  cpu_percent: number;
  ram_percent: number;
  ram_used_mb: number;
  ram_total_mb: number;
  disk_percent: number;
  disk_used_gb: number;
  disk_total_gb: number;
}

export interface OrgUsage {
  org_id: string;
  org_name: string;
  org_slug: string;
  plan: OrgPlan;
  status: OrgStatus;
  user_count: number;
  user_limit: number;
  storage_mb: number;
  storage_limit_mb: number;
  storage_percent: number;
  requests_today: number;
  avg_response_ms: number;
  active_users_today: number;
}

export interface UsageSeriesPoint {
  date: string;
  value: number;
}

export interface StorageBreakdownItem {
  type: string;
  bytes: number;
}

export interface OrgUsageDetail {
  org_id: string;
  org_name: string;
  org_slug: string;
  plan: OrgPlan;
  status: OrgStatus;
  user_count: number;
  user_limit: number;
  storage_mb: number;
  storage_limit_mb: number;
  storage_percent: number;
  storage_breakdown: StorageBreakdownItem[];
  dau_trend: UsageSeriesPoint[];
  request_trend: UsageSeriesPoint[];
  live_class_count: number;
  live_class_minutes: number;
  whatsapp_messages: number;
}

// ---------- Independent Assessment Management System (Phase 4: admin UI) ----------
// Mirrors backend/app/schemas/assessment.py, assessment_assignment.py and
// assessment_attempt.py field-for-field. QuestionType is shared with
// Module quizzes (lib/types.ts's own QuestionType above) plus the new
// "file_upload" member (assessment-only, never auto-evaluated).
export type AssessmentQuestionType = QuestionType | "file_upload";

export type AssessmentStatus = "draft" | "published" | "archived";
export type ResultVisibility = "immediate" | "later";
export type MultiAttemptRule = "highest" | "latest" | "first";

export interface AssessmentQuestionOption {
  id: string;
  text: string | null;
  image_key?: string | null;
}

export interface AssessmentQuestion {
  id: string;
  position: number;
  type: AssessmentQuestionType;
  text: string | null;
  image_key: string | null;
  options: AssessmentQuestionOption[];
  correct_option_id: string | null;
  accepted_answers: string[];
  points: number;
  negative_marks: number | null;
}

/** What the builder sends on create/update — a question has no stable
 * `id` here (full delete-and-recreate on every save, same as a Module
 * quiz — see assessment_service.update_assessment's own docstring). */
export interface AssessmentQuestionInput {
  type: AssessmentQuestionType;
  text: string | null;
  image_key: string | null;
  options: { id: string; text: string | null; image_key: string | null }[];
  correct_option_id: string | null;
  accepted_answers: string[];
  points: number;
  negative_marks: number | null;
}

export interface AssessmentSettings {
  passing_marks: number;
  duration_minutes: number | null;
  max_attempts: number;
  negative_marking: boolean;
  negative_marks_per_wrong: number;
  shuffle_questions: boolean;
  result_visibility: ResultVisibility;
  allow_answer_review: boolean;
  multi_attempt_rule: MultiAttemptRule;
}

export interface AssessmentInput extends AssessmentSettings {
  name: string;
  description: string | null;
  instructions: string | null;
  category_id: string | null;
  skill_ids: string[];
  cert_template_id: string | null;
  questions: AssessmentQuestionInput[];
}

export interface Assessment extends AssessmentSettings {
  id: string;
  name: string;
  description: string | null;
  instructions: string | null;
  category_id: string | null;
  status: AssessmentStatus;
  version: number;
  skill_ids: string[];
  cert_template_id: string | null;
  total_marks: number;
  questions: AssessmentQuestion[];
}

export interface AssessmentSummary {
  id: string;
  name: string;
  status: AssessmentStatus;
  version: number;
  passing_marks: number;
  total_marks: number;
  question_count: number;
  category_id: string | null;
}

export type AssignmentStatus = "draft" | "published";
export type AssignmentTargetType = "all_users" | "team" | "group" | "course" | "user";

export interface AssignmentTarget {
  id: string;
  target_type: AssignmentTargetType;
  target_id: string | null;
}

export interface AssignmentTargetInput {
  target_type: AssignmentTargetType;
  target_id: string | null;
}

export interface AssessmentAssignmentInput {
  start_at: string | null;
  due_at: string | null;
  end_at: string | null;
  late_submission_allowed: boolean;
  max_attempts_override: number | null;
  targets: AssignmentTargetInput[];
}

export interface AssessmentAssignment {
  id: string;
  assessment_id: string;
  status: AssignmentStatus;
  // Derived server-side from status+dates — "draft"/"closed"/"scheduled"/"active".
  availability_state: string;
  start_at: string | null;
  due_at: string | null;
  end_at: string | null;
  late_submission_allowed: boolean;
  max_attempts_override: number | null;
  targets: AssignmentTarget[];
  eligible_user_count: number;
  created_at: string;
}

export type AttemptStatus =
  | "in_progress" | "submitted" | "passed" | "failed" | "pending_evaluation" | "abandoned" | "expired";

export interface AttemptAnswer {
  id: string;
  question_id: string | null;
  position: number;
  question_type: string;
  question_text: string | null;
  question_image_key: string | null;
  options: AssessmentQuestionOption[];
  points: number;
  selected_option_id: string | null;
  text_answer: string | null;
  file_key: string | null;
  file_name: string | null;
  file_mimetype: string | null;
  file_url: string | null;
  file_download_url: string | null;
  is_correct: boolean | null;
  awarded_points: number | null;
  needs_manual_review: boolean;
  correct_option_id?: string | null;
  accepted_answers?: string[] | null;
}

export interface Attempt {
  id: string;
  assessment_id: string;
  assignment_id: string;
  attempt_number: number;
  assessment_version: number;
  status: AttemptStatus;
  started_at: string;
  submitted_at: string | null;
  score_percent: number | null;
  earned_points: number | null;
  total_points: number | null;
  passed: boolean | null;
  answers: AttemptAnswer[];
}

export interface AttemptSummary {
  id: string;
  assessment_id: string;
  assessment_name: string;
  assignment_id: string;
  user_id: string;
  user_name: string;
  username: string | null;
  user_email: string | null;
  attempt_number: number;
  status: AttemptStatus;
  started_at: string;
  submitted_at: string | null;
  score_percent: number | null;
  passed: boolean | null;
}

/** Phase 5 — "My Assessments"/course-embedded listing row. Mirrors
 * backend/app/schemas/assessment_assignment.py's MyAssignmentOut. */
export interface MyAssignment {
  assignment_id: string;
  assessment_id: string;
  assessment_name: string;
  total_marks: number;
  passing_marks: number;
  duration_minutes: number | null;
  availability_state: string;
  start_at: string | null;
  due_at: string | null;
  end_at: string | null;
  max_attempts: number;
  attempts_used: number;
  my_latest_attempt_id: string | null;
  my_latest_attempt_status: AttemptStatus | null;
  course_ids: string[];
}

export interface AttemptAnswerAutosaveInput {
  question_id: string;
  selected_option_id: string | null;
  text_answer: string | null;
  file_key: string | null;
  file_name: string | null;
  file_mimetype: string | null;
}

export interface AttemptFileUpload {
  file_key: string;
  file_name: string;
  file_url: string | null;
  file_download_url: string | null;
}

export interface EligibilityOut {
  eligible: boolean;
  reason: string | null;
  attempts_used: number;
  max_attempts: number;
  attempts_remaining: number;
}

export interface GradeAnswerInput {
  answer_id: string;
  is_correct: boolean;
  awarded_points: number;
}
