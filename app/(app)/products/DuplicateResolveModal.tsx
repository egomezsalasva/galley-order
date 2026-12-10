"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Badge, Button, Mono, Muted } from "@/components/ui";
import { resolveProductDuplicates } from "./actions";
import type { ProductTableRow } from "./ProductsTable";
import styles from "./products.module.css";

export function DuplicateResolveModal({
  open,
  onClose,
  onIgnore,
  onResolved,
  members,
  index,
  total,
}: {
  open: boolean;
  onClose: () => void;
  onIgnore: () => void;
  onResolved: () => void;
  members: ProductTableRow[];
  index: number;
  total: number;
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const [selectedId, setSelectedId] = useState(members[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    setSelectedId(members[0]?.id ?? "");
    setError(null);
    closeRef.current?.focus();
  }, [open, members]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !pending) onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose, pending]);

  if (!open || members.length < 2) return null;

  function keepSelected() {
    const extras = members.map((m) => m.id).filter((id) => id !== selectedId);
    startTransition(async () => {
      const result = await resolveProductDuplicates(selectedId, extras);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onResolved();
    });
  }

  return (
    <div
      className={styles.modalBackdrop}
      onClick={() => {
        if (!pending) onClose();
      }}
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
            Possible duplicates ({index + 1}/{total})
          </h2>
          <button
            ref={closeRef}
            type="button"
            className={styles.modalClose}
            aria-label="Close"
            disabled={pending}
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <p className={styles.dupModalLead}>
          These look like the same product. Pick one to keep — the other is
          merged into it locally (suppliers, prices, orders). Holded is not
          changed.
        </p>

        <ul className={styles.dupModalList}>
          {members.map((row) => {
            const checked = row.id === selectedId;
            return (
              <li key={row.id}>
                <label
                  className={
                    checked
                      ? `${styles.dupModalOption} ${styles.dupModalOptionSelected}`
                      : styles.dupModalOption
                  }
                >
                  <input
                    type="radio"
                    name="duplicate-keeper"
                    value={row.id}
                    checked={checked}
                    disabled={pending}
                    onChange={() => setSelectedId(row.id)}
                  />
                  <span className={styles.dupModalOptionBody}>
                    <span className={styles.dupModalOptionName}>
                      {row.name}
                    </span>
                    {row.description ? <Muted>{row.description}</Muted> : null}
                    <span className={styles.dupModalOptionMeta}>
                      <Mono>{row.purchasePrice ?? "—"}</Mono>
                      <span aria-hidden="true">·</span>
                      <Mono>{row.sellingPrice ?? "—"}</Mono>
                      {row.margin ? (
                        <Badge tone={row.margin.tone}>
                          {row.margin.percentLabel}
                        </Badge>
                      ) : null}
                    </span>
                    {row.suppliers.length > 0 ? (
                      <span className={styles.dupModalSuppliers}>
                        {row.suppliers.map((p) => p.label).join(", ")}
                      </span>
                    ) : (
                      <Muted>No suppliers</Muted>
                    )}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>

        {error ? <p className={styles.dupModalError}>{error}</p> : null}

        <div className={styles.modalActions}>
          <Button
            type="button"
            disabled={pending}
            onClick={() => {
              onIgnore();
            }}
          >
            Ignore
          </Button>
          <Button type="button" disabled={pending} onClick={keepSelected}>
            {pending ? "Merging…" : "Keep selected"}
          </Button>
        </div>
      </div>
    </div>
  );
}
