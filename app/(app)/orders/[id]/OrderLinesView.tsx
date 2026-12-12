"use client";

import { useMemo, useState, useTransition } from "react";
import { Badge, EmptyState, SectionTitle } from "@/components/ui";
import type {
  IncomingOrderLine,
  Product,
  ProductSupplier,
  Supplier,
} from "@/lib/types";
import styles from "../orders.module.css";
import { MatchedLineRow } from "./MatchedLineRow";
import { SourcingLineRow } from "./SourcingLineRow";
import { UnmatchedLineRow } from "./UnmatchedLineRow";

type LineEntry = {
  line: IncomingOrderLine;
  lineIndex: number;
};

type MatchedEntry = LineEntry & {
  suppliers: ProductSupplier[];
};

type ViewMode = "list" | "supplier";

const NO_PROVIDER_KEY = "__none__";

function groupBySupplier(entries: LineEntry[]) {
  const groups = new Map<
    string,
    { key: string; label: string; entries: LineEntry[] }
  >();

  for (const entry of entries) {
    const key = entry.line.supplierId ?? NO_PROVIDER_KEY;
    const label =
      key === NO_PROVIDER_KEY
        ? "No supplier selected"
        : entry.line.supplierName?.trim() || entry.line.supplierId || key;
    const existing = groups.get(key);
    if (existing) {
      existing.entries.push(entry);
    } else {
      groups.set(key, { key, label, entries: [entry] });
    }
  }

  return [...groups.values()].sort((a, b) => {
    if (a.key === NO_PROVIDER_KEY) return 1;
    if (b.key === NO_PROVIDER_KEY) return -1;
    return a.label.localeCompare(b.label, "es");
  });
}

function groupMatchedBySupplier(entries: MatchedEntry[]) {
  const groups = new Map<
    string,
    { key: string; label: string; entries: MatchedEntry[] }
  >();

  for (const entry of entries) {
    const key = entry.line.supplierId ?? NO_PROVIDER_KEY;
    const label =
      key === NO_PROVIDER_KEY
        ? "No supplier selected"
        : entry.line.supplierName?.trim() || entry.line.supplierId || key;
    const existing = groups.get(key);
    if (existing) {
      existing.entries.push(entry);
    } else {
      groups.set(key, { key, label, entries: [entry] });
    }
  }

  return [...groups.values()].sort((a, b) => {
    if (a.key === NO_PROVIDER_KEY) return 1;
    if (b.key === NO_PROVIDER_KEY) return -1;
    return a.label.localeCompare(b.label, "es");
  });
}

