import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { EmptyState, PageHeader, SectionTitle } from "@/components/ui";
import { getPriceHistoryForProduct } from "@/lib/product-providers-price-history-store";
import { getProductProvidersForProduct } from "@/lib/product-providers-store";
import { getProductById } from "@/lib/products-store";
import styles from "../products.module.css";
import { ProviderCard } from "./ProviderCard";

type PageProps = {
  params: Promise<{ id: string }>;
};

async function ProductDetail({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const product = await getProductById(id);
  if (!product) notFound();

  const [providers, history] = await Promise.all([
    getProductProvidersForProduct(id),
    getPriceHistoryForProduct(id),
  ]);

  const historyByProvider = new Map<string, typeof history>();
  for (const row of history) {
    const list = historyByProvider.get(row.providerId) ?? [];
    list.push(row);
    historyByProvider.set(row.providerId, list);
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
        <SectionTitle>Providers</SectionTitle>
        {providers.length === 0 ? (
          <EmptyState>
            No providers linked yet. Dump from Holded when a supplier + purchase
            price exists, or they will appear as prices are tracked over time.
          </EmptyState>
        ) : (
          <div className={styles.providerGrid}>
            {providers.map((row) => (
              <ProviderCard
                key={`${row.productId}-${row.providerId}`}
                productId={row.productId}
                providerId={row.providerId}
                providerName={row.providerName}
                purchasePrice={row.purchasePrice}
                sellingPrice={row.sellingPrice}
                lastUpdatedAt={row.lastUpdatedAt}
                history={historyByProvider.get(row.providerId) ?? []}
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
