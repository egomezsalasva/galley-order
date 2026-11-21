import { Suspense } from "react";
import { connection } from "next/server";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { getClients } from "@/lib/clients-store";
import { ClientsTable } from "./ClientsTable";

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
        actions={<Badge tone="neutral">{countLabel}</Badge>}
      />

      {clients.length === 0 ? (
        <EmptyState>No local clients yet.</EmptyState>
      ) : (
        <ClientsTable rows={clients} />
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
