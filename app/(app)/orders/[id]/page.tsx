import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { clientById } from "@/lib/clients-store";
import {
  applyDefaultProviders,
  sortProvidersByPrice,
} from "@/lib/order-line-providers";
import { statusFromLines, statusTone } from "@/lib/order-status";
import { getInvoicesForOrder } from "@/lib/order-invoices-store";
import { getOrderById, updateOrder } from "@/lib/orders-store";
import { getProductProviders } from "@/lib/product-providers-store";
import { getProviders } from "@/lib/providers-store";
import type { ProductProvider } from "@/lib/types";
import styles from "../orders.module.css";
import { ClientMessageSection } from "./ClientMessageSection";
import { OrderDetailsSection } from "./OrderDetailsSection";
import { OrderInvoicesSection } from "./OrderInvoicesSection";
import { OrderLinesView } from "./OrderLinesView";

type PageProps = {
  params: Promise<{ id: string }>;
};

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("es-ES", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const [loaded, allProviders, catalogProviders, invoices] = await Promise.all([
    getOrderById(id),
    getProductProviders(),
    getProviders(),
    getInvoicesForOrder(id),
  ]);
  if (!loaded) notFound();

  // Fill missing provider picks with cheapest (or the only) option.
  const normalizedLines = applyDefaultProviders(loaded.lines, allProviders);
  const nextStatus = statusFromLines(normalizedLines);
  const needsPersist =
    nextStatus !== loaded.status ||
    normalizedLines.some((line, index) => {
      const prev = loaded.lines[index]!;
      return (
        line.providerId !== prev.providerId ||
        line.purchasePrice !== prev.purchasePrice
      );
    });
  const order = needsPersist
    ? ((await updateOrder({
        ...loaded,
        lines: normalizedLines,
        status: nextStatus,
      })) ?? {
        ...loaded,
        lines: normalizedLines,
        status: nextStatus,
      })
    : { ...loaded, lines: normalizedLines, status: nextStatus };

  const client = await clientById(order.clientId);
  const providersByProduct = new Map<string, ProductProvider[]>();
  for (const row of allProviders) {
    const list = providersByProduct.get(row.productId) ?? [];
    list.push(row);
    providersByProduct.set(row.productId, list);
  }
  for (const [productId, list] of providersByProduct) {
    providersByProduct.set(productId, sortProvidersByPrice(list));
  }

  const matchedEntries = order.lines
    .map((line, lineIndex) => ({ line, lineIndex }))
    .filter(({ line }) => line.matched);
  const unmatchedEntries = order.lines
    .map((line, lineIndex) => ({ line, lineIndex }))
    .filter(({ line }) => !line.matched);

  const uniqueProviderIds = new Set(
    order.lines
      .map((line) => line.providerId)
      .filter((id): id is string => Boolean(id)),
  );
  const providerInvoiceNeeded = uniqueProviderIds.size;
  const providerInvoiceCount = invoices.filter(
    (invoice) => invoice.kind === "provider",
  ).length;
  const clientInvoices = invoices.filter(
    (invoice) => invoice.kind === "client",
  );
  const clientInvoiceCount = clientInvoices.length;
  const clientInvoiceNeeded = 1;
  const clientInvoicesWaiting = clientInvoices.filter(
    (invoice) => !invoice.paidAt,
  ).length;
  const clientInvoicesPaid = clientInvoices.filter((invoice) =>
    Boolean(invoice.paidAt),
  ).length;
  const pricesNeeded = matchedEntries.filter(
    ({ line }) => !line.purchaseRecordedAt,
  ).length;

  return (
    <>
      <Link href="/orders" className={styles.backLink}>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M15 18l-6-6 6-6" />
        </svg>
        Back to orders
      </Link>

      <PageHeader
        title={`${client?.name ?? "Order"} [${order.id}]`}
        actions={<Badge tone={statusTone(order.status)}>{order.status}</Badge>}
      />

      <dl className={styles.meta}>
        <dt className={styles.metaDt}>Created</dt>
        <dd className={styles.metaDd}>{formatWhen(order.createdAt)}</dd>
        <dt className={styles.metaDt}>Products</dt>
        <dd className={styles.metaDd}>
          <Badge tone={matchedEntries.length > 0 ? "ok" : "neutral"}>
            {matchedEntries.length} matched
          </Badge>{" "}
          <Badge tone={unmatchedEntries.length > 0 ? "warn" : "neutral"}>
            {unmatchedEntries.length} not found
          </Badge>
        </dd>
        <dt className={styles.metaDt}>Product prices</dt>
        <dd className={styles.metaDd}>
          <Badge
            tone={
              matchedEntries.length === 0
                ? "neutral"
                : pricesNeeded > 0
                  ? "warn"
                  : "ok"
            }
          >
            {matchedEntries.length === 0
              ? "No matched products"
              : pricesNeeded > 0
                ? `${pricesNeeded} need record`
                : "All recorded"}
          </Badge>
        </dd>
        <dt className={styles.metaDt}>Invoices</dt>
        <dd className={styles.metaDd}>
          <Badge
            tone={providerInvoiceCount >= providerInvoiceNeeded ? "ok" : "warn"}
          >
            {providerInvoiceCount}/{providerInvoiceNeeded} provider
          </Badge>{" "}
          <Badge
            tone={clientInvoiceCount >= clientInvoiceNeeded ? "ok" : "warn"}
          >
            {clientInvoiceCount}/{clientInvoiceNeeded} client
          </Badge>
        </dd>
        <dt className={styles.metaDt}>Invoice payments</dt>
        <dd className={styles.metaDd}>
          <Badge
            tone={
              clientInvoiceCount === 0
                ? "neutral"
                : clientInvoicesWaiting > 0
                  ? "warn"
                  : "ok"
            }
          >
            {clientInvoiceCount === 0
              ? "No client invoice"
              : `${clientInvoicesWaiting} waiting for payment`}
          </Badge>{" "}
          <Badge tone={clientInvoicesPaid > 0 ? "ok" : "neutral"}>
            {clientInvoicesPaid} paid
          </Badge>
        </dd>
      </dl>

      <OrderDetailsSection
        orderId={order.id}
        clientName={client?.name ?? null}
        att={order.att}
        deliveryLocation={order.deliveryLocation}
        deliveryDueDate={order.deliveryDueDate}
        deliveryDueTime={order.deliveryDueTime}
        department={order.department}
      />

      <ClientMessageSection orderId={order.id} rawMessage={order.rawMessage} />

      <OrderInvoicesSection orderId={order.id} invoices={invoices} />

      <OrderLinesView
        orderId={order.id}
        clientName={client?.name?.trim() || "Unknown client"}
        matchedEntries={matchedEntries.map(({ line, lineIndex }) => ({
          line,
          lineIndex,
          providers: line.productId
            ? (providersByProduct.get(line.productId) ?? [])
            : [],
        }))}
        unmatchedEntries={unmatchedEntries}
        catalogProviders={catalogProviders}
      />
    </>
  );
}

export default function OrderDetailPage({ params }: PageProps) {
  return (
    <Suspense fallback={<EmptyState>Loading order…</EmptyState>}>
      <OrderDetail params={params} />
    </Suspense>
  );
}
