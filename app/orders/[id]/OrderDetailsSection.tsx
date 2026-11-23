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

function formatDueDate(date: string | null, time: string | null): string {
  if (!date) return "—";
  const parsed = new Date(`${date}T12:00:00`);
  const dateLabel = Number.isNaN(parsed.getTime())
    ? date
    : parsed.toLocaleDateString("es-ES", { dateStyle: "medium" });
  return time ? `${dateLabel} · ${time}` : dateLabel;
}

export function OrderDetailsSection({
  orderId,
  clientName,
  att,
  deliveryLocation,
  deliveryDueDate,
  deliveryDueTime,
  department,
}: {
  orderId: string;
  clientName: string | null;
  att: string | null;
  deliveryLocation: string | null;
  deliveryDueDate: string | null;
  deliveryDueTime: string | null;
  department: string | null;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({
    att: att ?? "",
    deliveryLocation: deliveryLocation ?? "",
    deliveryDueDate: deliveryDueDate ?? "",
    deliveryDueTime: deliveryDueTime ?? "",
    department: department ?? "",
  });
  const [, startTransition] = useTransition();

  useEffect(() => {
    if (editing) return;
    setDraft({
      att: att ?? "",
      deliveryLocation: deliveryLocation ?? "",
      deliveryDueDate: deliveryDueDate ?? "",
      deliveryDueTime: deliveryDueTime ?? "",
      department: department ?? "",
    });
  }, [
    att,
    deliveryLocation,
    deliveryDueDate,
    deliveryDueTime,
    department,
    editing,
  ]);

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
          <div className={styles.field}>
            <span className={styles.fieldLabel}>Client</span>
            <div className={styles.fieldReadonly}>
              {clientName?.trim() || "—"}
            </div>
          </div>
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
          <div className={styles.fieldRow}>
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
                    deliveryDueTime: event.target.value
                      ? prev.deliveryDueTime
                      : "",
                  }))
                }
              />
            </label>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Delivery due time</span>
              <input
                type="time"
                name="deliveryDueTime"
                className={styles.fieldSelect}
                value={draft.deliveryDueTime}
                disabled={!draft.deliveryDueDate}
                onChange={(event) =>
                  setDraft((prev) => ({
                    ...prev,
                    deliveryDueTime: event.target.value,
                  }))
                }
              />
            </label>
          </div>
          <div className={styles.formActions}>
            <Button type="button" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <SaveButton />
          </div>
        </form>
      ) : (
        <dl className={styles.meta}>
          <dt className={styles.metaDt}>Client</dt>
          <dd className={styles.metaDd}>{clientName?.trim() || "—"}</dd>
          <dt className={styles.metaDt}>Attn</dt>
          <dd className={styles.metaDd}>{att?.trim() || "—"}</dd>
          <dt className={styles.metaDt}>Department</dt>
          <dd className={styles.metaDd}>{department?.trim() || "—"}</dd>
          <dt className={styles.metaDt}>Delivery location</dt>
          <dd className={styles.metaDd}>{deliveryLocation?.trim() || "—"}</dd>
          <dt className={styles.metaDt}>Delivery due date</dt>
          <dd className={styles.metaDd}>
            {formatDueDate(deliveryDueDate, deliveryDueTime)}
          </dd>
        </dl>
      )}
    </section>
  );
}
