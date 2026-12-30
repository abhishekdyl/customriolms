import uuid
from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.core.languages import SUPPORTED_LANGUAGE_CODES
from app.models.coupon import DiscountType
from app.models.course_coupon import CourseCouponScope
from app.models.module import ModuleType
from app.schemas.question import QuestionIn, QuestionLearnerOut, QuestionOut
from app.services import storage_service


# ---------- Modules ----------
class ModuleCreate(BaseModel):
    title: str
    type: ModuleType = ModuleType.WATCH
    required: bool = True
    threshold: int = 90
    # WATCH-only extra completion gate (min correct in-video answers,
    # alongside the watched-% threshold above) — see Module's own
    # docstring. None = no such gate. Set via update_module afterward in
    # practice (the create form doesn't need it up front), but accepted
    # here too for symmetry.
    video_question_min_correct: int | None = None
    # Default language the learner's quiz/in-video-question dropdown opens
    # on — see Module.default_quiz_language's docstring. Accepted here too
    # for symmetry with video_question_min_correct above, though in
    # practice it's normally set afterward via update_module.
    default_quiz_language: str | None = None
    # Retake control — see Module's docstring. Off (the default) means
    # exactly one attempt ever; on, retake_limit caps the total number of
    # attempts (null = unlimited).
    retake_enabled: bool = False
    retake_limit: int | None = None
    # Gradebook weight — see Module.weight's docstring. 1 (equal weighting
    # with every other gradable module) unless the admin sets otherwise.
    weight: int = 1

    @field_validator("retake_limit")
    @classmethod
    def _positive_limit(cls, v):
        if v is not None and v < 1:
            raise ValueError("retake_limit must be at least 1, or omitted for unlimited")
        return v

    @field_validator("weight")
    @classmethod
    def _positive_weight(cls, v):
        if v < 1:
            raise ValueError("weight must be at least 1")
        return v

    @field_validator("default_quiz_language")
    @classmethod
    def _known_language(cls, v):
        if v is not None and v not in SUPPORTED_LANGUAGE_CODES:
            raise ValueError(f"Unknown language code {v!r} — must be one of {sorted(SUPPORTED_LANGUAGE_CODES)}")
        return v


class ModuleRestrictionIn(BaseModel):
    """One access condition on a module (Module.restrictions) — admin
    authoring shape, validated here; what's actually true-or-false at
    runtime for a given learner is learn_service.module_locked. ALL of a
    module's restrictions must pass (AND) before it's reachable; this is
    independent of (and stacks with) the course-wide sequential_unlock
    position-order lock.

    - date_window: opens_at/closes_at bound WHEN this module is reachable
      — e.g. "only between 15 and 20 Oct", separate from the course's own
      opens_at/closes_at.
    - profile_field: the learner's own profile field (country / location /
      job_title — the free-text fields on User) must equal `value`.
    - module_score: an earlier module (`module_id`) must already have a
      recorded score of at least `min_score`.
    - group: the learner must be a member of this course's `group_id`
      (see CourseGroup) — not validated against the course here (this
      schema has no DB access); an unknown/deleted group_id is simply
      never satisfied, same forward-compatible-and-honest fallback as an
      unknown restriction type gets in learn_service._restriction_reason.
    """
    type: Literal["date_window", "profile_field", "module_score", "group"]
    opens_at: datetime | None = None
    closes_at: datetime | None = None
    field: str | None = None
    value: str | None = None
    module_id: uuid.UUID | None = None
    min_score: int | None = None
    group_id: uuid.UUID | None = None

    @model_validator(mode="after")
    def _check_shape(self):
        if self.type == "date_window":
            if self.opens_at is None and self.closes_at is None:
                raise ValueError("A date window restriction needs an opens_at, a closes_at, or both")
            if self.opens_at and self.closes_at and self.closes_at <= self.opens_at:
                raise ValueError("closes_at must be after opens_at")
        elif self.type == "profile_field":
            if self.field not in ("country", "location", "job_title"):
                raise ValueError('field must be one of "country", "location", "job_title"')
            if not (self.value or "").strip():
                raise ValueError("A profile_field restriction needs a value to match")
        elif self.type == "module_score":
            if self.module_id is None:
                raise ValueError("A module_score restriction needs module_id")
            if self.min_score is None or not (0 <= self.min_score <= 100):
                raise ValueError("min_score must be between 0 and 100")
        elif self.type == "group":
            if self.group_id is None:
                raise ValueError("A group restriction needs group_id")
        return self


