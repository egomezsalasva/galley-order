import { Suspense } from "react";
import { connection } from "next/server";
import {
  Badge,
  DataTable,
  Mono,
  PageHeader,
  SectionTitle,
  StatCard,
  StatGrid,
} from "@/components/ui";
import { formatMoney, orders } from "@/lib/mock-data";
import { getClients } from "@/lib/clients-store";
import { getProviders } from "@/lib/providers-store";
import { getProducts } from "@/lib/products-store";
import { statusTone } from "@/lib/order-status";

async function OverviewStats() {
  await connection();
  const [clients, providers, products] = await Promise.all([
    getClients(),
    getProviders(),
    getProducts(),
  ]);

  return (
    <StatGrid>
      <StatCard label="Clients" value={clients.length} />
      <StatCard label="Providers" value={providers.length} />
      <StatCard label="Products" value={products.length} />
      <StatCard label="Orders" value={orders.length} />
    </StatGrid>
  );
}

async function RecentOrders() {
  await connection();
  const clients = await getClients();
  const byId = new Map(clients.map((c) => [c.id, c]));
  const recent = [...orders].sort((a, b) =>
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
        {recent.map((order) => {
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

export default function OverviewPage() {
  return (
    <>
      <PageHeader
        title="Overview"
        description="Operations snapshot. Data is mocked until Neon is wired."
      />

      <Suspense
        fallback={
          <StatGrid>
            <StatCard label="Clients" value="…" />
            <StatCard label="Providers" value="…" />
            <StatCard label="Products" value="…" />
            <StatCard label="Orders" value={orders.length} />
          </StatGrid>
        }
      >
        <OverviewStats />
      </Suspense>

      <SectionTitle>Recent orders</SectionTitle>
      <Suspense
        fallback={
          <DataTable>
            <tbody>
              <tr>
                <td>Loading…</td>
              </tr>
            </tbody>
          </DataTable>
        }
      >
        <RecentOrders />
      </Suspense>
    </>
  );
}
