import { DataTable, Mono, Muted, PageHeader } from "@/components/ui";
import { providers } from "@/lib/mock-data";

export default function ProvidersPage() {
  return (
    <>
      <PageHeader
        title="Providers"
        description="Suppliers synced or pending from Holded contacts."
      />
      <DataTable>
        <thead>
          <tr>
            <th>Name</th>
            <th>Category</th>
            <th>Email</th>
            <th>Holded ID</th>
          </tr>
        </thead>
        <tbody>
          {providers.map((provider) => (
            <tr key={provider.id}>
              <td>{provider.name}</td>
              <td>{provider.category ?? <Muted>—</Muted>}</td>
              <td>
                {provider.email ? provider.email : <Muted>—</Muted>}
              </td>
              <td>
                {provider.holdedContactId ? (
                  <Mono>{provider.holdedContactId}</Mono>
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