class ModuleUpdate(BaseModel):
    title: str | None = None
    type: ModuleType | None = None
    required: bool | None = None
    threshold: int | None = None
    video_question_min_correct: int | None = None
    retake_enabled: bool | None = None
    # Sending this key with a value sets the cap; sending it explicitly
    # as null clears it back to unlimited — model_dump(exclude_unset=True)
    # in update_module tells "omitted" (field absent from the request,
    # left alone) apart from "sent as null" (field present, value None),
    # same pattern as every other nullable field here (e.g.
    # certificate_template_id above).
    retake_limit: int | None = None
    # Gradebook weight — see Module.weight's docstring and ModuleCreate's
    # own weight field above. Omitted leaves the module's existing weight
    # untouched.
    weight: int | None = None
    # file_url/file_name/file_size_label are deliberately not here — a
    # module's file is only ever set by the real upload endpoint (and
    # cleared by the matching delete endpoint), never by a free-text PATCH.
    instructions: str | None = None
    skill_ids: list[uuid.UUID] | None = None
    badge_ids: list[uuid.UUID] | None = None
    certificate_enabled: bool | None = None
    certificate_template_id: uuid.UUID | None = None
    certificate_name: str | None = None
    questions: list[QuestionIn] | None = None  # replaces the full question set when provided
    # Replaces the full restriction set when provided, same as questions
    # above — the authoring UI always sends the complete list back.
    restrictions: list[ModuleRestrictionIn] | None = None
    # Draft/published gate — see Module.published's docstring. Omitted
    # (the normal case) lets a plain Save auto-publish a still-draft
    # module; sending it explicitly is how the admin manually
    # publishes/un-publishes on demand.
    published: bool | None = None
    # SCORM completion criteria (Moodle-style "Add requirements") — see
    # Module's docstring on these four for how they combine.
    scorm_completion_view: bool | None = None
    scorm_completion_passed: bool | None = None
    scorm_completion_completed: bool | None = None
    scorm_completion_graded: bool | None = None
    # Which language a learner's quiz/in-video-question language dropdown
    # opens on by default — see Module.default_quiz_language's docstring.
    # Sending null explicitly resets it back to "English" (same
    # omitted-vs-null distinction as retake_limit above).
    default_quiz_language: str | None = None

    @field_validator("retake_limit")
    @classmethod
    def _positive_limit(cls, v):
        if v is not None and v < 1:
            raise ValueError("retake_limit must be at least 1, or omitted/null for unlimited")
        return v

    @field_validator("weight")
    @classmethod
    def _positive_weight(cls, v):
        if v is not None and v < 1:
            raise ValueError("weight must be at least 1")
        return v

    @field_validator("default_quiz_language")
    @classmethod
    def _known_language(cls, v):
        if v is not None and v not in SUPPORTED_LANGUAGE_CODES:
            raise ValueError(f"Unknown language code {v!r} — must be one of {sorted(SUPPORTED_LANGUAGE_CODES)}")
        return v


class ModuleOut(BaseModel):
    id: uuid.UUID
    title: str
    type: ModuleType
    position: int
    required: bool
    threshold: int
    video_question_min_correct: int | None = None
    default_quiz_language: str | None = None
    retake_enabled: bool = False
    retake_limit: int | None = None
    weight: int = 1
    published: bool = True
    file_url: str | None
    file_name: str | None
    file_size_label: str | None
    # Not sent to the client (exclude=True) — it's the storage object key,
    # only used below to recompute a fresh file_url. Including it in the
    # schema at all (rather than reading straight off the ORM object) is
    # what lets the model_validator below see it after from_attributes
    # has already converted everything else.
    file_key: str | None = Field(default=None, exclude=True)
    scorm_launch_path: str | None = None
    scorm_version: str | None = None
    scorm_completion_view: bool = False
    scorm_completion_passed: bool = False
    scorm_completion_completed: bool = True
    scorm_completion_graded: bool = False
    instructions: str | None
    skill_ids: list[uuid.UUID]
    badge_ids: list[uuid.UUID]
    certificate_enabled: bool
    certificate_template_id: uuid.UUID | None
    certificate_name: str | None
    questions: list[QuestionOut] = []
    # Plain JSON passthrough of what's stored — already in the
    # ModuleRestrictionIn shape (opens_at/closes_at as ISO strings,
    # module_id as a string), so the authoring UI reads it with the same
    # shape it writes.
    restrictions: list[dict] = []

    class Config:
        from_attributes = True

    @model_validator(mode="after")
    def _resolve_file_url(self):
        # A presigned URL expires, so it's never stored — it's generated
        # fresh on every read from the permanent file_key. Falls back to
        # whatever's in file_url for the rare pre-upload-feature row that
        # has a legacy value and no key. For a SCORM module, file_key is a
        # folder prefix, not a single object, so there's no single
        # presigned URL for it — the player hits the scorm-content
        # endpoint directly instead (see courses.py).
        if self.file_key and self.type != ModuleType.SCORM:
            self.file_url = storage_service.presigned_get_url(self.file_key)
        return self


class ModuleReorderRequest(BaseModel):
    module_ids: list[uuid.UUID]  # full ordered list — position is assigned by index


# ---------- Courses ----------
def _reject_past(v: datetime | None) -> datetime | None:
    """Shared by opens_at/closes_at on both create and update — a date
    sent as naive (no tzinfo) is treated as UTC, same as everywhere else
    this codebase compares a client-sent datetime against "now". Allows
    anything from the start of today onward (not a strict >= this exact
    second), so picking today's date with an earlier clock time than
    "right now" — a perfectly normal thing to do in a date+time picker —
    still passes."""
    if v is None:
        return v
    dt = v if v.tzinfo else v.replace(tzinfo=timezone.utc)
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    if dt < today_start:
        raise ValueError("can't be in the past")
    return v


