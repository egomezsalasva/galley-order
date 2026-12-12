"use client";

import { useMemo, useState, useTransition } from "react";
import { useOptionalAiChatFocus } from "@/components/ai-chat-focus-context";
import { AssistantIcon } from "@/components/AiChatPanel";
import { Badge, EmptyState, SectionTitle } from "@/components/ui";
import { categoryPathLabel, resolveRootCategory } from "@/lib/category-match";
import type { ShoppingListAiContext } from "@/lib/shopping-list-ai";
import { groupAssignedProviderLines } from "@/lib/shopping-list-groups";
import type {
  IncomingOrderLine,
  Product,
  ProductCategory,
  ProductSupplier,
  ProviderSendRecord,
  Supplier,
} from "@/lib/types";
import styles from "../orders.module.css";
import { MatchedLineRow } from "./MatchedLineRow";
import { ProviderSendIcon, ProviderSendModal } from "./ProviderSendModal";
import { SourcingLineRow } from "./SourcingLineRow";
import { UnmatchedLineRow } from "./UnmatchedLineRow";

type LineEntry = {
  line: IncomingOrderLine;
  lineIndex: number;
};

type MatchedEntry = LineEntry & {
  suppliers: ProductSupplier[];
};

type SourcingViewMode = "category" | "supplier";
type BillingViewMode = "list" | "supplier";

const NO_PROVIDER_KEY = "__none__";
const NO_CATEGORY_KEY = "__none__";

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

