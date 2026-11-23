import { Suspense } from "react";
import { connection } from "next/server";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { formatEuroPrice, priceMargin } from "@/lib/format";
import { parsePurchasePrice } from "@/lib/order-line-providers";
import { getProductProviders } from "@/lib/product-providers-store";
import { getProducts } from "@/lib/products-store";
import { ProductsTable, type ProductTableRow } from "./ProductsTable";

async function ProductsContent() {
  await connection();
  const [products, productProviders] = await Promise.all([
    getProducts(),
    getProductProviders(),
  ]);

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

  const countLabel =
    products.length === 1 ? "1 product" : `${products.length} products`;

  return (
    <>
      <PageHeader
        title="Products"
        actions={<Badge tone="neutral">{countLabel}</Badge>}
      />

      {rows.length === 0 ? (
        <EmptyState>No local products yet.</EmptyState>
      ) : (
        <ProductsTable rows={rows} />
      )}
    </>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<EmptyState>Loading local products…</EmptyState>}>
      <ProductsContent />
    </Suspense>
  );
}