class CourseCreate(BaseModel):
    title: str
    category_id: uuid.UUID | None = None
    description: str | None = None
    duration_label: str = ""
    # Mandatory (unlike closes_at) — every course needs a real create/open
    # date, and it must be today or later, never backdated. closes_at
    # stays optional; when given, it's checked the same way.
    opens_at: datetime
    closes_at: datetime | None = None
    # Org-defined custom course fields (see app.models.course_field),
    # keyed by shortname — same convention as Create User's own
    # custom_fields, and handled the same way: unknown shortnames are
    # silently ignored (course_field_service.set_values_for_course).
    custom_fields: dict[str, str | None] = {}

    _check_opens = field_validator("opens_at")(_reject_past)
    _check_closes = field_validator("closes_at")(_reject_past)


class CourseUpdate(BaseModel):
    title: str | None = None
    category_id: uuid.UUID | None = None
    description: str | None = None
    duration_label: str | None = None
    opens_at: datetime | None = None
    closes_at: datetime | None = None
    # Draft/published gate — see Course.published's docstring. Omitted
    # (the normal case while an admin is still editing) leaves the
    # course exactly as it was; sending it explicitly is how the admin
    # manually publishes/un-publishes it, same pattern as
    # ModuleUpdate.published.
    published: bool | None = None
    certificate_enabled: bool | None = None
    certificate_template_id: uuid.UUID | None = None
    certificate_name: str | None = None
    certificate_org_name: str | None = None
    badge_ids: list[uuid.UUID] | None = None
    # [] or null clears the rule ("every required module" again);
    # otherwise every id must be one of this course's own module ids —
    # validated in the endpoint, not here, since that needs the course
    # loaded. Non-empty means completion_mode below decides ALL vs ANY of
    # them must be done — see learn_service.course_progress.
    completion_module_ids: list[uuid.UUID] | None = None
    completion_mode: Literal["all", "any"] | None = None
    sequential_unlock: bool | None = None
    # Gradebook pass/fail cutoff — see Course.pass_mark's docstring.
    pass_mark: int | None = Field(default=None, ge=0, le=100)
    # Prerequisites / learning paths — see Course.prerequisite_course_ids'
    # docstring. [] or null clears it; ids must belong to this org, must
    # not include this course itself, and must not create a cycle —
    # validated in the endpoint, same as completion_module_ids above.
    prerequisite_course_ids: list[uuid.UUID] | None = None

    # Enrolment methods — see Course model's own docstring on these five.
    self_enrol_enabled: bool | None = None
    self_enrol_allowed_countries: list[str] | None = None
    # Sent as a real id to set it, or explicitly null to clear it —
    # validated against this org's own courses (and "not itself") in the
    # endpoint, same as prerequisite_course_ids above.
    self_enrol_required_course_id: uuid.UUID | None = None
    paid_enrol_enabled: bool | None = None
    paid_enrol_price: int | None = Field(default=None, ge=1)

    _check_opens = field_validator("opens_at")(_reject_past)
    _check_closes = field_validator("closes_at")(_reject_past)


class CourseAssignRequest(BaseModel):
    team_ids: list[uuid.UUID] = []
    user_ids: list[uuid.UUID] = []


# A CSV column's mapped meaning — one of these per column, "none" for a
# column the admin isn't importing anything from. At least one of
# "username"/"email" must appear somewhere in the mapping (see
# course_service.bulk_enrol_from_csv) — that's how a row is matched to
# an EXISTING user in this org; this never creates a new account, only
# app/services/invite_service.py's bulk-invite does that.
BulkEnrolColumnField = Literal["none", "username", "email", "country", "role", "group"]


class BulkEnrolSkippedRow(BaseModel):
    row_number: int  # 1-based, matching what the admin sees if they open the CSV in a spreadsheet
    reason: str


class BulkEnrolGroupNotFoundRow(BaseModel):
    """A row whose user matched and got enrolled fine, but whose mapped
    Group column named a group that doesn't exist on this course yet
    (see CourseGroup — these aren't auto-created from the CSV, only
    matched by name against groups the admin already made on the
    Groups panel). The row's own enrolment/role still went through;
    only the group membership was skipped."""
    row_number: int
    group_name: str


class BulkEnrolEnrolledRow(BaseModel):
    user_id: uuid.UUID
    name: str
    email: str
    promoted_to_teacher: bool
    group_name: str | None = None  # the existing CourseGroup they were added to, if the CSV mapped one and it matched


class BulkEnrolResult(BaseModel):
    total_rows: int
    enrolled_count: int
    promoted_to_teacher_count: int
    grouped_count: int
    enrolled: list[BulkEnrolEnrolledRow]
    skipped: list[BulkEnrolSkippedRow]
    groups_not_found: list[BulkEnrolGroupNotFoundRow]


# Bulk UNenrol's CSV only ever needs to MATCH a row to an existing user —
# there's no role/group to set on the way out, so this mapping is
# deliberately a subset of BulkEnrolColumnField (no "role"/"group").
# "country" stays, same as bulk-enrol, for symmetry with a Moodle-shaped
# export the admin may reuse from one flow to the other.
BulkUnenrolColumnField = Literal["none", "username", "email", "country"]


class BulkUnenrolSkippedRow(BaseModel):
    row_number: int
    reason: str


class BulkUnenrolRemovedRow(BaseModel):
    user_id: uuid.UUID
    name: str
    email: str


class BulkUnenrolResult(BaseModel):
    total_rows: int
    removed_count: int
    removed: list[BulkUnenrolRemovedRow]
    skipped: list[BulkUnenrolSkippedRow]


