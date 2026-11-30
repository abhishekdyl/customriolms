import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_capability, require_role
from app.core.database import get_db
from app.models.org import Org
from app.models.user import RoleName, User
from app.schemas.custom_role import (
    BuiltinRoleOut, BuiltinRoleUpdate, CapabilityGroupOut, CapabilityOut, CustomRoleIn, CustomRoleOut,
    CustomRoleUpdate, RoleArchetypeOut,
)
from app.services import audit_log_service, custom_role_service
from app.services.permission_service import ALL_CAPABILITIES, CAPABILITY_CATALOG, _TEAM_LEAD_CAPABILITIES, validate_capabilities
from app.models.custom_role import RoleScope

# The hardcoded default for each overridable built-in role, keyed the
# same way the URL path/request body identifies it ("team_lead" /
# "learner") — Learner's is simply empty, same as
# permission_service.BUILTIN_CAPABILITIES[RoleName.LEARNER].
_BUILTIN_ROLE_DEFAULTS: dict[str, tuple[str, frozenset[str]]] = {
    "team_lead": ("Team Lead", _TEAM_LEAD_CAPABILITIES),
    "learner": ("Learner", frozenset()),
}

# Defining roles — deciding what a role CAN grant — is reserved to the
# fixed Org Admin role itself (require_role, not require_capability): a
# custom role granting "manage custom roles" to itself would be a
# privilege-escalation path, and the org already chose to keep the
# built-in roles (including who can define new ones) fixed. Same
# reasoning as Moodle restricting "Define roles" to a site-level
# capability rather than letting it be delegated arbitrarily.
#
# No router-level dependency here (unlike the first cut of this file):
# list_roles below deliberately needs a looser gate than the rest, so
# each route now states its own requirement instead of inheriting one
# blanket ORG_ADMIN-only check that would also lock out list_roles.
router = APIRouter(prefix="/api/v1/custom-roles", tags=["custom-roles"])


@router.get(
    "/capabilities", response_model=list[CapabilityGroupOut],
    dependencies=[Depends(require_role(RoleName.ORG_ADMIN))],
)
async def get_capability_catalog():
    """The full, fixed catalog a custom role's capabilities are picked
    from — backs the "Define role" checkbox list. Doesn't change per org."""
    return [
        CapabilityGroupOut(group=group, capabilities=[CapabilityOut(key=k, label=label) for k, label in caps])
        for group, caps in CAPABILITY_CATALOG.items()
    ]


@router.get(
    "/archetypes", response_model=list[RoleArchetypeOut],
    dependencies=[Depends(require_role(RoleName.ORG_ADMIN))],
)
async def get_archetypes():
    """Starting points for the "New role" form — pick one and its
    capabilities + scope pre-fill the form, then customize freely from
    there. Org Admin and Team Lead are real reflections of what those
    built-in roles can do today (kept in sync automatically since this
    reads the same BUILTIN_CAPABILITIES the permission checks use) —
    picking one is just a convenient starting checkbox state, not a
    link to the built-in role itself."""
    return [
        RoleArchetypeOut(
            key="blank", label="Blank", description="Start with nothing selected",
            scope=RoleScope.ORG, capabilities=[],
        ),
        RoleArchetypeOut(
            key="org_admin", label="Org Admin",
            description="Every capability — full access across the whole org",
            scope=RoleScope.ORG, capabilities=sorted(ALL_CAPABILITIES),
        ),
        RoleArchetypeOut(
            key="team_lead", label="Team Lead",
            description="What a Team Lead can do today, scoped to their own team",
            scope=RoleScope.OWN_TEAM, capabilities=sorted(_TEAM_LEAD_CAPABILITIES),
        ),
    ]


