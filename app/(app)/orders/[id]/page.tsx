import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { BackLink } from "@/components/BackLink";
import { BreadcrumbLeaf } from "@/components/breadcrumb-context";
import { Badge, EmptyState, SectionTitle } from "@/components/ui";
import { clientById } from "@/lib/clients-store";
import { getCategories } from "@/lib/categories-store";
import { resolveOrderLineDefaults } from "@/lib/order-line-defaults";
import { sortSuppliersByPrice } from "@/lib/order-line-suppliers";
import { statusFromLines, statusTone } from "@/lib/order-status";
import { getInvoicesForOrder } from "@/lib/order-invoices-store";
import { buildClarifyHints } from "@/lib/order-clarify-hints";
import {
  getDeliveryLocationSuggestions,
  getOrderById,
  updateOrder,
} from "@/lib/orders-store";
import { getProductSuppliers } from "@/lib/product-suppliers-store";
import { getProducts } from "@/lib/products-store";
import { getSuppliers } from "@/lib/suppliers-store";
import type { ProductSupplier } from "@/lib/types";
import styles from "../orders.module.css";
import { ClarificationSection } from "./ClarificationSection";
import { ClientMessageSection } from "./ClientMessageSection";
import { OrderDetailsSection } from "./OrderDetailsSection";
import { OrderInvoicesSection } from "./OrderInvoicesSection";
import { OrderLinesView } from "./OrderLinesView";
import { OrderPhaseTabs } from "./OrderPhaseTabs";

type PageProps = {
  params: Promise<{ id: string }>;
};

/**
 * App shell wraps pages in Client Components (AppShell / ShellWorkspace), so
 * Next can't reach this segment during instant-navigation validation.
 * Request-time work still streams via Suspense + connection().
 */