function shoppingListSlug(clientName: string, orderId: string): string {
  return `${clientName}-${orderId}`
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function OrderLinesView({
  orderId,
  clientName,
  matchedEntries,
  unmatchedEntries,
  catalogSuppliers,
  products,
  mode = "sourcing",
}: {
  orderId: string;
  clientName: string;
  matchedEntries: MatchedEntry[];
  unmatchedEntries: LineEntry[];
  catalogSuppliers: Supplier[];
  products: Product[];
  mode?: "sourcing" | "billing";
}) {
  const [view, setView] = useState<ViewMode>("list");
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const allEntries = useMemo(() => {
    return [...matchedEntries, ...unmatchedEntries].sort(
      (a, b) => a.lineIndex - b.lineIndex,
    );
  }, [matchedEntries, unmatchedEntries]);

  const sourcingSupplierGroups = useMemo(
    () => groupBySupplier(allEntries),
    [allEntries],
  );
  const billingSupplierGroups = useMemo(
    () => groupMatchedBySupplier(matchedEntries),
    [matchedEntries],
  );
  const pdfName = `${shoppingListSlug(clientName, orderId)}.pdf`;

  function downloadShoppingList() {
    setDownloadError(null);
    startTransition(async () => {
      try {
        const res = await fetch(`/api/orders/${orderId}/shopping-list`);
        if (!res.ok) {
          let message = `Download failed (${res.status})`;
          try {
            const body = (await res.json()) as { error?: string };
            if (body.error) message = body.error;
          } catch {
            /* ignore */
          }
          setDownloadError(message);
          return;
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = pdfName;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
      } catch (error) {
        setDownloadError(
          error instanceof Error ? error.message : "Download failed",
        );
      }
    });
  }

  if (mode === "sourcing") {
    return (
      <section className={styles.section}>
        <div className={styles.linesHeader}>
          <SectionTitle>Shopping list</SectionTitle>
          <div className={styles.linesHeaderActions}>
            <button
              type="button"
              className={styles.shoppingListLink}
              disabled={pending}
              onClick={downloadShoppingList}
            >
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
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              {pending ? "Preparing…" : "Download PDF"}
            </button>
            {downloadError ? (
              <span className={styles.shoppingListError} role="alert">
                {downloadError}
              </span>
            ) : null}
            <div
              className={styles.viewToggle}
              role="group"
              aria-label="Line grouping"
            >
              <button
                type="button"
                className={`${styles.viewToggleButton}${
                  view === "list" ? ` ${styles.viewToggleButtonActive}` : ""
                }`}
                aria-pressed={view === "list"}
                onClick={() => setView("list")}
              >
                By line
              </button>
              <button
                type="button"
                className={`${styles.viewToggleButton}${
                  view === "supplier" ? ` ${styles.viewToggleButtonActive}` : ""
                }`}
                aria-pressed={view === "supplier"}
                onClick={() => setView("supplier")}
              >
                By supplier
              </button>
            </div>
          </div>
        </div>

        {allEntries.length === 0 ? (
          <EmptyState>No lines in this order message.</EmptyState>
        ) : view === "list" ? (
          <ul className={styles.lineList}>
            {allEntries.map(({ line, lineIndex }) => (
              <SourcingLineRow
                key={`${line.raw}-${lineIndex}`}
                orderId={orderId}
                lineIndex={lineIndex}
                line={line}
                catalogSuppliers={catalogSuppliers}
              />
            ))}
          </ul>
        ) : (
          sourcingSupplierGroups.map((group) => (
            <div key={group.key} className={styles.groupBlock}>
              <h3 className={styles.groupTitle}>
                {group.label}{" "}
                <Badge tone="neutral">{group.entries.length}</Badge>
              </h3>
              <ul className={styles.lineList}>
                {group.entries.map(({ line, lineIndex }) => (
                  <SourcingLineRow
                    key={`${line.raw}-${lineIndex}`}
                    orderId={orderId}
                    lineIndex={lineIndex}
                    line={line}
                    catalogSuppliers={catalogSuppliers}
                  />
                ))}
              </ul>
            </div>
          ))
        )}
      </section>
    );
  }

  return (
    <section className={styles.section}>
      <div className={styles.linesHeader}>
        <SectionTitle>Products</SectionTitle>
        <div className={styles.linesHeaderActions}>
          <div
            className={styles.viewToggle}
            role="group"
            aria-label="Line grouping"
          >
            <button
              type="button"
              className={`${styles.viewToggleButton}${
                view === "list" ? ` ${styles.viewToggleButtonActive}` : ""
              }`}
              aria-pressed={view === "list"}
              onClick={() => setView("list")}
            >
              By match
            </button>
            <button
              type="button"
              className={`${styles.viewToggleButton}${
                view === "supplier" ? ` ${styles.viewToggleButtonActive}` : ""
              }`}
              aria-pressed={view === "supplier"}
              onClick={() => setView("supplier")}
            >
              By supplier
            </button>
          </div>
        </div>
      </div>

      {view === "list" ? (
        <>
          <div className={styles.groupBlock}>
            <h3 className={styles.groupTitle}>
              Matched{" "}
              <Badge tone={matchedEntries.length > 0 ? "ok" : "neutral"}>
                {matchedEntries.length}
              </Badge>
            </h3>
            {matchedEntries.length === 0 ? (
              <EmptyState>No lines matched the catalog.</EmptyState>
            ) : (
              <ul className={styles.lineList}>
                {matchedEntries.map(({ line, lineIndex, suppliers }) => (
                  <MatchedLineRow
                    key={`${line.raw}-${lineIndex}`}
                    orderId={orderId}
                    lineIndex={lineIndex}
                    line={line}
                    suppliers={suppliers}
                    catalogSuppliers={catalogSuppliers}
                    mode="billing"
                  />
                ))}
              </ul>
            )}
          </div>

          <div className={styles.groupBlock}>
            <h3 className={styles.groupTitle}>
              Not found{" "}
              <Badge tone={unmatchedEntries.length > 0 ? "warn" : "neutral"}>
                {unmatchedEntries.length}
              </Badge>
            </h3>
            {unmatchedEntries.length === 0 ? (
              <EmptyState>Every line matched a product.</EmptyState>
            ) : (
              <ul className={styles.lineList}>
                {unmatchedEntries.map(({ line, lineIndex }) => (
                  <UnmatchedLineRow
                    key={`${line.raw}-${lineIndex}`}
                    orderId={orderId}
                    lineIndex={lineIndex}
                    line={line}
                    catalogSuppliers={catalogSuppliers}
                    products={products}
                  />
                ))}
              </ul>
            )}
          </div>
        </>
      ) : (
        <>
          {matchedEntries.length === 0 ? (
            <EmptyState>No matched lines to group by supplier.</EmptyState>
          ) : (
            billingSupplierGroups.map((group) => (
              <div key={group.key} className={styles.groupBlock}>
                <h3 className={styles.groupTitle}>
                  {group.label}{" "}
                  <Badge tone="neutral">{group.entries.length}</Badge>
                </h3>
                <ul className={styles.lineList}>
                  {group.entries.map(({ line, lineIndex, suppliers }) => (
                    <MatchedLineRow
                      key={`${line.raw}-${lineIndex}`}
                      orderId={orderId}
                      lineIndex={lineIndex}
                      line={line}
                      suppliers={suppliers}
                      catalogSuppliers={catalogSuppliers}
                      mode="billing"
                    />
                  ))}
                </ul>
              </div>
            ))
          )}
        </>
      )}
    </section>
  );
}
