import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.category import Category
from app.models.course import Course

UNCATEGORIZED = "Uncategorized"

# A top-level category (parent_id is None) is depth 1. Four levels deep
# keeps the admin UI's dropdown/tree readable — see category_service's
# own docstring on Category for the "children are promoted, never
# deleted or re-parented" rule this pairs with.
MAX_CATEGORY_DEPTH = 4


class CategoryError(Exception):
    """Plain-message exception for an invalid parent choice — turned
    into a 400 by the API layer, same convention as CouponError."""


async def list_categories_with_counts(db: AsyncSession, org_id: uuid.UUID) -> list[tuple[Category, int]]:
    result = await db.execute(
        select(Category, func.count(Course.id).label("course_count"))
        .outerjoin(Course, Course.category_id == Category.id)
        .where(Category.org_id == org_id)
        .group_by(Category.id)
    )
    return result.all()


async def _get_ancestor_chain(db: AsyncSession, category_id: uuid.UUID, org_id: uuid.UUID) -> list[uuid.UUID]:
    """Walks parent_id pointers up to the root, returning the chain of
    ids from (but not including) `category_id` up to the top-level
    ancestor. Capped at MAX_CATEGORY_DEPTH + 1 hops as a defensive bound
    against a cycle that somehow got into the data — this should never
    actually loop, since both create and update reject anything that
    would create one."""
    chain: list[uuid.UUID] = []
    current_id: uuid.UUID | None = category_id
    for _ in range(MAX_CATEGORY_DEPTH + 1):
        result = await db.execute(
            select(Category.parent_id).where(Category.id == current_id, Category.org_id == org_id)
        )
        parent_id = result.scalar_one_or_none()
        if parent_id is None:
            break
        chain.append(parent_id)
        current_id = parent_id
    return chain


async def validate_parent(
    db: AsyncSession, org_id: uuid.UUID, parent_id: uuid.UUID | None, category_id: uuid.UUID | None = None,
) -> None:
    """Raises CategoryError if `parent_id` isn't usable as this
    category's parent: must exist in this org, must not be the category
    itself or one of its own descendants (a cycle), and must leave room
    for at least one more level (MAX_CATEGORY_DEPTH). `category_id` is
    None when creating a brand new category."""
    if parent_id is None:
        return
    if parent_id == category_id:
        raise CategoryError("A category can't be its own parent.")
    parent_result = await db.execute(select(Category).where(Category.id == parent_id, Category.org_id == org_id))
    parent = parent_result.scalar_one_or_none()
    if parent is None:
        raise CategoryError("Parent category not found.")
    parent_depth = len(await _get_ancestor_chain(db, parent_id, org_id)) + 1
    if parent_depth >= MAX_CATEGORY_DEPTH:
        raise CategoryError(f"Categories can only nest {MAX_CATEGORY_DEPTH} levels deep.")
    if category_id is not None:
        # Cycle check: if the category being edited appears in the
        # chosen parent's own ancestor chain, this parent is actually
        # one of the category's descendants.
        ancestors = await _get_ancestor_chain(db, parent_id, org_id)
        if category_id in ancestors:
            raise CategoryError("A category can't be nested under one of its own sub-categories.")


async def delete_category(db: AsyncSession, category: Category) -> None:
    """
    Courses tagged with this category are never deleted or left dangling —
    they fall back to Uncategorized, exactly like the admin UI's
    CategoryManager already promises in its confirm-delete warning.
    Its direct sub-categories are promoted to top-level (parent_id =
    None) rather than deleted too or re-parented to their grandparent —
    same "ask before assuming" reasoning: nobody asked for an entire
    sub-tree to disappear or silently move up a level.
    """
    result = await db.execute(select(Course).where(Course.category_id == category.id))
    for course in result.scalars().all():
        course.category_id = None  # NULL category_id renders as "Uncategorized" in the API response
    children_result = await db.execute(select(Category).where(Category.parent_id == category.id))
    for child in children_result.scalars().all():
        child.parent_id = None
    await db.delete(category)
    await db.commit()
