/** Compact category-tree snapshot for Hello Boss taxonomy advice. */
export type CategoriesAiRow = {
  id: string;
  name: string;
  path: string;
  defaultSupplierName: string | null;
};

export type CategoriesAiProduct = {
  id: string;
  name: string;
  description: string | null;
};

export type CategoriesAiContext = {
  categories: CategoriesAiRow[];
  /** Catalog products still needing a category (all products until assign exists). */
  products?: CategoriesAiProduct[];
  /** When set, seed the thread around placing this product. */
  focusProduct?: CategoriesAiProduct | null;
};

export function buildCategoriesSeedMessage(
  context: CategoriesAiContext,
): string {
  const count = context.categories.length;
  const label = count === 1 ? "1 category" : `${count} categories`;
  const product = context.focusProduct;
  if (product) {
    const detail = product.description?.trim()
      ? ` (${product.description.trim()})`
      : "";
    return `Hello Boss, the category tree is loaded (${label}). Where should **${product.name}**${detail} sit? Prefer an existing path; suggest a new subcategory only if nothing fits.`;
  }
  const pending = context.products?.length ?? 0;
  if (pending > 0) {
    const pendingLabel = pending === 1 ? "1 product" : `${pending} products`;
    return `Hello Boss, the category tree is loaded (${label}). ${pendingLabel} still need a category — flip through them below and hit ? to ask where one should sit.`;
  }
  return `Hello Boss, the category tree is loaded (${label}). Ask where a product should sit, or whether you need a new category/subcategory and under which parent.`;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asNullableString(value: unknown): string | null {
  if (value === null) return null;
  return asString(value);
}

function parseProduct(value: unknown): CategoriesAiProduct | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const id = asString(row.id);
  const name = asString(row.name);
  if (!id || !name) return null;
  return {
    id,
    name,
    description: asNullableString(row.description),
  };
}

/** Validate client-sent categories context for /api/ai/chat. */
export function parseCategoriesContext(
  value: unknown,
): CategoriesAiContext | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (!Array.isArray(record.categories)) return null;

  const categories: CategoriesAiRow[] = [];
  for (const item of record.categories) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const id = asString(row.id);
    const name = asString(row.name);
    const path = asString(row.path) ?? name;
    if (!id || !name || !path) continue;
    categories.push({
      id,
      name,
      path,
      defaultSupplierName: asNullableString(row.defaultSupplierName),
    });
  }

  const products: CategoriesAiProduct[] = [];
  if (Array.isArray(record.products)) {
    for (const item of record.products) {
      const product = parseProduct(item);
      if (product) products.push(product);
    }
  }

  const focusProduct = parseProduct(record.focusProduct);

  return { categories, products, focusProduct };
}

export function formatCategoriesContextBlock(
  context: CategoriesAiContext,
): string {
  return `CATEGORIES TREE CONTEXT (taxonomy advice — no mutations):
${JSON.stringify(context)}

Categories rules:
- Answer using this tree only (name + path; defaultSupplierName when useful).
- Help staff place products into existing categories, or advise whether a new category/subcategory is warranted and under which parent path.
- Prefer existing paths when a close match exists; suggest a new leaf only when nothing fits.
- products[] are catalog items still needing a category; when focusProduct is present, prioritize that product.
- In replies, use category names/paths only — never print category ids unless asked.
- Do not invent categories not in this context.
- Do not claim you created, renamed, moved, or deleted a category — this mode is advice only.`;
}
