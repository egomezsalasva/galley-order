"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui";
import { removeSupplier } from "./actions";
import styles from "./suppliers.module.css";

export function DeleteSupplierSection({
  supplierId,
  legalName,
}: {
  supplierId: string;
  legalName: string;
}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const confirmed = typed.trim() === legalName.trim();

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) close();
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, pending]);

  function close() {
    if (pending) return;
    setOpen(false);
    setTyped("");
    setError(null);
  }

  return (
    <>
      <button
        type="button"
        className={styles.deleteLink}
        onClick={() => setOpen(true)}
      >
        Delete
      </button>

      {open ? (
        <div
          className={styles.modalBackdrop}
          onClick={close}
          role="presentation"
        >
          <div
            className={`${styles.modal} ${styles.modalDanger}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.modalHeader}>
              <h2
                id={titleId}
                className={`${styles.modalTitle} ${styles.modalTitleDanger}`}
              >
                Delete supplier?
              </h2>
              <button
                ref={closeRef}
                type="button"
                className={styles.modalClose}
                onClick={close}
                aria-label="Close"
                title="Close"
                disabled={pending}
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

            <p className={styles.modalLead}>
              This permanently deletes <strong>{legalName}</strong> from Galley
              Order <em>and</em> from Holded. Existing documents in Holded keep
              the name for display, but the contact itself is removed. This
              cannot be undone.
            </p>
            <p className={styles.modalHint}>
              Type the legal name <strong>{legalName}</strong> to confirm.
            </p>

            <label className={styles.modalField}>
              <span className={styles.modalFieldLabel}>Legal name</span>
              <input
                className={styles.dangerInput}
                type="text"
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                placeholder={legalName}
                autoComplete="off"
                spellCheck={false}
                disabled={pending}
              />
            </label>

            {error ? <p className={styles.modalError}>{error}</p> : null}

            <div className={styles.modalActions}>
              <Button type="button" onClick={close} disabled={pending}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={!confirmed || pending}
                onClick={() => {
                  setError(null);
                  startTransition(async () => {
                    try {
                      await removeSupplier(supplierId);
                    } catch (err) {
                      const digest =
                        err && typeof err === "object" && "digest" in err
                          ? String((err as { digest?: unknown }).digest)
                          : "";
                      if (digest.startsWith("NEXT_REDIRECT")) throw err;
                      setError(
                        err instanceof Error
                          ? err.message
                          : "Failed to delete supplier",
                      );
                    }
                  });
                }}
              >
                {pending ? "Deleting…" : "Delete from app & Holded"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
