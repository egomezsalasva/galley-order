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
import { orderInvoiceProgress } from "@/lib/order-invoice-progress";
import {
  getAllInvoicesWithContext,
  getInvoiceKindCountsByOrderId,
} from "@/lib/order-invoices-store";
import { statusTone } from "@/lib/order-status";
import { getOrders } from "@/lib/orders-store";
import { listDuplicateGroups } from "@/lib/product-duplicates";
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

function actionTone(count: number): "ok" | "warn" {
  return count > 0 ? "warn" : "ok";
}

async function OverviewStats() {
  await connection();
  const [orders, products, invoiceCounts, invoices] = await Promise.all([
    getOrders(),
    getProducts(),
    getInvoiceKindCountsByOrderId(),
    getAllInvoicesWithContext(),
  ]);

  const missingProducts = orders.filter((order) =>
    order.lines.some((line) => !line.matched),
  ).length;

  const missingInvoices = orders.filter((order) => {
    const counts = invoiceCounts.get(order.id) ?? {
      provider: 0,
      client: 0,
      other: 0,
    };
    return !orderInvoiceProgress(order.lines, counts).complete;
  }).length;

  const unpaidInvoices = invoices.filter(
    (invoice) => invoice.kind === "client" && !invoice.paidAt,
  ).length;

  const duplicateGroups = listDuplicateGroups(products).length;

  return (
    <StatGrid>
      <StatCard
        label="Missing products"
        value={missingProducts}
        href="/orders"
        tone={actionTone(missingProducts)}
        hint={
          missingProducts > 0
            ? "Orders with unmatched lines"
            : "All order lines matched"
        }
      />
      <StatCard
        label="Missing invoices"
        value={missingInvoices}
        href="/orders"
        tone={actionTone(missingInvoices)}
        hint={
          missingInvoices > 0
            ? "Orders short provider or client PDFs"
            : "Invoice sets complete"
        }
      />
      <StatCard
        label="Unpaid invoices"
        value={unpaidInvoices}
        href="/invoices"
        tone={actionTone(unpaidInvoices)}
        hint={
          unpaidInvoices > 0
            ? "Client invoices waiting for payment"
            : "No unpaid client invoices"
        }
      />
      <StatCard
        label="Possible duplicates"
        value={duplicateGroups}
        href="/products"
        tone={actionTone(duplicateGroups)}
        hint={
          duplicateGroups > 0
            ? "Catalog groups to review"
            : "No duplicate groups flagged"
        }
      />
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
      <EmptyState>No orders yet. Create one from the Orders page.</EmptyState>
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
        description="Open a card to work the queue."
      />

      <Suspense
        fallback={
          <StatGrid>
            <StatCard label="Missing products" value="…" />
            <StatCard label="Missing invoices" value="…" />
            <StatCard label="Unpaid invoices" value="…" />
            <StatCard label="Possible duplicates" value="…" />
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
