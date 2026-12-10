import { parseAmount } from "./price-calc";
import type {
  ProductSupplier,
  ProductSupplierLink,
  ProductSupplierPriceHistory,
} from "./types";

export function pricesEqual(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  if (a == null && b == null) return true;
  if (a == null || b == null) return false;
  const left = parseAmount(a);
  const right = parseAmount(b);
  if (left == null || right == null) {
    return (
      a.trim().replace(/\s/g, "").replace(",", ".") ===
      b.trim().replace(/\s/g, "").replace(",", ".")
    );
  }
  return left === right;
}

export function newHistoryId(): string {
  return `pph_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function supplierKey(productId: string, supplierId: string): string {
  return `${productId}::${supplierId}`;
}

/** Latest history row per product+supplier. */
export function latestHistoryBySupplier(
  history: ProductSupplierPriceHistory[],
): Map<string, ProductSupplierPriceHistory> {
  const latest = new Map<string, ProductSupplierPriceHistory>();
  for (const row of history) {
    const key = supplierKey(row.productId, row.supplierId);
    const current = latest.get(key);
    if (!current || row.changedAt > current.changedAt) {
      latest.set(key, row);
    }
  }
  return latest;
}

export function enrichSuppliersWithPrices(
  links: ProductSupplierLink[],
  history: ProductSupplierPriceHistory[],
): ProductSupplier[] {
  const latest = latestHistoryBySupplier(history);
  const enriched: ProductSupplier[] = [];
  for (const link of links) {
    const row = latest.get(supplierKey(link.productId, link.supplierId));
    if (!row) continue;
    enriched.push({
      ...link,
      purchasePrice: row.purchasePrice,
      sellingPrice: row.sellingPrice,
      lastUpdatedAt: row.changedAt,
    });
  }
  return enriched;
}

type UpsertInput = {
  productId: string;
  supplierId: string;
  supplierName: string | null;
  purchasePrice: string;
  sellingPrice?: string | null;
  at?: string;
  /** Set when recorded from an order; omit/null = manual. */
  orderId?: string | null;
};

/**
 * Ensures the product↔supplier link exists and appends history when
 * purchase and/or selling changed vs the latest snapshot.
 */
export function upsertProductSupplierPrice(
  links: ProductSupplierLink[],
  history: ProductSupplierPriceHistory[],
  input: UpsertInput,
): {
  links: ProductSupplierLink[];
  history: ProductSupplierPriceHistory[];
  changed: boolean;
} {
  const at = input.at ?? new Date().toISOString();
  const sellingPrice = input.sellingPrice ?? null;
  const linkIndex = links.findIndex(
    (row) =>
      row.productId === input.productId && row.supplierId === input.supplierId,
  );

  let nextLinks = links;
  if (linkIndex === -1) {
    nextLinks = [
      ...links,
      {
        productId: input.productId,
        supplierId: input.supplierId,
        supplierName: input.supplierName,
      },
    ];
  } else if (
    input.supplierName &&
    input.supplierName !== links[linkIndex]!.supplierName
  ) {
    nextLinks = links.slice();
    nextLinks[linkIndex] = {
      ...links[linkIndex]!,
      supplierName: input.supplierName,
    };
  }

  const latest = latestHistoryBySupplier(history).get(
    supplierKey(input.productId, input.supplierId),
  );

  // Skip duplicate snapshots unless tying this change to an order.
  if (
    !input.orderId &&
    latest &&
    pricesEqual(latest.purchasePrice, input.purchasePrice) &&
    pricesEqual(latest.sellingPrice, sellingPrice)
  ) {
    return { links: nextLinks, history, changed: false };
  }

  const nextHistory = [
    ...history,
    {
      id: newHistoryId(),
      productId: input.productId,
      supplierId: input.supplierId,
      purchasePrice: input.purchasePrice,
      sellingPrice,
      changedAt: at,
      orderId: input.orderId ?? null,
    },
  ];

  return { links: nextLinks, history: nextHistory, changed: true };
}
