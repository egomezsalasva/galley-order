import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  Mono,
  Muted,
  PageHeader,
} from "@/components/ui";
import { getProductProviders } from "@/lib/product-providers-store";
import { getProducts } from "@/lib/products-store";
import { dumpProductsFromHolded, removeProduct } from "./actions";
import styles from "./products.module.css";

async function ProductsContent() {
  await connection();
  const [products, productProviders] = await Promise.all([
    getProducts(),
    getProductProviders(),
  ]);

  const providerCountByProduct = new Map<string, number>();
  for (const row of productProviders) {
    providerCountByProduct.set(
      row.productId,
      (providerCountByProduct.get(row.productId) ?? 0) + 1,
    );
  }

  const countLabel =
    products.length === 1 ? "1 product" : `${products.length} products`;

  return (
    <>
      <PageHeader
        title="Products"
        description={`Local product catalog · ${countLabel}. Click a product for providers and price history.`}
        actions={
          <>
            <Badge tone="neutral">{countLabel}</Badge>
            <form action={dumpProductsFromHolded}>
              <Button>Dump from Holded</Button>
            </form>
          </>
        }
      />

      {products.length === 0 ? (
        <EmptyState>
          No local products yet. Use “Dump from Holded” to import the catalog.
        </EmptyState>
      ) : (
        <DataTable>
          <thead>
            <tr>
              <th>Name</th>
              <th>Description</th>
              <th>Cost</th>
              <th>Providers</th>
              <th>Holded ID</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => {
              const providerCount = providerCountByProduct.get(product.id) ?? 0;
              return (
                <tr key={product.id}>
                  <td>
                    <Link
                      href={`/products/${product.id}`}
                      className={styles.productLink}
                    >
                      {product.name}
                    </Link>
                  </td>
                  <td>
                    {product.description ? (
                      product.description
                    ) : (
                      <Muted>—</Muted>
                    )}
                  </td>
                  <td>
                    {product.cost ? (
                      <Mono>{product.cost}</Mono>
                    ) : (
                      <Muted>—</Muted>
                    )}
                  </td>
                  <td>{providerCount}</td>
                  <td>
                    {product.holdedId ? (
                      <Mono>{product.holdedId}</Mono>
                    ) : (
                      <Muted>—</Muted>
                    )}
                  </td>
                  <td>
                    <form action={removeProduct.bind(null, product.id)}>
                      <Button variant="danger">Remove</Button>
                    </form>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </DataTable>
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
