"use client";

import { useEffect, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { Button, EditIconButton, SectionTitle } from "@/components/ui";
import { updateOrderDetails } from "../actions";
import styles from "../orders.module.css";

function SaveButton() {
  const { pending } = useFormStatus();
  return <Button disabled={pending}>{pending ? "Saving…" : "Save"}</Button>;
}

function formatDueDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("es-ES", { dateStyle: "medium" });
}

export function OrderDetailsSection({
  orderId,
  att,
  deliveryLocation,
  deliveryDueDate,
  department,
}: {
  orderId: string;
  att: string | null;
  deliveryLocation: string | null;
  deliveryDueDate: string | null;
  department: string | null;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({
    att: att ?? "",
    deliveryLocation: deliveryLocation ?? "",
    deliveryDueDate: deliveryDueDate ?? "",
    department: department ?? "",
  });
  const [, startTransition] = useTransition();

  useEffect(() => {
    if (editing) return;
    setDraft({
      att: att ?? "",
      deliveryLocation: deliveryLocation ?? "",
      deliveryDueDate: deliveryDueDate ?? "",
      department: department ?? "",
    });
  }, [att, deliveryLocation, deliveryDueDate, department, editing]);

  return (
    <section className={styles.section}>
      <div className={styles.messageHeader}>
        <SectionTitle>Delivery details</SectionTitle>
        {!editing ? (
          <EditIconButton
            label="Edit delivery details"
            onClick={() => setEditing(true)}
          />
        ) : null}
      </div>

      {editing ? (
        <form
          className={styles.form}
          action={(formData) => {
            startTransition(async () => {
              await updateOrderDetails(formData);
              setEditing(false);
            });
          }}
        >
          <input type="hidden" name="orderId" value={orderId} />
          <div className={styles.fieldRow}>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Attn</span>
              <input
                name="att"
                className={styles.fieldSelect}
                value={draft.att}
                onChange={(event) =>
                  setDraft((prev) => ({ ...prev, att: event.target.value }))
                }
                placeholder="Contact person"
              />
            </label>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Department</span>
              <input
                name="department"
                className={styles.fieldSelect}
                value={draft.department}
                onChange={(event) =>
                  setDraft((prev) => ({
                    ...prev,
                    department: event.target.value,
                  }))
                }
                placeholder="Optional"
              />
            </label>
          </div>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Delivery location</span>
            <input
              name="deliveryLocation"
              className={styles.fieldSelect}
              value={draft.deliveryLocation}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  deliveryLocation: event.target.value,
                }))
              }
              placeholder="Optional"
            />
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Delivery due date</span>
            <input
              type="date"
              name="deliveryDueDate"
              className={styles.fieldSelect}
              value={draft.deliveryDueDate}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  deliveryDueDate: event.target.value,
                }))
              }
            />
          </label>
          <div className={styles.formActions}>
            <Button type="button" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <SaveButton />
          </div>
        </form>
      ) : (
        <dl className={styles.meta}>
          <dt className={styles.metaDt}>Attn</dt>
          <dd className={styles.metaDd}>{att?.trim() || "—"}</dd>
          <dt className={styles.metaDt}>Department</dt>
          <dd className={styles.metaDd}>{department?.trim() || "—"}</dd>
          <dt className={styles.metaDt}>Delivery location</dt>
          <dd className={styles.metaDd}>{deliveryLocation?.trim() || "—"}</dd>
          <dt className={styles.metaDt}>Delivery due date</dt>
          <dd className={styles.metaDd}>{formatDueDate(deliveryDueDate)}</dd>
        </dl>
      )}
    </section>
  );
}
