"""One small helper, factored out of what used to be three near-identical
inline if/else ternaries (deps.py's get_current_user, auth.py's /login and
/google/join) that each decided what message to show a user whose org is
OrgStatus.SUSPENDED, branching only on suspension_reason. Centralized here
so a new reason (see "schema_provisioning" below) only needs a message
written once, not once per call site that happened to be found."""


def suspension_detail_message(suspension_reason: str | None) -> str:
    """The 403 "detail" text for a SUSPENDED org, chosen by why it's
    suspended. Callers already gate on org.status == OrgStatus.SUSPENDED
    themselves (and on trial_expired being let through further, where
    that applies) — this only picks the wording."""
    if suspension_reason == "trial_expired":
        return "Your 15-day free trial has ended. Upgrade to a paid plan to keep using Riosmart LMS."
    if suspension_reason == "schema_provisioning":
        # Set by tenant_schema_service.provision_org_schema for the
        # (usually short) window it has this org SUSPENDED while its
        # dedicated schema is created and its data copied over — see
        # that function's docstring. Deliberately not scary/permanent-
        # sounding like the fallback below, since this is expected to
        # clear on its own within a couple of minutes.
        return "Your organization is being upgraded right now — this usually takes a minute or two. Please try again shortly."
    return "Your organization has been suspended. Contact your Riosmart representative."
