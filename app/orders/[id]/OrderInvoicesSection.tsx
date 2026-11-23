"use client";

import { useRef, useState, useTransition } from "react";
import { Button, SectionTitle } from "@/components/ui";
import type { OrderInvoice, OrderInvoiceKind } from "@/lib/types";
import {
  deleteOrderInvoice,
  markOrderInvoicePaid,
  uploadOrderInvoice,
} from "../invoice-actions";
import styles from "../orders.module.css";

const KINDS: {
  kind: OrderInvoiceKind;
  title: string;
  compact?: boolean;
}[] = [
  { kind: "provider", title: "Provider invoices" },
  { kind: "client", title: "Client invoices" },
  { kind: "other", title: "Other invoices", compact: true },
];

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function InvoiceDropzone({
  orderId,
  kind,
  title,
  compact,
  invoices,
}: {
  orderId: string;
  kind: OrderInvoiceKind;
  title: string;
  compact?: boolean;
  invoices: OrderInvoice[];
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function uploadFile(file: File | null | undefined) {
    if (!file) return;
    setError(null);
    const formData = new FormData();
    formData.set("orderId", orderId);
    formData.set("kind", kind);
    formData.set("file", file);
    startTransition(async () => {
      const result = await uploadOrderInvoice(formData);
      if (!result.ok) setError(result.error);
    });
  }

  function onDelete(invoiceId: string) {
    setError(null);
    const formData = new FormData();
    formData.set("orderId", orderId);
    formData.set("invoiceId", invoiceId);
    startTransition(async () => {
      const result = await deleteOrderInvoice(formData);
      if (!result.ok) setError(result.error);
    });
  }

  function onTogglePaid(invoice: OrderInvoice) {
    setError(null);
    const formData = new FormData();
    formData.set("orderId", orderId);
    formData.set("invoiceId", invoice.id);
    formData.set("paid", invoice.paidAt ? "0" : "1");
    startTransition(async () => {
      const result = await markOrderInvoicePaid(formData);
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <div
      className={`${styles.invoiceCard}${compact ? ` ${styles.invoiceCardCompact}` : ""}`}
    >
      <div className={styles.invoiceCardHeader}>
        <h3 className={styles.invoiceCardTitle}>{title}</h3>
        <span className={styles.invoiceCount}>
          {invoices.length === 1 ? "1 file" : `${invoices.length} files`}
        </span>
      </div>

      <div
        className={`${styles.invoiceDropzone}${
          dragOver ? ` ${styles.invoiceDropzoneActive}` : ""
        }${pending ? ` ${styles.invoiceDropzonePending}` : ""}`}
        onDragEnter={(event) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={(event) => {
          event.preventDefault();
          if (!event.currentTarget.contains(event.relatedTarget as Node)) {
            setDragOver(false);
          }
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragOver(false);
          uploadFile(event.dataTransfer.files?.[0]);
        }}
      >
        <p className={styles.invoiceDropHint}>
          {pending ? "Uploading…" : "Drop a PDF here, or"}
        </p>
        <Button
          type="button"
          disabled={pending}
          onClick={() => inputRef.current?.click()}
        >
          Choose PDF
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className={styles.invoiceFileInput}
          onChange={(event) => {
            uploadFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
      </div>

      {error ? <p className={styles.invoiceError}>{error}</p> : null}

      {invoices.length === 0 ? (
        <p className={styles.invoiceEmpty}>No PDFs yet.</p>
      ) : (
        <ul className={styles.invoiceList}>
          {invoices.map((invoice) => (
            <li key={invoice.id} className={styles.invoiceListItem}>
              <a
                href={`/api/orders/${orderId}/invoices/${invoice.id}`}
                target="_blank"
                rel="noreferrer"
                className={styles.invoiceLink}
              >
                <span className={styles.invoiceName}>
                  {invoice.originalName}
                </span>
                <span className={styles.invoiceMeta}>
                  {formatSize(invoice.sizeBytes)}
                </span>
              </a>
              <div className={styles.invoiceActions}>
                {kind === "client" ? (
                  <button
                    type="button"
                    className={`${styles.invoicePaidButton}${
                      invoice.paidAt ? ` ${styles.invoicePaidButtonDone}` : ""
                    }`}
                    disabled={pending}
                    onClick={() => onTogglePaid(invoice)}
                  >
                    {invoice.paidAt ? (
                      <>
                        <svg
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M5 13l4 4L19 7" />
                        </svg>
                        Paid
                      </>
                    ) : (
                      "Waiting for payment"
                    )}
                  </button>
                ) : null}
                <button
                  type="button"
                  className={styles.invoiceDelete}
                  disabled={pending}
                  aria-label={`Delete ${invoice.originalName}`}
                  title="Delete"
                  onClick={() => onDelete(invoice.id)}
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path d="M3 6h18" />
                    <path d="M8 6V4h8v2" />
                    <path d="M19 6l-1 14H6L5 6" />
                  </svg>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function OrderInvoicesSection({
  orderId,
  invoices,
}: {
  orderId: string;
  invoices: OrderInvoice[];
}) {
  return (
    <section className={styles.section}>
      <SectionTitle>Invoices</SectionTitle>
      <div className={styles.invoiceGrid}>
        {KINDS.map((slot) => (
          <InvoiceDropzone
            key={slot.kind}
            orderId={orderId}
            kind={slot.kind}
            title={slot.title}
            compact={slot.compact}
            invoices={invoices.filter((row) => row.kind === slot.kind)}
          />
        ))}
      </div>
    </section>
  );
}