class EnrolledLearnerOut(BaseModel):
    """One learner enrolled in a course — via their team or assigned
    directly — with their own progress on it. Backs the "who's enrolled"
    view on the admin/team-lead course page (GET /courses/{id}/enrolled)."""
    user_id: uuid.UUID
    name: str
    email: str
    team_name: str | None
    via: str  # "team" | "direct" | "admin" | "teacher" — how they ended up listed
    # "learner" for everyone except a user in this course's own
    # Course.teacher_user_ids, including an Org Admin listed here by
    # default — they keep their own admin/teacher capabilities everywhere
    # else, this just labels their row on this list. Settable directly
    # from this list — see the participant-role endpoint. See
    # course_service._course_participants.
    as_role: str = "learner"
    progress_pct: int
    completed: bool
    # Effective due date — their own CourseDueOverride if one is set,
    # else the course's own closes_at, else None (no due date at all).
    due_at: datetime | None = None
    due_overridden: bool = False  # true when due_at came from a personal override, not the course default
    # Which of this course's groups (see CourseGroup) this learner belongs
    # to, by name — just for display on the Participants list; membership
    # itself is only ever edited through the group endpoints below.
    group_names: list[str] = []
    # True when there's a CourseSuspension row covering right now for
    # this (course, user) — see course_service.is_suspended_now. Everyone
    # defaults to False/Active; suspending is a separate action, not part
    # of enrolling/assigning.
    suspended: bool = False


class ParticipantRoleUpdate(BaseModel):
    """Promotes/demotes one participant between "teacher" and "learner"
    on a course — see course_service.set_participant_role."""
    as_role: Literal["learner", "teacher"]


class CourseSuspensionIn(BaseModel):
    """Suspends one participant (any role) from this one course for a
    period — see CourseSuspension's docstring and
    course_service.suspend_participant. suspended_from defaults to now
    if not given; suspended_until left null means indefinite, until
    someone ends it."""
    suspended_from: datetime | None = None
    suspended_until: datetime | None = None


class CourseSuspensionOut(BaseModel):
    id: uuid.UUID
    course_id: uuid.UUID
    user_id: uuid.UUID
    suspended_from: datetime
    suspended_until: datetime | None
    created_by: uuid.UUID
    created_by_name: str
    created_at: datetime
    # Whether THIS row is the one currently in effect (suspended_from <=
    # now and (suspended_until is null or suspended_until > now)) — the
    # history list shows every past row too, each with this computed per
    # its own dates rather than just "is the user suspended right now"
    # repeated on every row.
    active_now: bool


class CourseGroupIn(BaseModel):
    """Authoring shape for creating/replacing a course group — see
    CourseGroup's docstring. member_user_ids isn't validated against
    "actually enrolled in this course" here (team-based enrollment can
    shift under a group at any time); the API layer only checks the ids
    are real users in this org."""
    name: str
    member_user_ids: list[uuid.UUID] = []
    due_at: datetime | None = None

    @field_validator("name")
    @classmethod
    def _name_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Group name can't be empty")
        return v


class CourseGroupUpdate(BaseModel):
    """Partial update — same exclude_unset convention as ModuleUpdate:
    an omitted field is left alone, an explicit null on due_at clears the
    group's own due date back to "no effect" (falls through to the
    course default or a personal override)."""
    name: str | None = None
    member_user_ids: list[uuid.UUID] | None = None
    due_at: datetime | None = None

    @field_validator("name")
    @classmethod
    def _name_not_blank(cls, v: str | None) -> str | None:
        if v is not None and not v.strip():
            raise ValueError("Group name can't be empty")
        return v


class CourseGroupOut(BaseModel):
    id: uuid.UUID
    # Nullable now — see CourseGroup's own docstring and migration
    # d3e7a9c2f5b1: a group can exist independent of any course. Always
    # non-null in practice when returned from the per-course nested
    # /courses/{course_id}/groups routes above (filtered to that course);
    # only ever actually None from the org-wide routes below.
    course_id: uuid.UUID | None
    name: str
    member_user_ids: list[uuid.UUID]
    member_count: int
    due_at: datetime | None = None


class CourseGroupAdminOut(CourseGroupOut):
    """Same shape as CourseGroupOut, for the org-wide Course Groups
    page — plus the assigned course's own title (or None if
    independent/unassigned), so the list can show which course each
    group currently belongs to without a second round-trip per row."""
    course_title: str | None = None


class CourseGroupCreateIn(BaseModel):
    """Authoring shape for the org-wide Course Groups page's own create
    action — same fields as CourseGroupIn, plus an optional course_id so
    a brand new group can be created already assigned to a course, or
    left independent (course_id omitted/None) to assign to one later."""
    name: str
    course_id: uuid.UUID | None = None
    member_user_ids: list[uuid.UUID] = []
    due_at: datetime | None = None

    @field_validator("name")
    @classmethod
    def _name_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Group name can't be empty")
        return v


class CourseGroupAssignIn(BaseModel):
    """Assign this group to a course (course_id set), or unassign it
    back to independent (course_id explicitly set to null) — the org-wide
    Course Groups page's own "assign/unassign" action."""
    course_id: uuid.UUID | None = None


class ModuleSummaryOut(BaseModel):
    """Just enough to label a column in the module-progress matrix below —
    not a full ModuleOut, which also carries quiz questions/answer keys
    this view has no business returning."""
    id: uuid.UUID
    title: str
    type: str
    required: bool


