"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Mono } from "@/components/ui";
import { formatEuroPrice } from "@/lib/format";
import type { ProductProviderPriceHistory } from "@/lib/types";
import styles from "../products.module.css";

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("es-ES", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function ProviderCard({
  providerName,
  providerId,
  purchasePrice,
  lastUpdatedAt,
  history,
}: {
  providerName: string | null;
  providerId: string;
  purchasePrice: string;
  lastUpdatedAt: string;
  history: ProductProviderPriceHistory[];
}) {
  const [open, setOpen] = useState(false);
  const title = providerName?.trim() || providerId;
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  return (
    <>
      <article className={styles.providerCard}>
        <div className={styles.providerCardHeader}>
          <h3 className={styles.providerCardTitle}>{title}</h3>
          <button
            type="button"
            className={styles.iconButton}
            onClick={() => setOpen(true)}
            aria-label={`Price history for ${title}`}
            title="Price history"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
          </button>
        </div>

        <dl className={styles.providerCardMeta}>
          <div className={styles.providerCardMetaPrice}>
            <dt>Purchase price</dt>
            <dd>
              <Mono>{formatEuroPrice(purchasePrice)}</Mono>
            </dd>
          </div>
          <div className={styles.providerCardMetaSecondary}>
            <dt>Last updated</dt>
            <dd>{formatWhen(lastUpdatedAt)}</dd>
          </div>
          <div className={styles.providerCardMetaSecondary}>
            <dt>Holded ID</dt>
            <dd>
              <Mono>{providerId}</Mono>
            </dd>
          </div>
        </dl>
      </article>

      {open ? (
        <div
          className={styles.modalBackdrop}
          onClick={() => setOpen(false)}
          role="presentation"
        >
          <div
            className={styles.modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <h2 id={titleId} className={styles.modalTitle}>
                Price history · {title}
              </h2>
              <button
                ref={closeRef}
                type="button"
                className={styles.modalClose}
                onClick={() => setOpen(false)}
                aria-label="Close"
                title="Close"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            {history.length === 0 ? (
              <p className={styles.providerHistoryEmpty}>No history yet.</p>
            ) : (
              <ul className={styles.historyList}>
                {history.map((row) => (
                  <li key={row.id} className={styles.historyItem}>
                    <Mono>{formatEuroPrice(row.price)}</Mono>
                    <span className={styles.historyWhen}>
                      {formatWhen(row.changedAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}