export const instant = false;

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
  const [
    loaded,
    allSuppliers,
    catalogSuppliers,
    invoices,
    deliveryLocations,
    products,
    categories,
  ] = await Promise.all([
    getOrderById(id),
    getProductSuppliers(),
    getSuppliers(),
    getInvoicesForOrder(id),
    getDeliveryLocationSuggestions(),
    getProducts(),
    getCategories(),
  ]);
  if (!loaded) notFound();

  // Fill missing category + supplier picks (LLM for uncategorized lines).
  const normalizedLines = await resolveOrderLineDefaults(
    loaded.lines,
    allSuppliers,
  );
  const nextStatus = statusFromLines(normalizedLines);
  const needsPersist =
    nextStatus !== loaded.status ||
    normalizedLines.some((line, index) => {
      const prev = loaded.lines[index]!;
      return (
        line.supplierId !== prev.supplierId ||
        line.purchasePrice !== prev.purchasePrice ||
        line.categoryId !== (prev.categoryId ?? null) ||
        line.categoryName !== (prev.categoryName ?? null)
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
  const suppliersByProduct = new Map<string, ProductSupplier[]>();
  for (const row of allSuppliers) {
    const list = suppliersByProduct.get(row.productId) ?? [];
    list.push(row);
    suppliersByProduct.set(row.productId, list);
  }
  for (const [productId, list] of suppliersByProduct) {
    suppliersByProduct.set(productId, sortSuppliersByPrice(list));
  }

  const matchedEntries = order.lines
    .map((line, lineIndex) => ({ line, lineIndex }))
    .filter(({ line }) => line.matched);
  const unmatchedEntries = order.lines
    .map((line, lineIndex) => ({ line, lineIndex }))
    .filter(({ line }) => !line.matched);

  const uniqueSupplierIds = new Set(
    order.lines
      .map((line) => line.supplierId)
      .filter((id): id is string => Boolean(id)),
  );
  const supplierInvoiceNeeded = uniqueSupplierIds.size;
  const supplierInvoiceCount = invoices.filter(
    (invoice) => invoice.kind === "supplier",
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
  // Sourcing shopping list: any line without a provider, matched or not.
  const providersNeeded = order.lines.filter((line) => !line.supplierId).length;
  // Sent provider emails with no reply tracked yet.
  const awaitingReply = Object.values(order.providerSends ?? {}).filter(
    (row) => row.status === "sent",
  ).length;
  const clarifyHints = buildClarifyHints(order.lines, products);
  const lineEntries = matchedEntries.map(({ line, lineIndex }) => ({
    line,
    lineIndex,
    suppliers: line.productId
      ? (suppliersByProduct.get(line.productId) ?? [])
      : [],
  }));
  const clientLabel = client?.name?.trim() || "Unknown client";

  return (
    <div className={styles.detailPage}>
      <BreadcrumbLeaf label={order.id} />
      <div className={styles.detailBack}>
        <BackLink href="/orders" label="Back to orders" />
      </div>
      <OrderPhaseTabs
        title={`${client?.name ?? "Order"} [${order.id}]`}
        status={<Badge tone={statusTone(order.status)}>{order.status}</Badge>}
        sourcing={
          <>
            <div className={styles.detailMetaGrid}>
              <section className={styles.panel}>
                <div className={styles.panelTitle}>
                  <SectionTitle>Overview</SectionTitle>
                </div>
                <dl className={styles.meta}>
                  <dt className={styles.metaDt}>Created</dt>
                  <dd className={styles.metaDd}>
                    {formatWhen(order.createdAt)}
                  </dd>
                  <dt className={styles.metaDt}>Shopping list</dt>
                  <dd className={styles.metaDd}>
                    <Badge
                      tone={
                        order.lines.length === 0
                          ? "neutral"
                          : providersNeeded > 0
                            ? "warn"
                            : "ok"
                      }
                    >
                      {order.lines.length === 0
                        ? "No lines"
                        : providersNeeded > 0
                          ? `${providersNeeded} need provider`
                          : "Providers set"}
                    </Badge>
                  </dd>
                  <dt className={styles.metaDt}>Provider emails</dt>
                  <dd className={styles.metaDd}>
                    <Badge tone={awaitingReply > 0 ? "warn" : "neutral"}>
                      {awaitingReply > 0
                        ? `${awaitingReply} awaiting reply`
                        : "No emails sent"}
                    </Badge>
                  </dd>
                </dl>
              </section>

              <OrderDetailsSection
                orderId={order.id}
                clientId={order.clientId}
                clientName={client?.name ?? null}
                att={order.att}
                deliveryLocation={order.deliveryLocation}
                deliveryDueDate={order.deliveryDueDate}
                deliveryDueTime={order.deliveryDueTime}
                department={order.department}
                crewOrGuests={order.crewOrGuests}
                reference={order.reference}
                deliveryLocations={deliveryLocations}
              />
            </div>

            <div className={styles.detailClarifyGrid}>
              <div className={styles.detailClarifyMessage}>
                <ClientMessageSection
                  orderId={order.id}
                  rawMessage={order.rawMessage}
                  clientName={client?.name ?? null}
                />
              </div>
              <div className={styles.detailClarifyAsk}>
                <ClarificationSection
                  orderId={order.id}
                  rawMessage={order.rawMessage}
                  clientName={client?.name ?? null}
                  hints={clarifyHints}
                />
              </div>
            </div>

            <OrderLinesView
              orderId={order.id}
              clientName={clientLabel}
              matchedEntries={lineEntries}
              unmatchedEntries={unmatchedEntries}
              catalogSuppliers={catalogSuppliers}
              products={products}
              categories={categories}
              mode="sourcing"
              deliveryDueDate={order.deliveryDueDate}
              deliveryDueTime={order.deliveryDueTime}
              providerSends={order.providerSends ?? {}}
            />
          </>
        }
        billing={
          <>
            <div className={styles.detailMetaGrid}>
              <section className={styles.panel}>
                <div className={styles.panelTitle}>
                  <SectionTitle>Overview</SectionTitle>
                </div>
                <dl className={styles.meta}>
                  <dt className={styles.metaDt}>Created</dt>
                  <dd className={styles.metaDd}>
                    {formatWhen(order.createdAt)}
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
                      tone={
                        supplierInvoiceCount >= supplierInvoiceNeeded
                          ? "ok"
                          : "warn"
                      }
                    >
                      {supplierInvoiceCount}/{supplierInvoiceNeeded} supplier
                    </Badge>{" "}
                    <Badge
                      tone={
                        clientInvoiceCount >= clientInvoiceNeeded
                          ? "ok"
                          : "warn"
                      }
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
              </section>

              <OrderDetailsSection
                orderId={order.id}
                clientId={order.clientId}
                clientName={client?.name ?? null}
                att={order.att}
                deliveryLocation={order.deliveryLocation}
                deliveryDueDate={order.deliveryDueDate}
                deliveryDueTime={order.deliveryDueTime}
                department={order.department}
                crewOrGuests={order.crewOrGuests}
                reference={order.reference}
                deliveryLocations={deliveryLocations}
              />
            </div>

            <OrderInvoicesSection orderId={order.id} invoices={invoices} />

            <OrderLinesView
              orderId={order.id}
              clientName={clientLabel}
              matchedEntries={lineEntries}
              unmatchedEntries={unmatchedEntries}
              catalogSuppliers={catalogSuppliers}
              products={products}
              categories={categories}
              mode="billing"
            />
          </>
        }
      />
    </div>
  );
}

export default function OrderDetailPage({ params }: PageProps) {
  return (
    <Suspense fallback={<EmptyState>Loading order…</EmptyState>}>
      <OrderDetail params={params} />
    </Suspense>
  );
}
