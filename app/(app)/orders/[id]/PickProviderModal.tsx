"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Button, Mono } from "@/components/ui";
import type { Supplier } from "@/lib/types";
import { setOrderLineSupplier } from "../actions";
import { SupplierAutocomplete } from "../SupplierAutocomplete";
import styles from "../orders.module.css";

export function PickProviderModal({
  open,
  onClose,
  orderId,
  lineIndex,
  lineLabel,
  catalogSuppliers,
}: {
  open: boolean;
  onClose: () => void;
  orderId: string;
  lineIndex: number;
  lineLabel: string;
  catalogSuppliers: Supplier[];
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const [supplierId, setSupplierId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    setSupplierId("");
    setError(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={styles.modalBackdrop}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className={`${styles.modal} ${styles.modalAutocomplete}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={{ width: "min(420px, 100%)" }}
      >
        <div className={styles.modalHeader}>
          <h2 id={titleId} className={styles.modalTitle}>
            Pick provider
          </h2>
          <button
            ref={closeRef}
            type="button"
            className={styles.modalClose}
            onClick={onClose}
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
          For line: <Mono>{lineLabel}</Mono>
        </p>

        <form
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            if (!supplierId) {
              setError("Select a supplier");
              return;
            }
            const formData = new FormData();
            formData.set("orderId", orderId);
            formData.set("lineIndex", String(lineIndex));
            formData.set("supplierId", supplierId);
            setError(null);
            startTransition(async () => {
              try {
                await setOrderLineSupplier(formData);
                onClose();
              } catch (err) {
                setError(
                  err instanceof Error
                    ? err.message
                    : "Could not assign provider",
                );
              }
            });
          }}
        >
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Supplier</span>
            <SupplierAutocomplete
              suppliers={catalogSuppliers.map((supplier) => ({
                id: supplier.id,
                name: supplier.name,
              }))}
              value={supplierId}
              onChange={(id) => {
                setSupplierId(id);
                setError(null);
              }}
              disabled={pending}
              emptyLabel="Type to search suppliers"
              embedList
            />
          </label>

          {error ? <p className={styles.clarifyError}>{error}</p> : null}

          <div className={styles.formActions}>
            <Button type="button" disabled={pending} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !supplierId}>
              {pending ? "Saving…" : "Assign"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
