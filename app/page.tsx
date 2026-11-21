import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import {
  Badge,
  DataTable,
  EmptyState,
  Mono,
  PageHeader,
  SectionTitle,
  StatCard,
  StatGrid,
} from "@/components/ui";
import { getClients } from "@/lib/clients-store";
import { statusTone } from "@/lib/order-status";
import { getOrders } from "@/lib/orders-store";
import { getProviders } from "@/lib/providers-store";
import { getProducts } from "@/lib/products-store";
import styles from "./orders/orders.module.css";

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("es-ES", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

async function OverviewStats() {
  await connection();
  const [clients, providers, products, orders] = await Promise.all([
    getClients(),
    getProviders(),
    getProducts(),
    getOrders(),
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
  const [orders, clients] = await Promise.all([getOrders(), getClients()]);
  const byId = new Map(clients.map((c) => [c.id, c]));
  const recent = orders.slice(0, 8);

  if (recent.length === 0) {
    return (
      <EmptyState>
        No orders yet. Create one from the Orders page.
      </EmptyState>
    );
  }

  return (
    <DataTable>
      <thead>
        <tr>
          <th>Order</th>
          <th>Client</th>
          <th>Date</th>
          <th>Matched</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        {recent.map((order) => {
          const client = byId.get(order.clientId);
          const matched = order.lines.filter((l) => l.matched).length;
          return (
            <tr key={order.id}>
              <td>
                <Link href={`/orders/${order.id}`} className={styles.orderLink}>
                  <Mono>{order.id}</Mono>
                </Link>
              </td>
              <td>{client?.name ?? "—"}</td>
              <td>{formatWhen(order.createdAt)}</td>
              <td>
                <Badge tone={matched > 0 ? "ok" : "neutral"}>
                  {matched}/{order.lines.length}
                </Badge>
              </td>
              <td>
                <Badge tone={statusTone(order.status)}>{order.status}</Badge>
              </td>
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
        description="Operations snapshot from local dumps and incoming orders."
      />

      <Suspense
        fallback={
          <StatGrid>
            <StatCard label="Clients" value="…" />
            <StatCard label="Providers" value="…" />
            <StatCard label="Products" value="…" />
            <StatCard label="Orders" value="…" />
          </StatGrid>
        }
      >
        <OverviewStats />
      </Suspense>

      <SectionTitle>Recent orders</SectionTitle>
      <Suspense fallback={<EmptyState>Loading…</EmptyState>}>
        <RecentOrders />
      </Suspense>
    </>
  );
}