class ModuleProgressCellOut(BaseModel):
    module_id: uuid.UUID
    completed: bool
    score: int | None = None  # quiz score or watched-% where that applies, else null


class LearnerModuleProgressOut(BaseModel):
    user_id: uuid.UUID
    name: str
    email: str
    team_name: str | None
    course_completed: bool
    cells: list[ModuleProgressCellOut]  # same order as CourseModuleProgressOut.modules


class CourseModuleProgressOut(BaseModel):
    """The Moodle-style "who completed which module" matrix (GET
    /courses/{id}/module-progress, Org Admin / Team Lead) — modules as
    columns, learners as rows, backing list_module_progress."""
    modules: list[ModuleSummaryOut]
    learners: list[LearnerModuleProgressOut]


# ---------- Gradebook ----------
class GradableModuleOut(BaseModel):
    """One module that actually counts toward the weighted course grade —
    see gradebook_service.GRADABLE for exactly which ones qualify."""
    id: uuid.UUID
    title: str
    weight: int


class GradebookRowOut(BaseModel):
    """One learner's weighted/aggregate grade on this course (GET
    /courses/{id}/gradebook, Org Admin / Team Lead) — the Moodle-style
    single course total, built from every GRADABLE module's best score so
    far, each counted by its own weight. See gradebook_service.course_grade."""
    user_id: uuid.UUID
    name: str
    email: str
    team_name: str | None
    # How many of the course's gradable modules this learner has an
    # actual score on yet — "3 of 5 graded" context for weighted_grade,
    # since a learner mid-course is scored only on what they've done so
    # far (an un-attempted gradable module is excluded, not counted as 0).
    graded_count: int
    total_gradable: int
    # None when graded_count is 0 — nothing to average yet, not a 0%.
    weighted_grade: int | None
    # None alongside weighted_grade (nothing to judge pass/fail on yet);
    # otherwise weighted_grade >= the course's pass_mark.
    passed: bool | None


class GradebookOut(BaseModel):
    pass_mark: int
    modules: list[GradableModuleOut]
    learners: list[GradebookRowOut]


class QuizAttemptAnswerOut(BaseModel):
    """One question's answer on one attempt, as it was snapshotted at
    submit time — see QuizAttempt's docstring for why this isn't a live
    join back to the question."""
    question_id: str
    question_type: str
    question_text: str | None
    options: list[dict]
    picked_option_id: str | None
    picked_option_text: str | None
    picked_text: str | None
    correct_option_id: str | None
    correct_option_text: str | None
    accepted_answers: list[str]
    correct: bool
    # This question's own weight (ModuleQuizQuestion.points at submit
    # time) — None for an attempt recorded before this existed.
    points: int | None = None


class QuizAttemptOut(BaseModel):
    """One learner's one submission of one quiz module — backs the Org
    Admin/Team Lead "quiz submissions" review (GET
    /courses/{id}/quiz-attempts): every attempt, pass or fail, with
    exactly what was answered."""
    id: uuid.UUID
    user_id: uuid.UUID
    user_name: str
    user_email: str
    module_id: uuid.UUID
    module_title: str
    score: int
    passed: bool
    # Raw marks alongside `score`'s percent — "7/10 marks", not just
    # "70%". None on an attempt recorded before this existed (no
    # per-question points to recompute them from).
    earned_points: int | None = None
    total_points: int | None = None
    created_at: datetime
    answers: list[QuizAttemptAnswerOut]


class AttemptOverrideSet(BaseModel):
    """Body for PUT .../modules/{module_id}/attempt-overrides/{user_id} —
    sets (replacing, not adding to) this one learner's extra attempts on
    this one module, on top of whatever the module's own retake_limit
    already allows them. 0 clears/revokes the exception."""
    extra_attempts: int = Field(ge=0)


class AttemptOverrideOut(BaseModel):
    module_id: uuid.UUID
    user_id: uuid.UUID
    extra_attempts: int


class DueOverrideSet(BaseModel):
    """Body for PUT .../due-override/{user_id} — sets (replacing) this one
    learner's personal due date on this course, on top of whatever the
    course's own closes_at already is for everyone else. due_at=None
    clears the override, reverting that learner back to the course's
    own closes_at (or no due date, if the course has none)."""
    due_at: datetime | None = None


class DueOverrideOut(BaseModel):
    course_id: uuid.UUID
    user_id: uuid.UUID
    due_at: datetime


class CalendarItemOut(BaseModel):
    """One assigned course on the learner's own Calendar page — their
    effective due date (their own override if one was set, else the
    course's closes_at) plus just enough progress/status to show
    "what's due this week" without a second round-trip."""
    course_id: uuid.UUID
    title: str
    opens_at: datetime | None
    due_at: datetime | None  # None = this course has no due date at all
    progress_pct: int
    completed: bool
    overdue: bool  # due_at is in the past and the course isn't completed


