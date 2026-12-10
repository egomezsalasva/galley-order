import Link from "next/link";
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
import { orderInvoiceProgress } from "@/lib/order-invoice-progress";
import { getInvoiceKindCountsByOrderId } from "@/lib/order-invoices-store";
import { statusTone } from "@/lib/order-status";
import { getDeliveryLocationSuggestions, getOrders } from "@/lib/orders-store";
import { NewOrderModal } from "./NewOrderModal";
import styles from "./orders.module.css";

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("es-ES", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

async function OrdersContent() {
  await connection();
  const [orders, clients, invoiceCounts, deliveryLocations] = await Promise.all(
    [
      getOrders(),
      getClients(),
      getInvoiceKindCountsByOrderId(),
      getDeliveryLocationSuggestions(),
    ],
  );
  const byId = new Map(clients.map((c) => [c.id, c]));
  const sortedClients = [...clients].sort((a, b) =>
    a.name.localeCompare(b.name, "es"),
  );

  const countLabel =
    orders.length === 1 ? "1 order" : `${orders.length} orders`;

  return (
    <>
      <PageHeader
        title="Orders"
        actions={
          <>
            <Badge tone="neutral">{countLabel}</Badge>
            <NewOrderModal
              clients={sortedClients}
              deliveryLocations={deliveryLocations}
            />
          </>
        }
      />

      {orders.length === 0 ? (
        <EmptyState>
          No orders yet. Click “New order”, pick a client, and paste their
          message.
        </EmptyState>
      ) : (
        <DataTable>
          <thead>
            <tr>
              <th>Order</th>
              <th>Client</th>
              <th>Created</th>
              <th>Matched</th>
              <th>Invoices</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => {
              const client = byId.get(order.clientId);
              const matched = order.lines.filter((l) => l.matched).length;
              const total = order.lines.length;
              const counts = invoiceCounts.get(order.id);
              const progress = orderInvoiceProgress(order.lines, {
                supplier: counts?.supplier ?? 0,
                client: counts?.client ?? 0,
              });
              return (
                <tr key={order.id}>
                  <td>
                    <Link
                      href={`/orders/${order.id}`}
                      className={styles.orderLink}
                    >
                      <Mono>{order.id}</Mono>
                    </Link>
                  </td>
                  <td>{client?.name ?? "—"}</td>
                  <td>{formatWhen(order.createdAt)}</td>
                  <td>
                    <Badge
                      tone={
                        total > 0 && matched >= total
                          ? "ok"
                          : matched > 0
                            ? "warn"
                            : "neutral"
                      }
                    >
                      {matched}/{total}
                    </Badge>
                  </td>
                  <td>
                    <Badge tone={progress.complete ? "ok" : "warn"}>
                      {progress.have}/{progress.needed}
                    </Badge>
                  </td>
                  <td>
                    <Badge tone={statusTone(order.status)}>
                      {order.status}
                    </Badge>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </DataTable>
      )}
    </>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<EmptyState>Loading orders…</EmptyState>}>
      <OrdersContent />
    </Suspense>
  );
}
