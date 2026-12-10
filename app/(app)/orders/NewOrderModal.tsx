"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui";
import type { DeliveryLocationSuggestion } from "@/lib/orders-store";
import type { Client } from "@/lib/types";
import { createOrderFromMessage } from "./actions";
import { ClientAutocomplete } from "./ClientAutocomplete";
import { CrewOrGuestsToggle } from "./CrewOrGuestsToggle";
import { DeliveryLocationAutocomplete } from "./DeliveryLocationAutocomplete";
import styles from "./orders.module.css";

const STEPS = [
  { id: "client", label: "Client" },
  { id: "delivery", label: "Delivery" },
  { id: "message", label: "Message" },
] as const;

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

export function NewOrderModal({
  clients,
  deliveryLocations,
}: {
  clients: Client[];
  deliveryLocations: DeliveryLocationSuggestion[];
}) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [formKey, setFormKey] = useState(0);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [crewOrGuests, setCrewOrGuests] = useState<"crew" | "guests">("crew");
  const [clientError, setClientError] = useState<string | null>(null);
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  function resetWizard() {
    setOpen(false);
    setStep(0);
    setSelectedClientId(null);
    setCrewOrGuests("crew");
    setClientError(null);
    setFormKey((key) => key + 1);
  }

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      setStep(0);
      setSelectedClientId(null);
      setCrewOrGuests("crew");
      setClientError(null);
      setFormKey((key) => key + 1);
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  function goNext() {
    if (step === 0) {
      if (!selectedClientId) {
        setClientError("Select a client from the list");
        return;
      }
      setClientError(null);
    }
    setStep((current) => Math.min(current + 1, STEPS.length - 1));
  }

  function goBack() {
    setClientError(null);
    setStep((current) => Math.max(current - 1, 0));
  }

  const stepMeta = STEPS[step]!;
  const isLast = step === STEPS.length - 1;

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        New order
      </Button>

      {open ? (
        <div
          className={styles.modalBackdrop}
          onClick={resetWizard}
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
              <div>
                <h2 id={titleId} className={styles.modalTitle}>
                  New order
                </h2>
                <p className={styles.modalStepCaption}>
                  Step {step + 1} of {STEPS.length} · {stepMeta.label}
                </p>
              </div>
              <button
                ref={closeRef}
                type="button"
                className={styles.modalClose}
                onClick={resetWizard}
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

            <ol className={styles.modalSteps} aria-label="Order steps">
              {STEPS.map((item, index) => {
                const state =
                  index === step ? "current" : index < step ? "done" : "todo";
                return (
                  <li
                    key={item.id}
                    className={`${styles.modalStep} ${
                      state === "current"
                        ? styles.modalStepCurrent
                        : state === "done"
                          ? styles.modalStepDone
                          : ""
                    }`}
                    aria-current={index === step ? "step" : undefined}
                  >
                    <span className={styles.modalStepIndex}>{index + 1}</span>
                    <span className={styles.modalStepLabel}>{item.label}</span>
                  </li>
                );
              })}
            </ol>

            <form
              key={formKey}
              ref={formRef}
              className={styles.form}
              action={createOrderFromMessage}
            >
              <div className={styles.modalStepBody}>
                <div
                  className={`${styles.modalStepPanel} ${styles.modalStepPanelClient}`}
                  hidden={step !== 0}
                  aria-hidden={step !== 0}
                >
                  <div className={styles.field}>
                    <span className={styles.fieldLabel}>Client</span>
                    <ClientAutocomplete
                      clients={clients}
                      onSelectedChange={(client) => {
                        setSelectedClientId(client?.id ?? null);
                        if (client) setClientError(null);
                      }}
                    />
                    {clientError ? (
                      <p className={styles.modalFieldError}>{clientError}</p>
                    ) : null}
                  </div>

                  <div className={styles.fieldRow}>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>Attn</span>
                      <input
                        name="att"
                        className={styles.fieldSelect}
                        placeholder="Contact person"
                        autoComplete="name"
                        tabIndex={step === 0 ? undefined : -1}
                      />
                    </label>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>Department</span>
                      <input
                        name="department"
                        className={styles.fieldSelect}
                        placeholder="Optional"
                        tabIndex={step === 0 ? undefined : -1}
                      />
                    </label>
                  </div>

                  <CrewOrGuestsToggle
                    value={crewOrGuests}
                    onChange={setCrewOrGuests}
                  />
                </div>

                <div
                  className={styles.modalStepPanel}
                  hidden={step !== 1}
                  aria-hidden={step !== 1}
                >
                  <div className={styles.field}>
                    <span className={styles.fieldLabel}>Delivery location</span>
                    <DeliveryLocationAutocomplete
                      suggestions={deliveryLocations}
                      preferClientId={selectedClientId}
                    />
                  </div>

                  <div className={styles.fieldRow}>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>
                        Delivery due date
                      </span>
                      <input
                        type="date"
                        name="deliveryDueDate"
                        className={styles.fieldSelect}
                        tabIndex={step === 1 ? undefined : -1}
                      />
                    </label>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>
                        Delivery due time
                      </span>
                      <input
                        type="time"
                        name="deliveryDueTime"
                        className={styles.fieldSelect}
                        tabIndex={step === 1 ? undefined : -1}
                      />
                    </label>
                  </div>

                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Reference</span>
                    <input
                      name="reference"
                      className={styles.fieldSelect}
                      placeholder="Optional"
                      tabIndex={step === 1 ? undefined : -1}
                    />
                  </label>
                </div>

                <div
                  className={`${styles.modalStepPanel} ${styles.modalStepPanelFill}`}
                  hidden={step !== 2}
                  aria-hidden={step !== 2}
                >
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Message</span>
                    <textarea
                      name="message"
                      className={styles.fieldTextarea}
                      required={isLast}
                      placeholder={
                        "2x Fever Tree Indian Tonic\n1 × Coca-Cola 33cl\n…"
                      }
                      tabIndex={step === 2 ? undefined : -1}
                    />
                  </label>
                </div>
              </div>

              <div className={styles.formActions}>
                {step === 0 ? (
                  <CancelButton onClick={resetWizard} />
                ) : (
                  <Button type="button" onClick={goBack}>
                    Back
                  </Button>
                )}
                {isLast ? (
                  <SubmitButton disabled={clients.length === 0} />
                ) : (
                  <Button
                    type="button"
                    onClick={goNext}
                    disabled={step === 0 && clients.length === 0}
                  >
                    Continue
                  </Button>
                )}
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