function groupByRootCategory(
  entries: LineEntry[],
  categories: ProductCategory[],
) {
  const groups = new Map<
    string,
    { key: string; label: string; entries: LineEntry[] }
  >();

  for (const entry of entries) {
    const categoryId = entry.line.categoryId;
    const root =
      categoryId != null ? resolveRootCategory(categoryId, categories) : null;
    const key = root?.id ?? NO_CATEGORY_KEY;
    const label = root?.name ?? "Uncategorized";
    const existing = groups.get(key);
    if (existing) {
      existing.entries.push(entry);
    } else {
      groups.set(key, { key, label, entries: [entry] });
    }
  }

  return [...groups.values()].sort((a, b) => {
    if (a.key === NO_CATEGORY_KEY) return 1;
    if (b.key === NO_CATEGORY_KEY) return -1;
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
  categories = [],
  mode = "sourcing",
  deliveryDueDate = null,
  deliveryDueTime = null,
  providerSends = {},
}: {
  orderId: string;
  clientName: string;
  matchedEntries: MatchedEntry[];
  unmatchedEntries: LineEntry[];
  catalogSuppliers: Supplier[];
  products: Product[];
  categories?: ProductCategory[];
  mode?: "sourcing" | "billing";
  deliveryDueDate?: string | null;
  deliveryDueTime?: string | null;
  providerSends?: Record<string, ProviderSendRecord>;
}) {
  const [sourcingView, setSourcingView] =
    useState<SourcingViewMode>("category");
  const [billingView, setBillingView] = useState<BillingViewMode>("list");
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [sendOpen, setSendOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const aiChatFocus = useOptionalAiChatFocus();

  const allEntries = useMemo(() => {
    return [...matchedEntries, ...unmatchedEntries].sort(
      (a, b) => a.lineIndex - b.lineIndex,
    );
  }, [matchedEntries, unmatchedEntries]);

  const categoryPathById = useMemo(() => {
    const map = new Map<string, string>();
    for (const category of categories) {
      const path = categoryPathLabel(category.id, categories);
      if (path) map.set(category.id, path);
    }
    return map;
  }, [categories]);

  const shoppingListAiContext = useMemo((): ShoppingListAiContext => {
    return {
      orderId,
      clientName,
      lines: allEntries.map(({ line, lineIndex }) => ({
        lineIndex,
        raw: line.raw,
        query: line.query,
        categoryId: line.categoryId,
        categoryName: line.categoryName,
        supplierId: line.supplierId,
        supplierName: line.supplierName,
      })),
      categories: categories.map((row) => ({
        id: row.id,
        name: row.name,
        path: categoryPathLabel(row.id, categories) ?? row.name,
      })),
      suppliers: catalogSuppliers.map((row) => ({
        id: row.id,
        name: row.name,
      })),
    };
  }, [allEntries, catalogSuppliers, categories, clientName, orderId]);

  const sourcingCategoryGroups = useMemo(
    () => groupByRootCategory(allEntries, categories),
    [allEntries, categories],
  );
  const sourcingSupplierGroups = useMemo(
    () => groupBySupplier(allEntries),
    [allEntries],
  );
  const billingSupplierGroups = useMemo(
    () => groupMatchedBySupplier(matchedEntries),
    [matchedEntries],
  );
  const pdfName = `${shoppingListSlug(clientName, orderId)}.pdf`;

  const providerSendSteps = useMemo(() => {
    return groupAssignedProviderLines(allEntries.map((entry) => entry.line));
  }, [allEntries]);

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
          <div className={styles.linesHeaderTitle}>
            <SectionTitle>Shopping list</SectionTitle>
            {aiChatFocus ? (
              <button
                type="button"
                className={styles.shoppingListBoss}
                aria-label="Ask Hello Boss about this shopping list"
                title="Ask Hello Boss"
                onClick={() =>
                  aiChatFocus.openShoppingListBoss(shoppingListAiContext)
                }
              >
                <AssistantIcon />
              </button>
            ) : null}
          </div>
          <div className={styles.linesHeaderActions}>
            <button
              type="button"
              className={styles.shoppingListLink}
              disabled={pending}
              onClick={() => setSendOpen(true)}
            >
              <ProviderSendIcon
                className={styles.shoppingListSendIcon}
                size={14}
              />
              Send
            </button>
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
                  sourcingView === "category"
                    ? ` ${styles.viewToggleButtonActive}`
                    : ""
                }`}
                aria-pressed={sourcingView === "category"}
                onClick={() => setSourcingView("category")}
              >
                By category
              </button>
              <button
                type="button"
                className={`${styles.viewToggleButton}${
                  sourcingView === "supplier"
                    ? ` ${styles.viewToggleButtonActive}`
                    : ""
                }`}
                aria-pressed={sourcingView === "supplier"}
                onClick={() => setSourcingView("supplier")}
              >
                By supplier
              </button>
            </div>
          </div>
        </div>

        <ProviderSendModal
          open={sendOpen}
          onClose={() => setSendOpen(false)}
          orderId={orderId}
          deliveryDueDate={deliveryDueDate}
          deliveryDueTime={deliveryDueTime}
          steps={providerSendSteps}
          initialProviderSends={providerSends}
        />

        {allEntries.length === 0 ? (
          <EmptyState>No lines in this order message.</EmptyState>
        ) : sourcingView === "category" ? (
          sourcingCategoryGroups.map((group) => (
            <div key={group.key} className={styles.groupBlock}>
              <h3 className={styles.groupTitle}>{group.label}</h3>
              <ul className={styles.lineList}>
                {group.entries.map(({ line, lineIndex }) => (
                  <SourcingLineRow
                    key={`${line.raw}-${lineIndex}`}
                    orderId={orderId}
                    lineIndex={lineIndex}
                    line={line}
                    catalogSuppliers={catalogSuppliers}
                    categoryPath={
                      line.categoryId
                        ? (categoryPathById.get(line.categoryId) ??
                          line.categoryName)
                        : null
                    }
                  />
                ))}
              </ul>
            </div>
          ))
        ) : (
          sourcingSupplierGroups.map((group) => {
            const sendStatus = providerSends[group.key]?.status;
            return (
              <div key={group.key} className={styles.groupBlock}>
                <h3 className={styles.groupTitle}>
                  <span>{group.label}</span>
                  {sendStatus === "sent" ? (
                    <Badge tone="warn">
                      <span className={styles.providerSentBadge}>
                        <ProviderSendIcon
                          className={styles.providerSentBadgeIcon}
                          size={11}
                        />
                        Sent: awaiting reply
                      </span>
                    </Badge>
                  ) : null}
                </h3>
                <ul className={styles.lineList}>
                  {group.entries.map(({ line, lineIndex }) => (
                    <SourcingLineRow
                      key={`${line.raw}-${lineIndex}`}
                      orderId={orderId}
                      lineIndex={lineIndex}
                      line={line}
                      catalogSuppliers={catalogSuppliers}
                      categoryPath={
                        line.categoryId
                          ? (categoryPathById.get(line.categoryId) ??
                            line.categoryName)
                          : null
                      }
                    />
                  ))}
                </ul>
              </div>
            );
          })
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
                billingView === "list"
                  ? ` ${styles.viewToggleButtonActive}`
                  : ""
              }`}
              aria-pressed={billingView === "list"}
              onClick={() => setBillingView("list")}
            >
              By match
            </button>
            <button
              type="button"
              className={`${styles.viewToggleButton}${
                billingView === "supplier"
                  ? ` ${styles.viewToggleButtonActive}`
                  : ""
              }`}
              aria-pressed={billingView === "supplier"}
              onClick={() => setBillingView("supplier")}
            >
              By supplier
            </button>
          </div>
        </div>
      </div>

      {billingView === "list" ? (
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
