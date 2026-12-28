import type { Category } from "@/lib/types";

// Mirrors category_service.MAX_CATEGORY_DEPTH on the backend — a
// top-level category (parent_id null) is depth 1. Kept in sync by hand
// since it's a simple constant, not something worth a round-trip.
// Shared by both places a category create/edit form lives: the full
// Categories page (app/[org]/(dashboard)/categories/page.tsx) and the
// inline manager embedded in the Courses page's filter bar
// (components/shell/courses/category-manager.tsx).
export const MAX_CATEGORY_DEPTH = 4;

/** depth of each category, computed by walking parent_id pointers in the
 * already-fetched flat list — top-level (no parent) is depth 1. */
export function computeDepths(categories: Category[]): Map<string, number> {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const depths = new Map<string, number>();
  const depthOf = (id: string, guard = 0): number => {
    if (depths.has(id)) return depths.get(id)!;
    const cat = byId.get(id);
    if (!cat || !cat.parent_id || guard > MAX_CATEGORY_DEPTH) return 1;
    const d = 1 + depthOf(cat.parent_id, guard + 1);
    depths.set(id, d);
    return d;
  };
  for (const c of categories) depths.set(c.id, depthOf(c.id));
  return depths;
}

/** Every descendant (child, grandchild, ...) of `id`, used to keep the
 * parent-picker from offering a cycle when editing an existing category. */
export function descendantsOf(id: string, categories: Category[]): Set<string> {
  const childrenOf = new Map<string, string[]>();
  for (const c of categories) {
    if (!c.parent_id) continue;
    childrenOf.set(c.parent_id, [...(childrenOf.get(c.parent_id) ?? []), c.id]);
  }
  const result = new Set<string>();
  const stack = [...(childrenOf.get(id) ?? [])];
  while (stack.length) {
    const next = stack.pop()!;
    if (result.has(next)) continue;
    result.add(next);
    stack.push(...(childrenOf.get(next) ?? []));
  }
  return result;
}

/** Flattens the category list into tree order (each top-level category
 * immediately followed by its own children, recursively) so a list can
 * render as an indented tree without a separate tree component. */
export function treeOrder(categories: Category[]): Category[] {
  const byParent = new Map<string | null, Category[]>();
  for (const c of categories) {
    const key = c.parent_id;
    byParent.set(key, [...(byParent.get(key) ?? []), c]);
  }
  const result: Category[] = [];
  const visit = (parentId: string | null, guard = 0) => {
    if (guard > MAX_CATEGORY_DEPTH) return; // same defensive bound as the backend's ancestor walk
    for (const c of byParent.get(parentId) ?? []) {
      result.push(c);
      visit(c.id, guard + 1);
    }
  };
  visit(null);
  return result;
}

/** Parent-dropdown options for a NEW category: anything that still has
 * room for one more level underneath it. */
export function parentOptionsForCreate(categories: Category[], depths: Map<string, number>): Category[] {
  return categories.filter((c) => (depths.get(c.id) ?? 1) < MAX_CATEGORY_DEPTH);
}

/** Parent-dropdown options when editing `categoryId`: same depth rule,
 * plus excludes the category itself and its own descendants (a cycle). */
export function parentOptionsForEdit(categoryId: string, categories: Category[], depths: Map<string, number>): Category[] {
  const excluded = descendantsOf(categoryId, categories);
  excluded.add(categoryId);
  return categories.filter((c) => !excluded.has(c.id) && (depths.get(c.id) ?? 1) < MAX_CATEGORY_DEPTH);
}