class CourseOut(BaseModel):
    id: uuid.UUID
    title: str
    category_id: uuid.UUID | None
    category_name: str | None = None  # populated by the service via the join, not a DB column
    description: str | None
    duration_label: str
    opens_at: datetime | None
    closes_at: datetime | None
    assigned_team_ids: list[uuid.UUID]
    assigned_user_ids: list[uuid.UUID]
    # Draft/published gate — see Course.published's docstring. Always
    # present for the admin authoring view; a learner never receives
    # this field at all (CourseListItem via list_my_courses / MyCourseItem
    # / LearnerCourseOut already filter drafts out entirely, so there's
    # nothing for them to read it off of).
    published: bool = True
    certificate_enabled: bool
    certificate_template_id: uuid.UUID | None
    certificate_name: str | None
    certificate_org_name: str | None
    badge_ids: list[uuid.UUID]
    completion_module_ids: list[uuid.UUID] = []
    completion_mode: Literal["all", "any"] = "all"
    sequential_unlock: bool = False
    # Gradebook pass/fail cutoff — see Course.pass_mark's docstring.
    pass_mark: int = 50
    # Prerequisites / learning paths — see Course.prerequisite_course_ids'
    # docstring.
    prerequisite_course_ids: list[uuid.UUID] = []
    # Enrolment methods — see Course model's own docstring on these five.
    # self_enrol_required_course_title is populated by the service (same
    # pattern as category_name above), not a DB column, so the admin
    # settings panel can show a name without a second round trip.
    self_enrol_enabled: bool = False
    self_enrol_allowed_countries: list[str] = []
    self_enrol_required_course_id: uuid.UUID | None = None
    self_enrol_required_course_title: str | None = None
    paid_enrol_enabled: bool = False
    paid_enrol_price: int | None = None
    cover_image_url: str | None = None
    # Not sent to the client (exclude=True) — same file_key/file_url
    # pattern as ModuleOut above: the storage key is permanent, the
    # presigned URL is regenerated fresh on every read.
    cover_image_key: str | None = Field(default=None, exclude=True)
    # This course's Teacher(s) — used client-side to decide whether to
    # show the ratings-moderation tab and the Participants per-row
    # Teacher/Learner toggle (Org Admin always sees both regardless of
    # this value; see course_rating_service.can_moderate).
    teacher_user_ids: list[uuid.UUID] = []
    modules: list[ModuleOut] = []

    class Config:
        from_attributes = True

    @model_validator(mode="after")
    def _resolve_cover_image_url(self):
        if self.cover_image_key:
            self.cover_image_url = storage_service.presigned_get_url(self.cover_image_key)
        return self


class CourseListItem(BaseModel):
    """Lighter shape for the list view — no modules, matches the CourseCard the frontend renders."""
    id: uuid.UUID
    title: str
    category_id: uuid.UUID | None
    category_name: str | None = None
    duration_label: str
    module_count: int = 0
    assigned_team_count: int = 0
    # Everyone who'd show up on this course's own Participants list — see
    # course_service._course_participants: directly/team-assigned
    # learners, every Org/Super Admin, and this course's own teachers.
    # Shown on the admin course card in place of the raw team count,
    # which told the admin nothing about who's actually enrolled.
    enrolled_count: int = 0
    opens_at: datetime | None = None
    closes_at: datetime | None = None
    # Draft/published gate — see Course.published's docstring. Shown on
    # the admin course-card as a status badge; a learner's own list
    # (MyCourseItem, which extends this) never actually carries a draft
    # course in the first place (list_my_courses filters it out), so the
    # field being here too is harmless, just always True for them.
    published: bool = True
    # Same presigned-on-read pattern as CourseOut.cover_image_url — the
    # service builds this directly from the course's cover_image_key, so
    # it's a plain field here rather than a model_validator (the service
    # already has storage_service's presigned URL in hand when it
    # constructs each list row; no need to recompute it per-field here).
    cover_image_url: str | None = None
    # Shown on the course card as a rating badge — only once at least 3
    # people (teacher/course-creator included) have rated the course (see
    # course_rating_service.summary's min-raters gate); None before that,
    # so the frontend only has to check "is this null", not re-derive the
    # threshold itself.
    rating_average: float | None = None
    rating_count: int = 0
    # This course's Teacher(s) (see Course.teacher_user_ids) — lets the
    # frontend show the "View Course" action on this card to any of the
    # course's teachers themselves, not just an Org Admin.
    teacher_user_ids: list[uuid.UUID] = []

    class Config:
        from_attributes = True


class MyCourseItem(CourseListItem):
    """What a learner sees on Home / My Courses: a course assigned to them
    (via their team or directly), plus their own progress on it."""
    progress_pct: int = 0
    # Prerequisites / learning paths — true when one or more of this
    # course's own prerequisite_course_ids isn't 100% complete for this
    # learner yet (see learn_service.course_locked). The course still
    # shows up in the list (so the learner can see it's coming and why
    # it's locked) — same "visible but inert" convention as a locked
    # module. locked_reason names the first unmet prerequisite.
    locked: bool = False
    locked_reason: str | None = None


# ---------- Enrolment catalog (self/paid enrol) ----------
class CatalogCourseOut(BaseModel):
    """One course a learner isn't enrolled in yet but could be, via self
    or paid enrolment (GET /courses/catalog, list_enrolable_courses) —
    manual assignment needs none of this, it just shows up directly in
    MyCourseItem once an admin does it. Deliberately lighter than
    CourseListItem: nothing about progress (there isn't any yet) and
    nothing authoring-only."""
    id: uuid.UUID
    title: str
    category_name: str | None = None
    duration_label: str
    cover_image_url: str | None = None
    self_enrol_enabled: bool = False
    # Null when self_enrol_enabled is false (nothing to be blocked from);
    # otherwise null means eligible right now, non-null is why not — see
    # course_service.self_enrol_blocked_reason.
    self_enrol_blocked_reason: str | None = None
    paid_enrol_enabled: bool = False
    paid_enrol_price: int | None = None  # paise


