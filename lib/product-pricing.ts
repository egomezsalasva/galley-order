import type { ProductProvider, ProductProviderPriceHistory } from "./types";

export function pricesEqual(a: string, b: string): boolean {
  return normalizePrice(a) === normalizePrice(b);
}

function normalizePrice(value: string): string {
  return value.trim().replace(/\s/g, "").replace(",", ".");
}

export function newHistoryId(): string {
  return `pph_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

type UpsertInput = {
  productId: string;
  providerId: string;
  providerName: string | null;
  purchasePrice: string;
  at?: string;
};

/**
 * Upserts current product-provider price. Appends history on first sight or price change.
 * Never removes other providers for the same product.
 */
export function upsertProductProviderPrice(
  providers: ProductProvider[],
  history: ProductProviderPriceHistory[],
  input: UpsertInput,
): {
  providers: ProductProvider[];
  history: ProductProviderPriceHistory[];
  changed: boolean;
} {
  const at = input.at ?? new Date().toISOString();
  const existingIndex = providers.findIndex(
    (row) =>
      row.productId === input.productId && row.providerId === input.providerId,
  );

  if (existingIndex === -1) {
    const nextProviders = [
      ...providers,
      {
        productId: input.productId,
        providerId: input.providerId,
        providerName: input.providerName,
        purchasePrice: input.purchasePrice,
        lastUpdatedAt: at,
      },
    ];
    const nextHistory = [
      ...history,
      {
        id: newHistoryId(),
        productId: input.productId,
        providerId: input.providerId,
        price: input.purchasePrice,
        previousPrice: null,
        changedAt: at,
      },
    ];
    return { providers: nextProviders, history: nextHistory, changed: true };
  }

  const existing = providers[existingIndex];
  if (pricesEqual(existing.purchasePrice, input.purchasePrice)) {
    if (input.providerName && input.providerName !== existing.providerName) {
      const nextProviders = providers.slice();
      nextProviders[existingIndex] = {
        ...existing,
        providerName: input.providerName,
      };
      return { providers: nextProviders, history, changed: false };
    }
    return { providers, history, changed: false };
  }

  const nextProviders = providers.slice();
  nextProviders[existingIndex] = {
    ...existing,
    providerName: input.providerName ?? existing.providerName,
    purchasePrice: input.purchasePrice,
    lastUpdatedAt: at,
  };
  const nextHistory = [
    ...history,
    {
      id: newHistoryId(),
      productId: input.productId,
      providerId: input.providerId,
      price: input.purchasePrice,
      previousPrice: existing.purchasePrice,
      changedAt: at,
    },
  ];
  return { providers: nextProviders, history: nextHistory, changed: true };
}
