import { asc, eq, isNull } from "drizzle-orm";
import { getDb } from "./db";
import { productCategories } from "./db/schema";
import type { ProductCategory, ProductCategoryTreeNode } from "./types";

export function newLocalCategoryId(): string {
  return `cat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function getCategories(): Promise<ProductCategory[]> {
  const db = getDb();
  return db
    .select()
    .from(productCategories)
    .orderBy(asc(productCategories.sortOrder), asc(productCategories.name));
}

export async function getCategoryById(
  id: string,
): Promise<ProductCategory | undefined> {
  const db = getDb();
  const rows = await db
    .select()
    .from(productCategories)
    .where(eq(productCategories.id, id))
    .limit(1);
  return rows[0];
}

export function buildCategoryTree(
  categories: ProductCategory[],
): ProductCategoryTreeNode[] {
  const byId = new Map<string, ProductCategoryTreeNode>();
  for (const category of categories) {
    byId.set(category.id, { ...category, children: [] });
  }

  const roots: ProductCategoryTreeNode[] = [];
  for (const node of byId.values()) {
    if (node.parentId && byId.has(node.parentId)) {
      byId.get(node.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  function sortNodes(nodes: ProductCategoryTreeNode[]) {
    nodes.sort((a, b) => {
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return a.name.localeCompare(b.name, "es");
    });
    for (const child of nodes) sortNodes(child.children);
  }
  sortNodes(roots);
  return roots;
}

/** Flatten tree to indented rows for lists / parent pickers. */
export function flattenCategoryTree(
  tree: ProductCategoryTreeNode[],
): Array<ProductCategory & { depth: number; pathLabel: string }> {
  const rows: Array<ProductCategory & { depth: number; pathLabel: string }> =
    [];

  function walk(nodes: ProductCategoryTreeNode[], ancestors: string[]) {
    for (const node of nodes) {
      const pathLabel = [...ancestors, node.name].join(" / ");
      rows.push({
        id: node.id,
        name: node.name,
        parentId: node.parentId,
        defaultSupplierId: node.defaultSupplierId,
        sortOrder: node.sortOrder,
        depth: ancestors.length,
        pathLabel,
      });
      walk(node.children, [...ancestors, node.name]);
    }
  }

  walk(tree, []);
  return rows;
}

export function collectDescendantIds(
  categories: ProductCategory[],
  rootId: string,
): Set<string> {
  const childrenByParent = new Map<string | null, string[]>();
  for (const category of categories) {
    const key = category.parentId;
    const list = childrenByParent.get(key) ?? [];
    list.push(category.id);
    childrenByParent.set(key, list);
  }

  const result = new Set<string>();
  const stack = [...(childrenByParent.get(rootId) ?? [])];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (result.has(id)) continue;
    result.add(id);
    for (const childId of childrenByParent.get(id) ?? []) {
      stack.push(childId);
    }
  }
  return result;
}

export async function addCategory(
  category: ProductCategory,
): Promise<ProductCategory> {
  const db = getDb();
  await db.insert(productCategories).values(category);
  return category;
}

export async function updateCategory(
  category: ProductCategory,
): Promise<ProductCategory> {
  const db = getDb();
  await db
    .update(productCategories)
    .set({
      name: category.name,
      parentId: category.parentId,
      defaultSupplierId: category.defaultSupplierId,
      sortOrder: category.sortOrder,
    })
    .where(eq(productCategories.id, category.id));
  return category;
}

export async function countChildCategories(parentId: string): Promise<number> {
  const db = getDb();
  const rows = await db
    .select({ id: productCategories.id })
    .from(productCategories)
    .where(eq(productCategories.parentId, parentId));
  return rows.length;
}

export async function removeCategoryById(id: string): Promise<void> {
  const childCount = await countChildCategories(id);
  if (childCount > 0) {
    throw new Error("Remove or move subcategories before deleting this one");
  }
  const db = getDb();
  await db.delete(productCategories).where(eq(productCategories.id, id));
}

export async function nextSortOrder(parentId: string | null): Promise<number> {
  const db = getDb();
  const rows = await db
    .select({ sortOrder: productCategories.sortOrder })
    .from(productCategories)
    .where(
      parentId == null
        ? isNull(productCategories.parentId)
        : eq(productCategories.parentId, parentId),
    )
    .orderBy(asc(productCategories.sortOrder));
  if (rows.length === 0) return 0;
  return (rows[rows.length - 1]?.sortOrder ?? 0) + 1;
}