class SelfEnrolOut(BaseModel):
    enrolled: bool = True


class CourseEnrolCheckoutRequest(BaseModel):
    """Body of POST /courses/{id}/enrol/checkout. Optional — most
    enrolments pay full price, so this is the only field."""
    coupon_code: str | None = None


class CourseEnrolCheckoutOut(BaseModel):
    """Mirrors billing.py's CheckoutOut — handed straight to Razorpay's
    Checkout widget on the frontend. amount is already net of
    discount_amount (course enrolment has no gst/gateway-fee breakdown,
    unlike org subscription — see CourseEnrolmentPayment's own
    docstring).

    enrolled=True is the other case: amount came to exactly 0 (a
    100%-off coupon, most likely), so create_course_enrol_checkout
    skipped Razorpay entirely and already enrolled the learner right
    there — razorpay_* are both None then, and the frontend must NOT
    open the Checkout widget; it just treats this as done."""
    razorpay_order_id: str | None = None
    razorpay_key_id: str | None = None
    amount: int  # paise — total actually charged, i.e. list price minus discount_amount
    discount_amount: int = 0
    currency: str
    course_id: uuid.UUID
    enrolled: bool = False


class CourseCouponValidateRequest(BaseModel):
    """POST /courses/{id}/enrol/coupons/validate — live "Apply coupon"
    feedback on the course checkout screen, same reasoning as billing.py's
    CouponValidateRequest."""
    coupon_code: str


class CourseCouponValidateOut(BaseModel):
    valid: bool
    discount_amount: int = 0
    message: str | None = None


# ---------- Org Admin's own course-coupon management ----------

class CourseCouponCreate(BaseModel):
    code: str
    discount_type: DiscountType
    discount_value: int  # 1-100 for PERCENT, paise for FLAT
    scope: CourseCouponScope
    course_id: uuid.UUID | None = None  # required when scope == COURSE, ignored for ORG_WIDE
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    max_redemptions: int | None = None
    per_user_limit: int | None = 1
    active: bool = True

    @model_validator(mode="after")
    def _course_id_matches_scope(self):
        if self.scope == CourseCouponScope.COURSE and self.course_id is None:
            raise ValueError("course_id is required when scope is 'course'")
        if self.scope == CourseCouponScope.ORG_WIDE:
            self.course_id = None
        return self


class CourseCouponUpdate(BaseModel):
    """Every field optional — only what's sent gets changed. 'code' and
    'scope'/'course_id' deliberately aren't editable (same reasoning as
    CouponUpdate) — deactivate and create a new one instead."""
    discount_type: DiscountType | None = None
    discount_value: int | None = None
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    max_redemptions: int | None = None
    per_user_limit: int | None = None
    active: bool | None = None


class CourseCouponOut(BaseModel):
    id: uuid.UUID
    org_id: uuid.UUID
    code: str
    discount_type: DiscountType
    discount_value: int
    scope: CourseCouponScope
    course_id: uuid.UUID | None
    starts_at: datetime | None
    ends_at: datetime | None
    max_redemptions: int | None
    per_user_limit: int | None
    active: bool
    created_at: datetime
    # Service-populated — total redemptions so far, for the Org Admin's
    # own usage-reporting view.
    redemption_count: int = 0

    class Config:
        from_attributes = True


class CourseCouponRedemptionOut(BaseModel):
    """One row of a course coupon's own usage history — which learner
    used it and how much it saved them, for the Org Admin's reporting
    view."""
    id: uuid.UUID
    course_id: uuid.UUID
    user_id: uuid.UUID
    user_name: str
    payment_id: uuid.UUID
    discount_amount: int
    redeemed_at: datetime


class CourseEnrolVerifyRequest(BaseModel):
    """Mirrors billing.py's VerifyPaymentRequest — the three fields
    Razorpay Checkout's success callback hands back."""
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str


class CourseEnrolVerifyOut(BaseModel):
    enrolled: bool = True


class CourseEnrolmentPaymentAdminOut(BaseModel):
    """One row of the Org Admin's org-wide "Course Billing" page — every
    paid-enrolment checkout attempt across every user/course in their
    org, newest first (the course-payment counterpart of billing.py's
    OrgPaymentOut, which is for the org's own subscription instead).
    user_name/user_email/course_title/coupon_code are all
    service-populated via joins, not real columns on
    CourseEnrolmentPayment itself — see list_course_enrol_payments."""
    id: uuid.UUID
    course_id: uuid.UUID
    course_title: str
    user_id: uuid.UUID
    user_name: str
    user_email: str
    amount: int  # paise
    discount_amount: int = 0
    coupon_code: str | None = None
    currency: str
    razorpay_order_id: str | None = None
    status: str
    created_at: datetime
    paid_at: datetime | None = None

    class Config:
        from_attributes = True


