import { Suspense } from "react";
import { connection } from "next/server";
import { EmptyState } from "@/components/ui";
import { buildPendingOrdersByClientId } from "@/lib/client-status";
import { getClients } from "@/lib/clients-store";
import { getOrders } from "@/lib/orders-store";
import { AddClientModal } from "./AddClientModal";
import { ClientsTable } from "./ClientsTable";
import { DumpClientsButton } from "./DumpClientsButton";

async function ClientsContent() {
  await connection();
  const [clients, orders] = await Promise.all([getClients(), getOrders()]);
  const countLabel =
    clients.length === 1 ? "1 client" : `${clients.length} clients`;

  const pendingOrdersByClientId = Object.fromEntries(
    buildPendingOrdersByClientId(orders),
  );

  return (
    <ClientsTable
      rows={clients}
      countLabel={countLabel}
      pendingOrdersByClientId={pendingOrdersByClientId}
      headerActions={
        <>
          <DumpClientsButton />
          <AddClientModal />
        </>
      }
    />
  );
}

export default function ClientsPage() {
  return (
    <Suspense fallback={<EmptyState>Loading local clients…</EmptyState>}>
      <ClientsContent />
    </Suspense>
  );
}
