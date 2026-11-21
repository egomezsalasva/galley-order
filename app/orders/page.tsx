import { Suspense } from "react";
import { connection } from "next/server";
import {
  Badge,
  DataTable,
  EmptyState,
  Mono,
  PageHeader,
} from "@/components/ui";
import { getClients } from "@/lib/clients-store";
import { formatMoney, orders } from "@/lib/mock-data";
import { statusTone } from "@/lib/order-status";

async function OrdersTable() {
  await connection();
  const clients = await getClients();
  const byId = new Map(clients.map((c) => [c.id, c]));
  const sorted = [...orders].sort((a, b) =>
    b.orderedAt.localeCompare(a.orderedAt),
  );

  return (
    <DataTable>
      <thead>
        <tr>
          <th>Reference</th>
          <th>Client</th>
          <th>Date</th>
          <th>Status</th>
          <th>Total</th>
        </tr>
      </thead>
      <tbody>
        {sorted.map((order) => {
          const client = byId.get(order.clientId);
          return (
            <tr key={order.id}>
              <td>
                <Mono>{order.reference}</Mono>
              </td>
              <td>{client?.name ?? "—"}</td>
              <td>{order.orderedAt}</td>
              <td>
                <Badge tone={statusTone(order.status)}>{order.status}</Badge>
              </td>
              <td>{formatMoney(order.totalCents)}</td>
            </tr>
          );
        })}
      </tbody>
    </DataTable>
  );
}

export default function OrdersPage() {
  return (
    <>
      <PageHeader
        title="Orders"
        description="Purchase orders placed by clients."
      />
      <Suspense fallback={<EmptyState>Loading orders…</EmptyState>}>
        <OrdersTable />
      </Suspense>
    </>
  );
}
