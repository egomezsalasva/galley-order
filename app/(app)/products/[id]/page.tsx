import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { EmptyState, PageHeader, SectionTitle } from "@/components/ui";
import { getPriceHistoryForProduct } from "@/lib/product-suppliers-price-history-store";
import { getProductSuppliersForProduct } from "@/lib/product-suppliers-store";
import { getProductById } from "@/lib/products-store";
import styles from "../products.module.css";
import { SupplierCard } from "./SupplierCard";

type PageProps = {
  params: Promise<{ id: string }>;
};

async function ProductDetail({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const product = await getProductById(id);
  if (!product) notFound();

  const [suppliers, history] = await Promise.all([
    getProductSuppliersForProduct(id),
    getPriceHistoryForProduct(id),
  ]);

  const historyBySupplier = new Map<string, typeof history>();
  for (const row of history) {
    const list = historyBySupplier.get(row.supplierId) ?? [];
    list.push(row);
    historyBySupplier.set(row.supplierId, list);
  }

  return (
    <>
      <Link href="/products" className={styles.backLink}>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M15 18l-6-6 6-6" />
        </svg>
        Back to products
      </Link>

      <PageHeader title={product.name} />
      {product.description ? (
        <p className={styles.productDescription}>{product.description}</p>
      ) : null}

      <section className={styles.section}>
        <SectionTitle>Suppliers</SectionTitle>
        {suppliers.length === 0 ? (
          <EmptyState>
            No suppliers linked yet. Dump from Holded when a supplier + purchase
            price exists, or they will appear as prices are tracked over time.
          </EmptyState>
        ) : (
          <div className={styles.supplierGrid}>
            {suppliers.map((row) => (
              <SupplierCard
                key={`${row.productId}-${row.supplierId}`}
                productId={row.productId}
                supplierId={row.supplierId}
                supplierName={row.supplierName}
                purchasePrice={row.purchasePrice}
                sellingPrice={row.sellingPrice}
                lastUpdatedAt={row.lastUpdatedAt}
                history={historyBySupplier.get(row.supplierId) ?? []}
              />
            ))}
          </div>
        )}
      </section>
    </>
  );
}

export default function ProductDetailPage({ params }: PageProps) {
  return (
    <Suspense fallback={<EmptyState>Loading product…</EmptyState>}>
      <ProductDetail params={params} />
    </Suspense>
  );
}
