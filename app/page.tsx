import {
  Badge,
  DataTable,
  Mono,
  PageHeader,
  SectionTitle,
  StatCard,
  StatGrid,
} from "@/components/ui";
import {
  clientById,
  clients,
  formatMoney,
  orders,
  products,
  providers,
} from "@/lib/mock-data";
import { statusTone } from "@/lib/order-status";

export default function OverviewPage() {
  const recent = [...orders].sort((a, b) =>
    b.orderedAt.localeCompare(a.orderedAt),
  );

  return (
    <>
      <PageHeader
        title="Overview"
        description="Operations snapshot. Data is mocked until Neon is wired."
      />

      <StatGrid>
        <StatCard label="Clients" value={clients.length} />
        <StatCard label="Providers" value={providers.length} />
        <StatCard label="Products" value={products.length} />
        <StatCard label="Orders" value={orders.length} />
      </StatGrid>

      <SectionTitle>Recent orders</SectionTitle>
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
          {recent.map((order) => {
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