@router.get("", response_model=list[CustomRoleOut], dependencies=[Depends(require_capability("users.view"))])
async def list_roles(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Deliberately looser than the rest of this router: this just reads
    the org's custom role names/capabilities (to label people's roles and
    populate role pickers), not define them, so anyone who can see the
    Users page — Team Lead, or a custom role with users.view — needs this
    to not 403, or every "Role" column/dropdown involving a custom role
    breaks for them even though they're only viewing, never managing
    roles. Org Admin/Super Admin still always pass (has_capability's
    built-in bypass)."""
    return await custom_role_service.list_custom_roles(db, current_user.org_id)


@router.post(
    "", response_model=CustomRoleOut, status_code=201,
    dependencies=[Depends(require_role(RoleName.ORG_ADMIN))],
)
async def create_role(body: CustomRoleIn, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    role = await custom_role_service.create_custom_role(db, current_user.org_id, body)
    await audit_log_service.record(
        db, org_id=current_user.org_id, actor=current_user, action="role.created",
        entity_type="custom_role", entity_id=role.id, entity_label=role.name,
        detail=f"Created role \"{role.name}\" ({len(role.capabilities)} capabilities, {role.scope} scope)",
    )
    return role


@router.patch(
    "/{role_id}", response_model=CustomRoleOut,
    dependencies=[Depends(require_role(RoleName.ORG_ADMIN))],
)
async def update_role(
    role_id: uuid.UUID, body: CustomRoleUpdate,
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    role = await custom_role_service.get_custom_role_or_404(db, role_id, current_user.org_id)
    name_before = role.name
    updated = await custom_role_service.update_custom_role(db, role, body)
    await audit_log_service.record(
        db, org_id=current_user.org_id, actor=current_user, action="role.updated",
        entity_type="custom_role", entity_id=role_id, entity_label=updated.name,
        detail=f"Updated role \"{name_before}\": {', '.join(sorted(body.model_dump(exclude_unset=True)))}",
    )
    return updated


@router.delete(
    "/{role_id}", status_code=204,
    dependencies=[Depends(require_role(RoleName.ORG_ADMIN))],
)
async def delete_role(role_id: uuid.UUID, db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    role = await custom_role_service.get_custom_role_or_404(db, role_id, current_user.org_id)
    name = role.name
    await custom_role_service.delete_custom_role(db, role)
    await audit_log_service.record(
        db, org_id=current_user.org_id, actor=current_user, action="role.deleted",
        entity_type="custom_role", entity_id=role_id, entity_label=name,
        detail=f"Deleted role \"{name}\"",
    )


def _builtin_role_out(role_key: str, org: Org) -> BuiltinRoleOut:
    label, default_caps = _BUILTIN_ROLE_DEFAULTS[role_key]
    override = org.team_lead_capabilities if role_key == "team_lead" else org.learner_capabilities
    return BuiltinRoleOut(
        role=role_key, label=label,
        capabilities=sorted(override) if override is not None else sorted(default_caps),
        default_capabilities=sorted(default_caps),
        is_customized=override is not None,
    )


@router.get(
    "/builtin", response_model=list[BuiltinRoleOut],
    dependencies=[Depends(require_role(RoleName.ORG_ADMIN))],
)
async def list_builtin_roles(db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Team Lead and Learner's capabilities, editable the same way a
    custom role's are — see Org.team_lead_capabilities/learner_capabilities's
    docstring for why Super Admin/Org Admin aren't here too (they bypass
    capability checks entirely; there's nothing to override)."""
    org = await db.get(Org, current_user.org_id)
    return [_builtin_role_out(key, org) for key in _BUILTIN_ROLE_DEFAULTS]


@router.patch(
    "/builtin/{role}", response_model=BuiltinRoleOut,
    dependencies=[Depends(require_role(RoleName.ORG_ADMIN))],
)
async def update_builtin_role(
    role: str, body: BuiltinRoleUpdate,
    db: AsyncSession = Depends(get_db), current_user: User = Depends(get_current_user),
):
    if role not in _BUILTIN_ROLE_DEFAULTS:
        raise HTTPException(status_code=404, detail="Not a built-in role that can be customized here")
    org = await db.get(Org, current_user.org_id)
    try:
        capabilities = validate_capabilities(body.capabilities) if body.capabilities is not None else None
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    if role == "team_lead":
        org.team_lead_capabilities = capabilities
    else:
        org.learner_capabilities = capabilities
    await db.commit()
    await db.refresh(org)
    label = _BUILTIN_ROLE_DEFAULTS[role][0]
    await audit_log_service.record(
        db, org_id=current_user.org_id, actor=current_user, action="role.updated",
        entity_type="builtin_role", entity_id=None, entity_label=label,
        detail=(
            f"Reset {label}'s capabilities to the default"
            if capabilities is None
            else f"Customized {label}'s capabilities ({len(capabilities)} capabilities)"
        ),
    )
    return _builtin_role_out(role, org)
