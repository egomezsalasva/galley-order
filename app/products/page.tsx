import { Suspense } from "react";
import { connection } from "next/server";
import { EmptyState } from "@/components/ui";
import { formatEuroPrice, priceMargin } from "@/lib/format";
import { parsePurchasePrice } from "@/lib/order-line-providers";
import { getOrders } from "@/lib/orders-store";
import { listDuplicateGroups } from "@/lib/product-duplicates";
import { getProductProviders } from "@/lib/product-providers-store";
import { getProducts } from "@/lib/products-store";
import type { ProductTableRow } from "./ProductsTable";
import { ProductsView } from "./ProductsView";

async function ProductsContent() {
  await connection();
  const [products, productProviders, orders] = await Promise.all([
    getProducts(),
    getProductProviders(),
    getOrders(),
  ]);

  const orderProductIds = new Set<string>();
  for (const order of orders) {
    for (const line of order.lines) {
      if (line.productId) orderProductIds.add(line.productId);
    }
  }

  const providersByProduct = new Map<
    string,
    { providerId: string; label: string }[]
  >();
  const cheapestByProduct = new Map<
    string,
    { purchasePrice: string; sellingPrice: string | null }
  >();
  for (const row of productProviders) {
    const list = providersByProduct.get(row.productId) ?? [];
    list.push({
      providerId: row.providerId,
      label: row.providerName?.trim() || row.providerId,
    });
    providersByProduct.set(row.productId, list);
    const current = cheapestByProduct.get(row.productId);
    if (
      !current ||
      parsePurchasePrice(row.purchasePrice) <
        parsePurchasePrice(current.purchasePrice)
    ) {
      cheapestByProduct.set(row.productId, {
        purchasePrice: row.purchasePrice,
        sellingPrice: row.sellingPrice,
      });
    }
  }
  for (const [, list] of providersByProduct) {
    list.sort((a, b) => a.label.localeCompare(b.label, "es"));
  }

  const rows: ProductTableRow[] = products.map((product) => {
    const prices = cheapestByProduct.get(product.id);
    const margin = prices
      ? priceMargin(prices.purchasePrice, prices.sellingPrice)
      : null;
    return {
      id: product.id,
      name: product.name,
      description: product.description,
      purchasePrice: prices ? formatEuroPrice(prices.purchasePrice) : null,
      sellingPrice: prices?.sellingPrice
        ? formatEuroPrice(prices.sellingPrice)
        : null,
      margin,
      holdedId: product.holdedId,
      providers: providersByProduct.get(product.id) ?? [],
    };
  });

  const duplicateGroups = listDuplicateGroups(products);

  return (
    <ProductsView
      rows={rows}
      orderProductIds={[...orderProductIds]}
      duplicateGroups={duplicateGroups}
    />
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<EmptyState>Loading local products…</EmptyState>}>
      <ProductsContent />
    </Suspense>
  );
}
