"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button, Mono } from "@/components/ui";
import type { IncomingOrderLine } from "@/lib/types";
import styles from "../orders.module.css";

export function UnmatchedLineRow({
  line,
}: {
  orderId: string;
  lineIndex: number;
  line: IncomingOrderLine;
}) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const defaultName = line.query.trim() || line.raw.trim();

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
    <li className={styles.lineItem}>
      <span className={styles.lineQty}>
        {line.quantity != null ? (
          <Mono>×{line.quantity}</Mono>
        ) : (
          <Mono>—</Mono>
        )}
      </span>
      <div className={styles.lineBody}>
        <div className={styles.lineName}>{line.query}</div>
        <div className={styles.lineRaw}>{line.raw}</div>
      </div>
      <div className={styles.providerPicks}>
        <button
          type="button"
          className={styles.addProductButton}
          title="Add this line as a catalog product"
          onClick={() => setOpen(true)}
        >
          Add product
        </button>
      </div>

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
                Add product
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
                  aria-hidden="true"
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            <p className={styles.modalHint}>
              From order line: <Mono>{line.raw}</Mono>
            </p>

            <div className={styles.form}>
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Name</span>
                <input
                  className={styles.fieldSelect}
                  defaultValue={defaultName}
                />
              </label>

              <label className={styles.field}>
                <span className={styles.fieldLabel}>Description</span>
                <textarea
                  className={styles.fieldTextareaShort}
                  rows={3}
                  placeholder="Optional"
                  defaultValue=""
                />
              </label>

              <label className={styles.field}>
                <span className={styles.fieldLabel}>Cost</span>
                <input
                  className={styles.fieldSelect}
                  placeholder="e.g. 12,50"
                  defaultValue=""
                />
              </label>

              <div className={styles.formActions}>
                <Button type="button" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button type="button" disabled>
                  Save product
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </li>
  );
}
