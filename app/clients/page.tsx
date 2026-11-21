import { DataTable, Mono, Muted, PageHeader } from "@/components/ui";
import { listContacts } from "@/lib/holded";
import { clients } from "@/lib/mock-data";

export const dynamic = "force-dynamic";

export default async function ClientsPage() {
  try {
    const contacts = await listContacts();
    console.log("[holded] contacts", contacts);
  } catch (error) {
    console.error("[holded] contacts fetch failed", error);
  }

  return (
    <>
      <PageHeader
        title="Clients"
        description="Restaurants and venues that place Galley orders."
      />
      <DataTable>
        <thead>
          <tr>
            <th>Name</th>
            <th>Email</th>
            <th>City</th>
            <th>Holded ID</th>
          </tr>
        </thead>
        <tbody>
          {clients.map((client) => (
            <tr key={client.id}>
              <td>{client.name}</td>
              <td>
                {client.email ? client.email : <Muted>—</Muted>}
              </td>
              <td>{client.city ?? <Muted>—</Muted>}</td>
              <td>
                {client.holdedContactId ? (
                  <Mono>{client.holdedContactId}</Mono>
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
