"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui";
import type { Client } from "@/lib/types";
import { createOrderFromMessage } from "./actions";
import { ClientAutocomplete } from "./ClientAutocomplete";
import styles from "./orders.module.css";

function SubmitButton({ disabled }: { disabled?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={disabled || pending}>
      {pending ? "Creating…" : "Create order"}
    </Button>
  );
}

function CancelButton({ onClick }: { onClick: () => void }) {
  const { pending } = useFormStatus();
  return (
    <Button type="button" onClick={onClick} disabled={pending}>
      Cancel
    </Button>
  );
}

export function NewOrderModal({ clients }: { clients: Client[] }) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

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

  function close() {
    setOpen(false);
    formRef.current?.reset();
  }

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        New order
      </Button>

      {open ? (
        <div
          className={styles.modalBackdrop}
          onClick={close}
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
                New order
              </h2>
              <button
                ref={closeRef}
                type="button"
                className={styles.modalClose}
                onClick={close}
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

            <form
              ref={formRef}
              className={styles.form}
              action={createOrderFromMessage}
            >
              <div className={styles.field}>
                <span className={styles.fieldLabel}>Client</span>
                <ClientAutocomplete clients={clients} />
              </div>

              <div className={styles.fieldRow}>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Attn</span>
                  <input
                    name="att"
                    className={styles.fieldSelect}
                    placeholder="Contact person"
                    autoComplete="name"
                  />
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Department</span>
                  <input
                    name="department"
                    className={styles.fieldSelect}
                    placeholder="Optional"
                  />
                </label>
              </div>

              <label className={styles.field}>
                <span className={styles.fieldLabel}>Delivery location</span>
                <input
                  name="deliveryLocation"
                  className={styles.fieldSelect}
                  placeholder="Optional"
                />
              </label>

              <div className={styles.fieldRow}>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Delivery due date</span>
                  <input
                    type="date"
                    name="deliveryDueDate"
                    className={styles.fieldSelect}
                  />
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Delivery due time</span>
                  <input
                    type="time"
                    name="deliveryDueTime"
                    className={styles.fieldSelect}
                  />
                </label>
              </div>

              <label className={styles.field}>
                <span className={styles.fieldLabel}>Message</span>
                <textarea
                  name="message"
                  className={styles.fieldTextarea}
                  required
                  placeholder={
                    "2x Fever Tree Indian Tonic\n1 × Coca-Cola 33cl\n…"
                  }
                />
              </label>

              <div className={styles.formActions}>
                <CancelButton onClick={close} />
                <SubmitButton disabled={clients.length === 0} />
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
