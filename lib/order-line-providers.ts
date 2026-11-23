import type { IncomingOrderLine, ProductProvider } from "./types";

export function parsePurchasePrice(value: string): number {
  const amount = Number(value.trim().replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(amount) ? amount : Number.POSITIVE_INFINITY;
}

export function pickCheapestProvider(
  options: ProductProvider[],
): ProductProvider | null {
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

export function sortProvidersByPrice(
  options: ProductProvider[],
): ProductProvider[] {
  return [...options].sort(
    (a, b) =>
      parsePurchasePrice(a.purchasePrice) - parsePurchasePrice(b.purchasePrice),
  );
}

export function applyDefaultProviders(
  lines: IncomingOrderLine[],
  providers: ProductProvider[],
): IncomingOrderLine[] {
  const byProduct = new Map<string, ProductProvider[]>();
  for (const row of providers) {
    const list = byProduct.get(row.productId) ?? [];
    list.push(row);
    byProduct.set(row.productId, list);
  }

  return lines.map((line) => {
    if (!line.matched || !line.productId) return line;
    // Keep an existing pick if it still exists for this product.
    const options = byProduct.get(line.productId) ?? [];
    if (line.providerId) {
      const current = options.find((row) => row.providerId === line.providerId);
      if (current) {
        return {
          ...line,
          providerName: current.providerName,
          // Keep recorded actual cost; otherwise refresh last-buy ref.
          purchasePrice: line.purchaseRecordedAt
            ? line.purchasePrice
            : current.purchasePrice,
          sellingPrice: line.purchaseRecordedAt
            ? (line.sellingPrice ?? null)
            : null,
          purchaseRecordedAt: line.purchaseRecordedAt ?? null,
        };
      }
    }
    // Default: only provider, or cheapest when several.
    const cheapest = pickCheapestProvider(options);
    if (!cheapest) return line;
    return {
      ...line,
      providerId: cheapest.providerId,
      providerName: cheapest.providerName,
      purchasePrice: cheapest.purchasePrice,
      sellingPrice: null,
      purchaseRecordedAt: null,
    };
  });
}
