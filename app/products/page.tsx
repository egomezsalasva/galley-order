import { Suspense } from "react";
import { connection } from "next/server";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { formatEuroPrice } from "@/lib/format";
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
  const cheapestPriceByProduct = new Map<string, string>();
  for (const row of productProviders) {
    const list = providersByProduct.get(row.productId) ?? [];
    list.push({
      providerId: row.providerId,
      label: row.providerName?.trim() || row.providerId,
    });
    providersByProduct.set(row.productId, list);
    const current = cheapestPriceByProduct.get(row.productId);
    if (
      !current ||
      parsePurchasePrice(row.purchasePrice) < parsePurchasePrice(current)
    ) {
      cheapestPriceByProduct.set(row.productId, row.purchasePrice);
    }
  }
  for (const [, list] of providersByProduct) {
    list.sort((a, b) => a.label.localeCompare(b.label, "es"));
  }

  const rows: ProductTableRow[] = products.map((product) => {
    const purchase = cheapestPriceByProduct.get(product.id);
    return {
      id: product.id,
      name: product.name,
      description: product.description,
      cost: product.cost,
      purchasePrice: purchase ? formatEuroPrice(purchase) : null,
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
        description={`Local product catalog · ${countLabel}. Click a product for providers and price history.`}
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
