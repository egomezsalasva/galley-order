import {
  matchCategoryFuzzy,
  resolveInheritedDefaultSupplierId,
} from "./category-match";
import type {
  IncomingOrderLine,
  ProductCategory,
  ProductSupplier,
} from "./types";

export function parsePurchasePrice(value: string): number {
  const amount = Number(value.trim().replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(amount) ? amount : Number.POSITIVE_INFINITY;
}

export function pickCheapestSupplier(
  options: ProductSupplier[],
): ProductSupplier | null {
  if (options.length === 0) return null;
  let best = options[0]!;
  let bestPrice = parsePurchasePrice(best.purchasePrice);
  for (let i = 1; i < options.length; i += 1) {
    const row = options[i]!;
    const price = parsePurchasePrice(row.purchasePrice);
    if (price < bestPrice) {
      best = row;
      bestPrice = price;
    }
  }
  return best;
}

export function sortSuppliersByPrice(
  options: ProductSupplier[],
): ProductSupplier[] {
  return [...options].sort(
    (a, b) =>
      parsePurchasePrice(a.purchasePrice) - parsePurchasePrice(b.purchasePrice),
  );
}

export type ApplyDefaultSuppliersOptions = {
  categories?: ProductCategory[];
  catalogSuppliers?: Array<{ id: string; name: string }>;
  /**
   * productId → supplierId most often used on recorded purchases.
   * Wins over category default when the line is matched to that product.
   */
  preferredSupplierByProduct?: Map<string, string>;
};

function resolveLineCategory(
  line: IncomingOrderLine,
  categories: ProductCategory[],
): ProductCategory | null {
  if (categories.length === 0) return null;
  if (line.categoryId) {
    const existing = categories.find((row) => row.id === line.categoryId);
    if (existing) return existing;
  }
  const matchText = (line.productName ?? line.query).trim();
  return matchCategoryFuzzy(matchText, categories);
}

/**
 * Attach matched category and fill missing supplier picks:
 * 1. Keep an existing pick
 * 2. Else historical preferred supplier for the matched product
 * 3. Else category default (including inherited from parents)
 */
export function applyDefaultSuppliers(
  lines: IncomingOrderLine[],
  suppliers: ProductSupplier[],
  options: ApplyDefaultSuppliersOptions = {},
): IncomingOrderLine[] {
  const byProduct = new Map<string, ProductSupplier[]>();
  for (const row of suppliers) {
    const list = byProduct.get(row.productId) ?? [];
    list.push(row);
    byProduct.set(row.productId, list);
  }

  const catalogById = new Map(
    (options.catalogSuppliers ?? []).map((row) => [row.id, row]),
  );
  const categories = options.categories ?? [];
  const preferredByProduct = options.preferredSupplierByProduct ?? new Map();

  return lines.map((line) => {
    const category = resolveLineCategory(line, categories);
    const withCategory: IncomingOrderLine = {
      ...line,
      categoryId: category?.id ?? line.categoryId ?? null,
      categoryName: category?.name ?? line.categoryName ?? null,
    };

    const productOptions =
      withCategory.matched && withCategory.productId
        ? (byProduct.get(withCategory.productId) ?? [])
        : [];

    // Keep an existing pick (manual, history, category, or prior rematch).
    if (withCategory.supplierId) {
      const current = productOptions.find(
        (row) => row.supplierId === withCategory.supplierId,
      );
      if (current) {
        return {
          ...withCategory,
          supplierName: current.supplierName,
          purchasePrice: withCategory.purchaseRecordedAt
            ? withCategory.purchasePrice
            : current.purchasePrice,
          sellingPrice: withCategory.purchaseRecordedAt
            ? (withCategory.sellingPrice ?? null)
            : null,
          purchaseRecordedAt: withCategory.purchaseRecordedAt ?? null,
        };
      }
      const catalog = catalogById.get(withCategory.supplierId);
      if (catalog && !withCategory.supplierName) {
        return { ...withCategory, supplierName: catalog.name };
      }
      return withCategory;
    }

    // Matched product → supplier most often bought from historically.
    if (withCategory.matched && withCategory.productId) {
      const preferredId = preferredByProduct.get(withCategory.productId);
      if (preferredId) {
        const linked = productOptions.find(
          (row) => row.supplierId === preferredId,
        );
        const catalog = catalogById.get(preferredId);
        if (linked || catalog) {
          return {
            ...withCategory,
            supplierId: preferredId,
            supplierName:
              linked?.supplierName?.trim() || catalog?.name || preferredId,
            purchasePrice: linked?.purchasePrice ?? null,
            sellingPrice: null,
            purchaseRecordedAt: null,
          };
        }
      }
    }

    // Category default (own or inherited from parent).
    if (categories.length > 0 && catalogById.size > 0) {
      const defaultId = resolveInheritedDefaultSupplierId(category, categories);
      if (defaultId) {
        const catalog = catalogById.get(defaultId);
        if (catalog) {
          const linked = productOptions.find(
            (row) => row.supplierId === catalog.id,
          );
          return {
            ...withCategory,
            supplierId: catalog.id,
            supplierName: linked?.supplierName?.trim() || catalog.name,
            purchasePrice: linked?.purchasePrice ?? null,
            sellingPrice: null,
            purchaseRecordedAt: null,
          };
        }
      }
    }

    return withCategory;
  });
}
