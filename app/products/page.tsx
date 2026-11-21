import { DataTable, Mono, Muted, PageHeader } from "@/components/ui";
import { products } from "@/lib/mock-data";

export default function ProductsPage() {
  return (
    <>
      <PageHeader
        title="Products"
        description="Catalog items available for Galley orders."
      />
      <DataTable>
        <thead>
          <tr>
            <th>SKU</th>
            <th>Name</th>
            <th>Unit</th>
            <th>Holded ID</th>
          </tr>
        </thead>
        <tbody>
          {products.map((product) => (
            <tr key={product.id}>
              <td>
                <Mono>{product.sku}</Mono>
              </td>
              <td>{product.name}</td>
              <td>{product.unit}</td>
              <td>
                {product.holdedProductId ? (
                  <Mono>{product.holdedProductId}</Mono>
                ) : (
                  <Muted>Not synced</Muted>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    </>
  );
}
