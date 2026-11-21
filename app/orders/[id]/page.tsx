import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import {
  Badge,
  EmptyState,
  PageHeader,
  SectionTitle,
} from "@/components/ui";
import { clientById } from "@/lib/clients-store";
import { applyDefaultProviders, sortProvidersByPrice } from "@/lib/order-line-providers";
import { statusFromLines, statusTone } from "@/lib/order-status";
import { getOrderById, updateOrder } from "@/lib/orders-store";
import { getProductProviders } from "@/lib/product-providers-store";
import type { ProductProvider } from "@/lib/types";
import styles from "../orders.module.css";
import { MatchedLineRow } from "./MatchedLineRow";
import { UnmatchedLineRow } from "./UnmatchedLineRow";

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

async function OrderDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  const [loaded, allProviders] = await Promise.all([
    getOrderById(id),
    getProductProviders(),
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

  return (
    <>
      <Link href="/orders" className={styles.backLink}>
        ← Back to orders
      </Link>

      <PageHeader
        title={client?.name ?? "Order"}
        description={`Incoming order · ${order.id}`}
        actions={
          <Badge tone={statusTone(order.status)}>{order.status}</Badge>
        }
      />

      <dl className={styles.meta}>
        <dt className={styles.metaDt}>Client</dt>
        <dd className={styles.metaDd}>{client?.name ?? "—"}</dd>
        <dt className={styles.metaDt}>Created</dt>
        <dd className={styles.metaDd}>{formatWhen(order.createdAt)}</dd>
        <dt className={styles.metaDt}>Lines</dt>
        <dd className={styles.metaDd}>
          <Badge tone={matchedEntries.length > 0 ? "ok" : "neutral"}>
            {matchedEntries.length} matched
          </Badge>{" "}
          <Badge tone={unmatchedEntries.length > 0 ? "warn" : "neutral"}>
            {unmatchedEntries.length} not found
          </Badge>
        </dd>
      </dl>

      <section className={styles.section}>
        <SectionTitle>Original message</SectionTitle>
        <pre className={styles.rawMessage}>{order.rawMessage}</pre>
      </section>

      <section className={styles.section}>
        <SectionTitle>Matched</SectionTitle>
        {matchedEntries.length === 0 ? (
          <EmptyState>No lines matched the catalog.</EmptyState>
        ) : (
          <ul className={styles.lineList}>
            {matchedEntries.map(({ line, lineIndex }) => (
              <MatchedLineRow
                key={`${line.raw}-${lineIndex}`}
                orderId={order.id}
                lineIndex={lineIndex}
                line={line}
                providers={
                  line.productId
                    ? (providersByProduct.get(line.productId) ?? [])
                    : []
                }
              />
            ))}
          </ul>
        )}
      </section>

      <section className={styles.section}>
        <SectionTitle>Not found</SectionTitle>
        {unmatchedEntries.length === 0 ? (
          <EmptyState>Every line matched a product.</EmptyState>
        ) : (
          <ul className={styles.lineList}>
            {unmatchedEntries.map(({ line, lineIndex }) => (
              <UnmatchedLineRow
                key={`${line.raw}-${lineIndex}`}
                orderId={order.id}
                lineIndex={lineIndex}
                line={line}
              />
            ))}
          </ul>
        )}
      </section>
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