class CourseEnrolmentPaymentOut(BaseModel):
    """One row of a learner's own paid-enrolment history — their
    "Payments" page. Mirrors billing.py's OrgPaymentOut shape, plus the
    course's title/id since one learner can have paid for several
    courses (course_title is service-populated, not a real column —
    same pattern as CourseOut.self_enrol_required_course_title)."""
    id: uuid.UUID
    course_id: uuid.UUID
    course_title: str
    amount: int  # paise
    discount_amount: int = 0
    currency: str
    razorpay_payment_id: str | None = None
    status: str
    created_at: datetime
    paid_at: datetime | None = None

    class Config:
        from_attributes = True


# ---------- Learner-facing course view ----------
# Deliberately separate from CourseOut/ModuleOut: those carry authoring data
# (correct_option_id, accepted_answers, certificate config, assignment
# lists) that a learner must never receive. Everything here is safe to
# hand to the course's learner. QuestionLearnerOut (schemas/question.py)
# is the shared no-answers question shape.
class LearnerModuleOut(BaseModel):
    id: uuid.UUID
    title: str
    type: ModuleType
    position: int
    required: bool
    threshold: int
    video_question_min_correct: int | None = None
    # Which language the learner's quiz/in-video-question language dropdown
    # opens on by default (null = English) — see Module's docstring on this
    # column. The learner is always free to switch it from here regardless.
    default_quiz_language: str | None = None
    file_url: str | None = None
    file_name: str | None = None
    file_size_label: str | None = None
    scorm_launch_path: str | None = None
    scorm_version: str | None = None
    # SCORM completion criteria (Moodle-style) — see Module's docstring.
    # The learner-facing player reads scorm_completion_view to know
    # whether to auto-complete on open rather than wait for a CMI signal;
    # the other three are informational (the backend enforces them
    # regardless) but included so the UI can hint what's required.
    scorm_completion_view: bool = False
    scorm_completion_passed: bool = False
    scorm_completion_completed: bool = True
    scorm_completion_graded: bool = False
    instructions: str | None = None
    skill_count: int = 0
    questions: list[QuestionLearnerOut] = []
    completed: bool = False
    # Best score/watched-% recorded so far (ModuleProgress.score) — null
    # until there's a passing attempt, since an in-progress/failed try
    # isn't persisted as module progress at all (see learn_service).
    score: int | None = None
    # Retake settings (QUIZ modules only — see Module's docstring) plus
    # how many attempts this learner has already made, so the frontend
    # can show "2 of 3 attempts used" / disable the retake button without
    # a separate round trip. attempts_used is 0 until the first attempt.
    retake_enabled: bool = False
    retake_limit: int | None = None
    attempts_used: int = 0
    # WATCH modules only — lets the player resume exactly where the
    # learner left off (reload / new tab / fresh login) without a separate
    # round trip: furthest point actually reached, and which in-video
    # questions were already answered THIS attempt (so they're skipped on
    # replay rather than asked again). Both reset to 0/[] by an explicit
    # retake. See learn_service.checkpoint_watch_progress/retake_watch_module.
    watch_furthest_pct: int = 0
    watch_answered_question_ids: list[uuid.UUID] = []
    # SCORM modules only — the package's own last-saved CMI data model
    # (key -> string value), so the player can seed its API with it on
    # mount and the package's own internal resume logic takes it from
    # there. {} until the package has ever called LMSCommit/Commit.
    # Reset to {} by an explicit retake. See
    # learn_service.checkpoint_scorm_progress/retake_scorm_module.
    scorm_cmi: dict[str, str] = {}
    # True when sequential_unlock blocks this module OR any one of its
    # own restrictions isn't satisfied yet — see learn_service.module_locked.
    # file_url/questions are already stripped when this is true (see
    # get_my_course), so the frontend just needs this to show the locked
    # state, not to re-derive it.
    locked: bool = False
    # Human-readable reason for the lock above (null when not locked) —
    # e.g. "Finish \"X\" first…", "Opens on 15 Oct 2026", "Score at least
    # 60% on \"Y\" first." Comes straight from module_locked so the
    # frontend never has to guess which rule fired.
    lock_reason: str | None = None


class LearnerCourseOut(MyCourseItem):
    description: str | None = None
    modules: list[LearnerModuleOut] = []
    completed_module_count: int = 0


# ---------- Course import/export ----------
class CourseDuplicateRequest(BaseModel):
    """Optional overrides for course_transfer_service.duplicate_course —
    both omitted (the normal case) gives "<original title> (Copy)" in
    the original's own category. Everything else about the course —
    modules, quiz questions, restrictions, groups, completion rules,
    even the real file content — is copied exactly; only assignment,
    group membership and learner progress are left out (see that
    function's docstring)."""
    title: str | None = None
    category_id: uuid.UUID | None = None


class CourseImportRequest(BaseModel):
    """Body for POST /courses/import — `file` is the JSON an earlier
    GET /courses/{id}/export produced. category_id overrides whatever
    category the export recorded by name (useful when the matching
    category doesn't exist in this org, or the admin just wants a
    different one)."""
    file: dict
    category_id: uuid.UUID | None = None


class CourseImportResult(BaseModel):
    course: CourseOut
    # Anything the import couldn't carry over as-is — real file content
    # (always, see export_course_snapshot's docstring), a question image,
    # a category/restriction that didn't resolve in this org. Empty means
    # a fully clean import.
    warnings: list[str] = []
