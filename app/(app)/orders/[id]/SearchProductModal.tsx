"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Button, Mono } from "@/components/ui";
import type { Product } from "@/lib/types";
import { linkOrderLineToProduct } from "../actions";
import { ProductAutocomplete } from "../ProductAutocomplete";
import styles from "../orders.module.css";

export function SearchProductModal({
  open,
  onClose,
  orderId,
  lineIndex,
  lineLabel,
  products,
}: {
  open: boolean;
  onClose: () => void;
  orderId: string;
  lineIndex: number;
  lineLabel: string;
  products: Product[];
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const [productId, setProductId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    setProductId("");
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
            Search product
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
            if (!productId) {
              setError("Select a product");
              return;
            }
            const formData = new FormData();
            formData.set("orderId", orderId);
            formData.set("lineIndex", String(lineIndex));
            formData.set("productId", productId);
            setError(null);
            startTransition(async () => {
              try {
                await linkOrderLineToProduct(formData);
                onClose();
              } catch (err) {
                setError(
                  err instanceof Error ? err.message : "Could not link product",
                );
              }
            });
          }}
        >
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Product</span>
            <ProductAutocomplete
              products={products.map((product) => ({
                id: product.id,
                name: product.name,
                description: product.description,
              }))}
              value={productId}
              onChange={(id) => {
                setProductId(id);
                setError(null);
              }}
              disabled={pending}
              emptyLabel="Type to search products"
              embedList
            />
          </label>

          {error ? <p className={styles.clarifyError}>{error}</p> : null}

          <div className={styles.formActions}>
            <Button type="button" disabled={pending} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !productId}>
              {pending ? "Saving…" : "Link product"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
