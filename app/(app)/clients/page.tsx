import { Suspense } from "react";
import { connection } from "next/server";
import { EmptyState } from "@/components/ui";
import { getClients } from "@/lib/clients-store";
import { ClientsTable } from "./ClientsTable";

async function ClientsContent() {
  await connection();
  const clients = await getClients();
  const countLabel =
    clients.length === 1 ? "1 client" : `${clients.length} clients`;

  if (clients.length === 0) {
    return <EmptyState>No local clients yet.</EmptyState>;
  }

  return <ClientsTable rows={clients} countLabel={countLabel} />;
}

export default function ClientsPage() {
  return (
    <Suspense fallback={<EmptyState>Loading local clients…</EmptyState>}>
      <ClientsContent />
    </Suspense>
  );
}
