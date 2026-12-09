"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge, EmptyState, Mono } from "@/components/ui";
import {
  groupInvoicesByClient,
  groupInvoicesByMonth,
  type InvoiceGroup,
} from "@/lib/invoice-groups";
import type { OrderInvoiceWithContext } from "@/lib/order-invoices-store";
import type { OrderInvoiceKind } from "@/lib/types";
import styles from "./invoices.module.css";

type ViewMode = "month" | "client";

function kindTone(
  kind: OrderInvoiceKind,
): "ok" | "warn" | "danger" | "neutral" | "accent" {
  if (kind === "provider") return "ok";
  if (kind === "client") return "accent";
  return "neutral";
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("es-ES", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Madrid",
  });
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function FolderIcon() {
  return (
    <svg
      className={styles.folderIcon}
      width="28"
      height="28"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3 7.5A1.5 1.5 0 0 1 4.5 6H9l1.8 1.8H19.5A1.5 1.5 0 0 1 21 9.3v8.2a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-10Z"
        fill="currentColor"
        opacity="0.18"
      />
      <path
        d="M3 7.5A1.5 1.5 0 0 1 4.5 6H9l1.8 1.8H19.5A1.5 1.5 0 0 1 21 9.3v8.2a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-10Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function BackChevron() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M10 3.5 5.5 8 10 12.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function FolderGrid({
  groups,
  onOpen,
}: {
  groups: InvoiceGroup[];
  onOpen: (key: string) => void;
}) {
  return (
    <div className={styles.folderGrid}>
      {groups.map((group) => (
        <button
          key={group.key}
          type="button"
          className={styles.folderCard}
          onClick={() => onOpen(group.key)}
        >
          <FolderIcon />
          <span className={styles.folderName}>{group.label}</span>
          <span className={styles.folderCount}>
            {group.invoices.length === 1
              ? "1 invoice"
              : `${group.invoices.length} invoices`}
          </span>
        </button>
      ))}
    </div>
  );
}

function InvoiceList({ invoices }: { invoices: OrderInvoiceWithContext[] }) {
  return (
    <ul className={styles.invoiceList}>
      {invoices.map((invoice) => (
        <li key={invoice.id} className={styles.invoiceRow}>
          <Badge tone={kindTone(invoice.kind)}>{invoice.kind}</Badge>
          <div className={styles.invoiceBody}>
            <a
              href={`/api/orders/${invoice.orderId}/invoices/${invoice.id}`}
              target="_blank"
              rel="noreferrer"
              className={styles.invoiceName}
            >
              {invoice.originalName}
            </a>
            <div className={styles.invoiceMeta}>
              <Link
                href={`/orders/${invoice.orderId}`}
                className={styles.orderLink}
              >
                <Mono>{invoice.orderId}</Mono>
              </Link>
            </div>
          </div>
          <div className={styles.invoiceSide}>
            {invoice.kind === "client" ? (
              <Badge tone={invoice.paidAt ? "ok" : "warn"}>
                {invoice.paidAt ? "Paid" : "Waiting for payment"}
              </Badge>
            ) : null}
            <span>{formatWhen(invoice.uploadedAt)}</span>
            <span>{formatSize(invoice.sizeBytes)}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function InvoicesView({
  invoices,
}: {
  invoices: OrderInvoiceWithContext[];
}) {
  const [view, setView] = useState<ViewMode>("month");
  const [rootKey, setRootKey] = useState<string | null>(null);
  const [nestedKey, setNestedKey] = useState<string | null>(null);

  const rootGroups = useMemo(
    () =>
      view === "month"
        ? groupInvoicesByMonth(invoices)
        : groupInvoicesByClient(invoices),
    [invoices, view],
  );

  const rootGroup = rootKey
    ? rootGroups.find((group) => group.key === rootKey)
    : undefined;

  const nestedGroups = useMemo(() => {
    if (!rootGroup) return [];
    return view === "month"
      ? groupInvoicesByClient(rootGroup.invoices)
      : groupInvoicesByMonth(rootGroup.invoices);
  }, [rootGroup, view]);

  const nestedGroup = nestedKey
    ? nestedGroups.find((group) => group.key === nestedKey)
    : undefined;

  function setViewMode(next: ViewMode) {
    setView(next);
    setRootKey(null);
    setNestedKey(null);
  }

  function goBack() {
    if (nestedKey) {
      setNestedKey(null);
      return;
    }
    setRootKey(null);
  }

  if (invoices.length === 0) {
    return (
      <EmptyState>
        No invoices yet. Upload PDFs from an order detail page.
      </EmptyState>
    );
  }

  const backLabel = nestedKey
    ? view === "month"
      ? (rootGroup?.label ?? "Month")
      : (rootGroup?.label ?? "Client")
    : view === "month"
      ? "All months"
      : "All clients";

  const headingLabel = nestedGroup?.label ?? rootGroup?.label;
  const headingCount =
    nestedGroup?.invoices.length ?? rootGroup?.invoices.length;

  return (
    <>
      <div className={styles.headerRow}>
        <div
          className={styles.viewToggle}
          role="group"
          aria-label="Invoice grouping"
        >
          <button
            type="button"
            className={`${styles.viewToggleButton}${
              view === "month" ? ` ${styles.viewToggleButtonActive}` : ""
            }`}
            aria-pressed={view === "month"}
            onClick={() => setViewMode("month")}
          >
            By month
          </button>
          <button
            type="button"
            className={`${styles.viewToggleButton}${
              view === "client" ? ` ${styles.viewToggleButtonActive}` : ""
            }`}
            aria-pressed={view === "client"}
            onClick={() => setViewMode("client")}
          >
            By client
          </button>
        </div>
      </div>

      {rootGroup ? (
        <div className={styles.folderOpen}>
          <button type="button" className={styles.backLink} onClick={goBack}>
            <BackChevron />
            {backLabel}
          </button>
          <h2 className={styles.folderHeading}>
            <FolderIcon />
            <span className={styles.folderHeadingLabel}>{headingLabel}</span>
            {headingCount != null ? (
              <Badge tone="neutral">{headingCount}</Badge>
            ) : null}
          </h2>

          {nestedGroup ? (
            <InvoiceList invoices={nestedGroup.invoices} />
          ) : (
            <FolderGrid
              groups={nestedGroups}
              onOpen={(key) => setNestedKey(key)}
            />
          )}
        </div>
      ) : (
        <FolderGrid groups={rootGroups} onOpen={(key) => setRootKey(key)} />
      )}
    </>
  );
}
