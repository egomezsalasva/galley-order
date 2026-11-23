import { parseAmount } from "./price-calc";
import type {
  ProductProvider,
  ProductProviderLink,
  ProductProviderPriceHistory,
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

export function providerKey(productId: string, providerId: string): string {
  return `${productId}::${providerId}`;
}

/** Latest history row per product+provider. */
export function latestHistoryByProvider(
  history: ProductProviderPriceHistory[],
): Map<string, ProductProviderPriceHistory> {
  const latest = new Map<string, ProductProviderPriceHistory>();
  for (const row of history) {
    const key = providerKey(row.productId, row.providerId);
    const current = latest.get(key);
    if (!current || row.changedAt > current.changedAt) {
      latest.set(key, row);
    }
  }
  return latest;
}

export function enrichProvidersWithPrices(
  links: ProductProviderLink[],
  history: ProductProviderPriceHistory[],
): ProductProvider[] {
  const latest = latestHistoryByProvider(history);
  const enriched: ProductProvider[] = [];
  for (const link of links) {
    const row = latest.get(providerKey(link.productId, link.providerId));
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
  providerId: string;
  providerName: string | null;
  purchasePrice: string;
  sellingPrice?: string | null;
  at?: string;
  /** Set when recorded from an order; omit/null = manual. */
  orderId?: string | null;
};

/**
 * Ensures the product↔provider link exists and appends history when
 * purchase and/or selling changed vs the latest snapshot.
 */
export function upsertProductProviderPrice(
  links: ProductProviderLink[],
  history: ProductProviderPriceHistory[],
  input: UpsertInput,
): {
  links: ProductProviderLink[];
  history: ProductProviderPriceHistory[];
  changed: boolean;
} {
  const at = input.at ?? new Date().toISOString();
  const sellingPrice = input.sellingPrice ?? null;
  const linkIndex = links.findIndex(
    (row) =>
      row.productId === input.productId && row.providerId === input.providerId,
  );

  let nextLinks = links;
  if (linkIndex === -1) {
    nextLinks = [
      ...links,
      {
        productId: input.productId,
        providerId: input.providerId,
        providerName: input.providerName,
      },
    ];
  } else if (
    input.providerName &&
    input.providerName !== links[linkIndex]!.providerName
  ) {
    nextLinks = links.slice();
    nextLinks[linkIndex] = {
      ...links[linkIndex]!,
      providerName: input.providerName,
    };
  }

  const latest = latestHistoryByProvider(history).get(
    providerKey(input.productId, input.providerId),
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
      providerId: input.providerId,
      purchasePrice: input.purchasePrice,
      sellingPrice,
      changedAt: at,
      orderId: input.orderId ?? null,
    },
  ];

  return { links: nextLinks, history: nextHistory, changed: true };
}
