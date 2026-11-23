"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Badge, Button, Mono } from "@/components/ui";
import { formatEuroPrice, priceMargin } from "@/lib/format";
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
  sellingPrice,
  lastUpdatedAt,
  history,
}: {
  providerName: string | null;
  providerId: string;
  purchasePrice: string;
  sellingPrice: string | null;
  lastUpdatedAt: string;
  history: ProductProviderPriceHistory[];
}) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [updateOpen, setUpdateOpen] = useState(false);
  const title = providerName?.trim() || providerId;
  const historyTitleId = useId();
  const updateTitleId = useId();
  const historyCloseRef = useRef<HTMLButtonElement>(null);
  const updateCloseRef = useRef<HTMLButtonElement>(null);

  const anyModalOpen = historyOpen || updateOpen;
  const margin = priceMargin(purchasePrice, sellingPrice);

  useEffect(() => {
    if (!anyModalOpen) return;
    const closeTarget = updateOpen ? updateCloseRef : historyCloseRef;
    closeTarget.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (updateOpen) setUpdateOpen(false);
      else setHistoryOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [anyModalOpen, updateOpen]);

  return (
    <>
      <article className={styles.providerCard}>
        <div className={styles.providerCardHeader}>
          <h3 className={styles.providerCardTitle}>{title}</h3>
          <button
            type="button"
            className={styles.iconButton}
            onClick={() => setHistoryOpen(true)}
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
          <div className={styles.providerCardMetaSecondary}>
            <dt>Last updated</dt>
            <dd>{formatWhen(lastUpdatedAt)}</dd>
          </div>
          <div className={styles.providerCardMetaPrice}>
            <dt>Purchase price</dt>
            <dd>
              <Mono>{formatEuroPrice(purchasePrice)}</Mono>
            </dd>
          </div>
          <div className={styles.providerCardMetaPrice}>
            <dt>Selling price</dt>
            <dd>
              <Mono>{sellingPrice ? formatEuroPrice(sellingPrice) : "—"}</Mono>
            </dd>
          </div>
          <div className={styles.providerCardMetaMargin}>
            <dt>Margin</dt>
            <dd>
              {margin ? (
                <Badge tone={margin.tone}>{margin.label}</Badge>
              ) : (
                <Badge tone="neutral">—</Badge>
              )}
            </dd>
          </div>
        </dl>

        <div className={styles.providerCardActions}>
          <Button type="button" onClick={() => setUpdateOpen(true)}>
            Update price
          </Button>
        </div>
      </article>

      {historyOpen ? (
        <div
          className={styles.modalBackdrop}
          onClick={() => setHistoryOpen(false)}
          role="presentation"
        >
          <div
            className={styles.modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby={historyTitleId}
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <h2 id={historyTitleId} className={styles.modalTitle}>
                Price history · {title}
              </h2>
              <button
                ref={historyCloseRef}
                type="button"
                className={styles.modalClose}
                onClick={() => setHistoryOpen(false)}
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
                {history.map((row) => {
                  const rowMargin = priceMargin(
                    row.purchasePrice,
                    row.sellingPrice,
                  );
                  return (
                    <li key={row.id} className={styles.historyCard}>
                      <div className={styles.historyWhen}>
                        {formatWhen(row.changedAt)}
                      </div>
                      <div className={styles.historyPrices}>
                        <div className={styles.historyPriceCell}>
                          <span className={styles.historyPriceLabel}>Buy</span>
                          <Mono>{formatEuroPrice(row.purchasePrice)}</Mono>
                        </div>
                        <div className={styles.historyPriceCell}>
                          <span className={styles.historyPriceLabel}>Sell</span>
                          <Mono>
                            {row.sellingPrice
                              ? formatEuroPrice(row.sellingPrice)
                              : "—"}
                          </Mono>
                        </div>
                        <div className={styles.historyPriceCell}>
                          <span className={styles.historyPriceLabel}>
                            Margin
                          </span>
                          {rowMargin ? (
                            <Badge tone={rowMargin.tone}>
                              {rowMargin.label}
                            </Badge>
                          ) : (
                            <Badge tone="neutral">—</Badge>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      ) : null}

      {updateOpen ? (
        <div
          className={styles.modalBackdrop}
          onClick={() => setUpdateOpen(false)}
          role="presentation"
        >
          <div
            className={styles.modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby={updateTitleId}
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <h2 id={updateTitleId} className={styles.modalTitle}>
                Update price · {title}
              </h2>
              <button
                ref={updateCloseRef}
                type="button"
                className={styles.modalClose}
                onClick={() => setUpdateOpen(false)}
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

            <p className={styles.providerHistoryEmpty}>
              Price editing coming next.
            </p>

            <div className={styles.modalActions}>
              <Button type="button" onClick={() => setUpdateOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
