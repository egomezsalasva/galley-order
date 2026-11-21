import { Badge, DataTable, Mono, PageHeader } from "@/components/ui";
import { clientById, formatMoney, orders } from "@/lib/mock-data";
import { statusTone } from "@/lib/order-status";

export default function OrdersPage() {
  const sorted = [...orders].sort((a, b) =>
    b.orderedAt.localeCompare(a.orderedAt),
  );

  return (
    <>
      <PageHeader
        title="Orders"
        description="Purchase orders placed by clients."
      />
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
            const client = clientById(order.clientId);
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
    </>
  );
}
