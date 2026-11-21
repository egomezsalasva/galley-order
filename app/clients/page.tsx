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
import { getClients } from "@/lib/clients-store";
import { dumpClientsFromHolded, removeClient } from "./actions";

async function ClientsContent() {
  await connection();
  const clients = await getClients();
  const countLabel =
    clients.length === 1 ? "1 client" : `${clients.length} clients`;

  return (
    <>
      <PageHeader
        title="Clients"
        description={`Local dump of Holded clients · ${countLabel}. Remove only deletes locally — Holded is unchanged.`}
        actions={
          <>
            <Badge tone="neutral">{countLabel}</Badge>
            <form action={dumpClientsFromHolded}>
              <Button>Dump from Holded</Button>
            </form>
          </>
        }
      />

      {clients.length === 0 ? (
        <EmptyState>
          No local clients yet. Use “Dump from Holded” to import clients.
        </EmptyState>
      ) : (
        <DataTable>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Phone</th>
              <th>Holded ID</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {clients.map((client) => (
              <tr key={client.id}>
                <td>{client.name}</td>
                <td>{client.email ? client.email : <Muted>—</Muted>}</td>
                <td>{client.phone ? client.phone : <Muted>—</Muted>}</td>
                <td>
                  {client.holdedId ? (
                    <Mono>{client.holdedId}</Mono>
                  ) : (
                    <Muted>—</Muted>
                  )}
                </td>
                <td>
                  <form action={removeClient.bind(null, client.id)}>
                    <Button variant="danger">Remove</Button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
    </>
  );
}

export default function ClientsPage() {
  return (
    <Suspense fallback={<EmptyState>Loading local clients…</EmptyState>}>
      <ClientsContent />
    </Suspense>
  );
}
