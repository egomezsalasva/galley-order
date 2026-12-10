"use client";

import { useEffect, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { Button, EditIconButton, SectionTitle } from "@/components/ui";
import type { DeliveryLocationSuggestion } from "@/lib/orders-store";
import { updateOrderDetails } from "../actions";
import { CrewOrGuestsToggle } from "../CrewOrGuestsToggle";
import { DeliveryLocationAutocomplete } from "../DeliveryLocationAutocomplete";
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

function formatCrewOrGuests(value: "crew" | "guests" | null): string {
  if (value === "crew") return "Crew";
  if (value === "guests") return "Guests";
  return "—";
}

export function OrderDetailsSection({
  orderId,
  clientId,
  clientName,
  att,
  deliveryLocation,
  deliveryDueDate,
  deliveryDueTime,
  department,
  crewOrGuests,
  reference,
  deliveryLocations,
}: {
  orderId: string;
  clientId: string;
  clientName: string | null;
  att: string | null;
  deliveryLocation: string | null;
  deliveryDueDate: string | null;
  deliveryDueTime: string | null;
  department: string | null;
  crewOrGuests: "crew" | "guests" | null;
  reference: string | null;
  deliveryLocations: DeliveryLocationSuggestion[];
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({
    att: att ?? "",
    deliveryLocation: deliveryLocation ?? "",
    deliveryDueDate: deliveryDueDate ?? "",
    deliveryDueTime: deliveryDueTime ?? "",
    department: department ?? "",
    crewOrGuests: crewOrGuests ?? "crew",
    reference: reference ?? "",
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
      crewOrGuests: crewOrGuests ?? "crew",
      reference: reference ?? "",
    });
  }, [
    att,
    deliveryLocation,
    deliveryDueDate,
    deliveryDueTime,
    department,
    crewOrGuests,
    reference,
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
          <CrewOrGuestsToggle
            value={draft.crewOrGuests === "guests" ? "guests" : "crew"}
            onChange={(next) =>
              setDraft((prev) => ({
                ...prev,
                crewOrGuests: next,
              }))
            }
          />
          <div className={styles.field}>
            <span className={styles.fieldLabel}>Delivery location</span>
            <DeliveryLocationAutocomplete
              suggestions={deliveryLocations}
              preferClientId={clientId}
              value={draft.deliveryLocation}
              onChange={(next) =>
                setDraft((prev) => ({
                  ...prev,
                  deliveryLocation: next,
                }))
              }
            />
          </div>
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
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Reference</span>
            <input
              name="reference"
              className={styles.fieldSelect}
              value={draft.reference}
              onChange={(event) =>
                setDraft((prev) => ({
                  ...prev,
                  reference: event.target.value,
                }))
              }
              placeholder="Optional"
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
          <dt className={styles.metaDt}>Client</dt>
          <dd className={styles.metaDd}>{clientName?.trim() || "—"}</dd>
          <dt className={styles.metaDt}>Attn</dt>
          <dd className={styles.metaDd}>{att?.trim() || "—"}</dd>
          <dt className={styles.metaDt}>Department</dt>
          <dd className={styles.metaDd}>{department?.trim() || "—"}</dd>
          <dt className={styles.metaDt}>Crew or guests</dt>
          <dd className={styles.metaDd}>{formatCrewOrGuests(crewOrGuests)}</dd>
          <dt className={styles.metaDt}>Delivery location</dt>
          <dd className={styles.metaDd}>{deliveryLocation?.trim() || "—"}</dd>
          <dt className={styles.metaDt}>Delivery due date</dt>
          <dd className={styles.metaDd}>
            {formatDueDate(deliveryDueDate, deliveryDueTime)}
          </dd>
          <dt className={styles.metaDt}>Reference</dt>
          <dd className={styles.metaDd}>{reference?.trim() || "—"}</dd>
        </dl>
      )}
    </section>
  );
}
