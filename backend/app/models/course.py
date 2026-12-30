import uuid
from datetime import datetime

from sqlalchemy import ARRAY, Boolean, DateTime, ForeignKey, Integer, String, Text, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class Course(Base):
    """
    Full course entity — plain CRUD plus assignment and certificate config.
    What was originally speculated as a separate `course_rules` table
    (see that file's note) is just the certificate_* columns here: there
    was only ever one "rule" at the course level (does finishing it award
    a certificate, and with what template/name), so a join table for that
    was overhead with no payoff.

    Deliberately NOT here: AI authoring pipeline output, enrollment
    records, or anything about a specific learner's progress — those
    are separate, larger, still-unbuilt pieces (see docs/architecture.md §5).
    """
    __tablename__ = "courses"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    org_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("orgs.id"), nullable=False, index=True)
    category_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("categories.id"), nullable=True)
    # Who created this course — nullable because every course that
    # existed before this column shipped has no recorded creator. Purely
    # a historical/audit field now (who made it); it isn't shown anywhere
    # and doesn't gate anything — see teacher_user_ids below for who can
    # actually act as this course's teacher.
    created_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    # This course's Teacher(s) — plural, unlike created_by: any number of
    # users can hold this course's "Teacher" row on Participants, ratings
    # moderation (course_rating_service.can_moderate), and the rating
    # they leave while using "View Course" counts toward the course's
    # real public rating average, same as a real learner's. Set/changed
    # directly from the Participants list (per-row Teacher/Learner
    # toggle) by an Org Admin or by any existing member of this very
    # list — not a single Settings-tab field anymore. The course's
    # creator is seeded in here at creation time (see create_course) but
    # isn't otherwise special once here.
    teacher_user_ids: Mapped[list[uuid.UUID]] = mapped_column(ARRAY(UUID(as_uuid=True)), default=list)

    title: Mapped[str] = mapped_column(String(300), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    duration_label: Mapped[str] = mapped_column(String(50), default="")  # display string e.g. "45 min" — not used for any calculation

    # Both optional. opens_at: before this, the course exists (admin can
    # build/assign it) but a learner can't open or progress it yet.
    # closes_at: a hard enrollment/completion cutoff — past it, no new
    # assignment and no further progress from a learner, but admin edit
    # access and anything already completed (certs, scores) stays intact.
    opens_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    closes_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    # Assignment — soft references to Team/User, same reasoning as Module.skill_ids:
    # union-merged on assign, never replaced, so re-assigning never drops an existing team.
    assigned_team_ids: Mapped[list[uuid.UUID]] = mapped_column(ARRAY(UUID(as_uuid=True)), default=list)
    assigned_user_ids: Mapped[list[uuid.UUID]] = mapped_column(ARRAY(UUID(as_uuid=True)), default=list)

    # Prerequisites / learning paths — other courses (in this org) that
    # must be 100% complete (same course_progress rule as everywhere
    # else) before a learner can open or complete anything in THIS
    # course. Soft-referenced ids, same reasoning as badge_ids/skill_ids
    # above (a join table buys nothing here, and the API layer validates
    # ids + rejects self-reference and cycles — see
    # course_service._would_create_cycle). Empty by default, so an
    # existing course's behavior never changes until an admin opts in —
    # same convention as sequential_unlock/completion_module_ids.
    prerequisite_course_ids: Mapped[list[uuid.UUID]] = mapped_column(ARRAY(UUID(as_uuid=True)), default=list)

    # Certificate on completion — soft-referenced badge_ids (Badge table exists now,
    # but badge_ids stays a plain array since Postgres can't FK individual array
    # elements without a join table). certificate_template_id IS a real FK now
    # that CertTemplate exists.
    certificate_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    certificate_template_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("cert_templates.id"), nullable=True)
    certificate_name: Mapped[str | None] = mapped_column(String(300), nullable=True)
    certificate_org_name: Mapped[str | None] = mapped_column(String(300), nullable=True)
    badge_ids: Mapped[list[uuid.UUID]] = mapped_column(ARRAY(UUID(as_uuid=True)), default=list)

    # Completion rules — both optional, both off by default so an existing
    # course's behavior never changes until an admin opts in.
    #
    # completion_module_ids: when non-empty, the course counts as complete
    # the moment EVERY module in this list is done, instead of the default
    # "every required module done" rule (see learn_service.course_progress)
    # — e.g. "video + quiz together complete the course" even if a 3rd,
    # required SCORM module is still sitting there unfinished. A plain
    # UUID array, not a join table or FK, same reasoning as
    # skill_ids/badge_ids below — validated at the API layer (courses.py),
    # which drops any id for a module that gets deleted.
    completion_module_ids: Mapped[list[uuid.UUID]] = mapped_column(ARRAY(UUID(as_uuid=True)), default=list)
    # sequential_unlock: when true, a learner must finish module N (by
    # position order) before module N+1's content or completion becomes
    # reachable at all — the "video > scorm > quiz > certificate" chain.
    # False (the default) leaves every module open in any order, same as
    # before this existed.
    sequential_unlock: Mapped[bool] = mapped_column(Boolean, default=False)
    # completion_mode: only matters when completion_module_ids is
    # non-empty (see above) — "all" (default) requires every listed
    # module to be done, "any" requires just one of them. Mirrors
    # Moodle's "Condition requires: ALL/ANY selected activities" control.
    # Plain string, not a DB enum, for the same cheap-migration reasons
    # as everywhere else in this file — validated as a Literal at the API
    # layer (schemas/course.py).
    completion_mode: Mapped[str] = mapped_column(String(10), default="all", nullable=False)

    # Gradebook pass/fail cutoff — the single weighted/aggregate course
    # grade (see gradebook_service.course_grade) must be at least this
    # percentage for a learner to be marked "Passed" there. Independent
    # of a QUIZ module's own `threshold` (that's a per-module pass mark
    # just for unlocking/completion); this is the course-wide number the
    # Gradebook tab reports. 50 is an arbitrary but ordinary default —
    # same reasoning as Module.threshold's own default.
    pass_mark: Mapped[int] = mapped_column(Integer, default=50, server_default=text("50"), nullable=False)

    # Course cover image — same dedup-ledger pattern as a module's own
    # file (see Module.file_key / storage_service.store_file): a storage
    # object key, not a URL, so the actual presigned URL is always
    # generated fresh on read (CourseOut._resolve_cover_image_url) and
    # never goes stale. Null = no cover set, the course card falls back
    # to its own placeholder.
    cover_image_key: Mapped[str | None] = mapped_column(String(500), nullable=True)

    # Draft/published gate — same idea as Module.published (see its
    # docstring), one level up: a brand-new course (create_course) is
    # created with this False, so an admin can spend a week building it
    # out — adding modules, a cover image, completion rules — without it
    # being even half-visible to any learner it gets assigned to in the
    # meantime. The admin flips it on explicitly (PATCH .../publish or
    # CourseUpdate.published) once it's actually ready.
    # Checked learner-side only (course_service.list_my_courses/
    # get_my_course) — the admin's own course-management view always
    # shows every course, draft or not, same as a module's own list.
    # server_default "true" so every row that existed before this column
    # did (created back when a course went live immediately) keeps
    # working exactly as before — nothing already-assigned and visible
    # silently disappears from a learner's course list.
    published: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("true"), nullable=False)

    # Enrolment methods — how a learner ends up enrolled, beyond the
    # always-available manual path (an Org Admin assigning a team/user
    # directly via assigned_team_ids/assigned_user_ids above, which needs
    # no flag of its own since it's never gated). Both default OFF —
    # server_default "false" so every course that existed before these
    # columns did keeps behaving exactly as before (manual-only) until an
    # admin opts in.
    #
    # self_enrol_enabled: when true, any org member can enrol themselves
    # (course_service.self_enrol) without an admin assigning them,
    # subject to the two restrictions below — same "open course" idea as
    # Moodle's self-enrolment method.
    self_enrol_enabled: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"), nullable=False)
    # Empty list = no country restriction (anyone can self-enrol). Plain
    # string array, not a join table — same reasoning as skill_ids/
    # badge_ids elsewhere in this codebase: short admin-authored lists,
    # no need for a relationship. Matched against User.country exactly.
    self_enrol_allowed_countries: Mapped[list[str]] = mapped_column(ARRAY(String), default=list)
    # Soft-referenced course id (same convention as prerequisite_course_ids
    # above) that must be 100% complete for THIS user before self-enrol is
    # allowed. Null = no such restriction. Deliberately separate from
    # prerequisite_course_ids: that one gates content/completion for a
    # learner already enrolled; this one gates the self-enrol action
    # itself, before they're enrolled at all — same course could plausibly
    # want different values for each, so one field doing both would be
    # the wrong default to force.
    self_enrol_required_course_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("courses.id"), nullable=True
    )
    # paid_enrol_enabled: when true (and paid_enrol_price is set), a
    # learner enrols by paying paid_enrol_price through Razorpay Checkout
    # (see api/v1/courses.py's enrol/checkout + enrol/verify, mirroring
    # billing.py's org-subscription checkout exactly) rather than an admin
    # assigning them or a free self-enrol click.
    paid_enrol_enabled: Mapped[bool] = mapped_column(Boolean, default=False, server_default=text("false"), nullable=False)
    # Paise (smallest INR unit) — same convention as OrgPayment.amount /
    # PlatformSettings.price_*_monthly. Null until an admin sets a price;
    # paid_enrol_enabled can't be turned on without one (validated at the
    # API layer, not here, since that needs the pair checked together).
    paid_enrol_price: Mapped[int | None] = mapped_column(Integer, nullable=True)

    org: Mapped["Org"] = relationship()
    # lazy="selectin": both of these get read into CourseOut on every
    # response. Left as the SQLAlchemy default (lazy="select"), accessing
    # them outside an awaited query — which is exactly what happens when
    # FastAPI serializes the response — raises MissingGreenlet under an
    # async session. selectin makes them load as an automatic follow-up
    # query during the original `await db.execute(select(Course)...)`
    # instead, so they're already in memory by the time serialization
    # (synchronous) touches them.
    category: Mapped["Category | None"] = relationship(lazy="selectin")
    modules: Mapped[list["Module"]] = relationship(
        back_populates="course", cascade="all, delete-orphan", order_by="Module.position", lazy="selectin"
    )
    # Groups/cohorts assigned to this course — see CourseGroup's
    # docstring. selectin for the same reason as modules above:
    # learn_service reads a learner's group membership
    # (member_group_ids) directly off this relationship during response
    # serialization, outside an awaited query, so it has to already be
    # in memory by then.
    #
    # Deliberately NOT "delete-orphan" (unlike modules above) — a group
    # can now be unassigned back to independent (course_id set to None)
    # from the org-wide Course Groups page rather than only ever being
    # deleted; "delete-orphan" would delete the group the instant it's
    # removed from this collection, i.e. the moment it's unassigned,
    # which is exactly the state this feature needs to preserve. Plain
    # "all" still deletes every group when the COURSE itself is deleted
    # (cascades the delete the normal way) — it just stops treating
    # "no longer has a course" as "delete me".
    groups: Mapped[list["CourseGroup"]] = relationship(
        back_populates="course", cascade="all", lazy="selectin"
    )
    # Every other table that owns a course_id FK and has no reason to
    # outlive the course it belongs to — added after delete_course
    # (courses.py) turned out to only cascade modules/groups above,
    # crashing with a ForeignKeyViolationError (course_announcements,
    # first reported) the moment a course had ANY row in one of these.
    # One-directional (no back_populates) — plain cascade-on-delete is
    # all any of these need; nothing reads a `.course` attribute back
    # off any of them. live_class.course_id/notification.course_id are
    # deliberately NOT here (both nullable, cross-cutting tags on an
    # otherwise-standalone row, not owned by the course) — delete_course
    # nulls those out explicitly instead of deleting the rows.
    due_overrides: Mapped[list["CourseDueOverride"]] = relationship(cascade="all, delete-orphan")
    announcements: Mapped[list["CourseAnnouncement"]] = relationship(cascade="all, delete-orphan")
    enrolment_payments: Mapped[list["CourseEnrolmentPayment"]] = relationship(cascade="all, delete-orphan")
    ratings: Mapped[list["CourseRating"]] = relationship(cascade="all, delete-orphan")
    suspensions: Mapped[list["CourseSuspension"]] = relationship(cascade="all, delete-orphan")
    # scope=COURSE point rules only (course_id is unset for scope=MODULE
    # rows — see PointRule's docstring) — a course-scoped rule has no
    # meaning once its course is gone, same reasoning as the others
    # above, not a "detach" case like live_class/notification.
    course_point_rules: Mapped[list["PointRule"]] = relationship(cascade="all, delete-orphan")
