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
import { getProviders } from "@/lib/providers-store";
import { getProducts } from "@/lib/products-store";
import { dumpProductsFromHolded, removeProduct } from "./actions";

async function ProductsContent() {
  await connection();
  const [products, providers] = await Promise.all([
    getProducts(),
    getProviders(),
  ]);
  const providersByHoldedId = new Map(
    providers
      .filter((p) => p.holdedId)
      .map((p) => [p.holdedId as string, p.name]),
  );
  const countLabel =
    products.length === 1 ? "1 product" : `${products.length} products`;

  return (
    <>
      <PageHeader
        title="Products"
        description={`Local dump of Holded products · ${countLabel}. Supplier names resolved from Holded contacts.`}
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
              <th>Purchase price</th>
              <th>Cost</th>
              <th>Supplier</th>
              <th>Holded ID</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => {
              const supplierName =
                product.supplierName ||
                (product.supplierId
                  ? providersByHoldedId.get(product.supplierId)
                  : undefined) ||
                null;

              return (
                <tr key={product.id}>
                  <td>{product.name}</td>
                  <td>
                    {product.description ? (
                      product.description
                    ) : (
                      <Muted>—</Muted>
                    )}
                  </td>
                  <td>
                    {product.purchasePrice ? (
                      <Mono>{product.purchasePrice}</Mono>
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
                  <td>
                    {supplierName ? (
                      supplierName
                    ) : product.supplierId ? (
                      <Mono>{product.supplierId}</Mono>
                    ) : (
                      <Muted>—</Muted>
                    )}
                  </td>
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
