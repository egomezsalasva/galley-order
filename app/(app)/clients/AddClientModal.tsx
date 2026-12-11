"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import toolbar from "@/components/list-table.module.css";
import { CountryAutocomplete } from "./CountryAutocomplete";
import { createClient } from "./actions";
import styles from "./clients.module.css";

const STEPS = [
  { id: "identity", label: "Identity" },
  { id: "address", label: "Address" },
  { id: "contact", label: "Contact" },
  { id: "bank", label: "Bank" },
] as const;

export function AddClientModal() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [isPerson, setIsPerson] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [formKey, setFormKey] = useState(0);
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  function reset() {
    setOpen(false);
    setStep(0);
    setIsPerson(false);
    setError(null);
    setNameError(null);
    setFormKey((key) => key + 1);
  }

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) reset();
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, pending]);

  function goNext() {
    if (step === 0) {
      const name = new FormData(formRef.current ?? undefined)
        .get("name")
        ?.toString()
        .trim();
      if (!name) {
        setNameError("Name is required");
        return;
      }
      setNameError(null);
    }
    setError(null);
    setStep((current) => Math.min(current + 1, STEPS.length - 1));
  }

  function goBack() {
    setError(null);
    setNameError(null);
    setStep((current) => Math.max(current - 1, 0));
  }

  const isLast = step === STEPS.length - 1;

  return (
    <>
      <button
        type="button"
        className={`${toolbar.columnsButton} ${styles.expandActionButton}`}
        aria-label="Add client"
        title="Add client"
        onClick={() => setOpen(true)}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
        <span className={styles.expandActionLabel}>Add Client</span>
      </button>
      {open ? (
        <div
          className={styles.modalBackdrop}
          onClick={() => {
            if (!pending) reset();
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
                Add client
              </h2>
              <button
                ref={closeRef}
                type="button"
                className={styles.modalClose}
                aria-label="Close"
                onClick={reset}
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

            <ol className={styles.modalSteps} aria-label="Client steps">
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
              className={styles.modalForm}
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                if (!isLast) {
                  goNext();
                  return;
                }
                const formData = new FormData(event.currentTarget);
                setError(null);
                startTransition(async () => {
                  try {
                    const result = await createClient(formData);
                    if (!result.ok) {
                      setError(result.error);
                      return;
                    }
                    reset();
                    router.push(`/clients/${result.id}`);
                    router.refresh();
                  } catch (err) {
                    setError(
                      err instanceof Error
                        ? err.message
                        : "Failed to create client",
                    );
                  }
                });
              }}
            >
              <div
                className={styles.modalStepPanel}
                hidden={step !== 0}
                aria-hidden={step !== 0}
              >
                <div className={styles.typeToggleWrap}>
                  <input
                    type="hidden"
                    name="isPerson"
                    value={isPerson ? "true" : "false"}
                  />
                  <div
                    className={styles.typeToggle}
                    role="group"
                    aria-label="Contact type"
                  >
                    <button
                      type="button"
                      className={`${styles.typeToggleButton}${
                        !isPerson ? ` ${styles.typeToggleButtonActive}` : ""
                      }`}
                      aria-pressed={!isPerson}
                      disabled={pending}
                      onClick={() => setIsPerson(false)}
                    >
                      Company
                    </button>
                    <button
                      type="button"
                      className={`${styles.typeToggleButton}${
                        isPerson ? ` ${styles.typeToggleButtonActive}` : ""
                      }`}
                      aria-pressed={isPerson}
                      disabled={pending}
                      onClick={() => setIsPerson(true)}
                    >
                      Person
                    </button>
                  </div>
                </div>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Name</span>
                  <input
                    className={styles.fieldInput}
                    name="name"
                    autoComplete={isPerson ? "name" : "organization"}
                    disabled={pending}
                    onChange={() => {
                      if (nameError) setNameError(null);
                    }}
                  />
                </label>
                {nameError ? (
                  <p className={styles.modalError}>{nameError}</p>
                ) : null}
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Trade name</span>
                  <input
                    className={styles.fieldInput}
                    name="tradeName"
                    autoComplete="off"
                    disabled={pending}
                  />
                </label>
                {isPerson ? (
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>NIF / Code</span>
                    <input
                      className={styles.fieldInput}
                      name="taxId"
                      autoComplete="off"
                      disabled={pending}
                    />
                  </label>
                ) : (
                  <div className={styles.fieldRow}>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>NIF / Code</span>
                      <input
                        className={styles.fieldInput}
                        name="taxId"
                        autoComplete="off"
                        disabled={pending}
                      />
                    </label>
                    <label className={styles.field}>
                      <span className={styles.fieldLabel}>VAT number</span>
                      <input
                        className={styles.fieldInput}
                        name="vatNumber"
                        autoComplete="off"
                        disabled={pending}
                      />
                    </label>
                  </div>
                )}
              </div>

              <div
                className={styles.modalStepPanel}
                hidden={step !== 1}
                aria-hidden={step !== 1}
              >
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Address</span>
                  <input
                    className={styles.fieldInput}
                    name="address"
                    autoComplete="street-address"
                    disabled={pending}
                  />
                </label>
                <div className={styles.fieldRow}>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>City</span>
                    <input
                      className={styles.fieldInput}
                      name="city"
                      autoComplete="address-level2"
                      disabled={pending}
                    />
                  </label>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Postal code</span>
                    <input
                      className={styles.fieldInput}
                      name="postalCode"
                      autoComplete="postal-code"
                      disabled={pending}
                    />
                  </label>
                </div>
                <div className={styles.fieldRow}>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Province</span>
                    <input
                      className={styles.fieldInput}
                      name="province"
                      autoComplete="address-level1"
                      disabled={pending}
                    />
                  </label>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Country</span>
                    <CountryAutocomplete disabled={pending} />
                  </label>
                </div>
              </div>

              <div
                className={styles.modalStepPanel}
                hidden={step !== 2}
                aria-hidden={step !== 2}
              >
                <div className={styles.fieldRow}>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Email</span>
                    <input
                      className={styles.fieldInput}
                      name="email"
                      type="email"
                      autoComplete="email"
                      disabled={pending}
                    />
                  </label>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Phone</span>
                    <input
                      className={styles.fieldInput}
                      name="phone"
                      type="tel"
                      autoComplete="tel"
                      disabled={pending}
                    />
                  </label>
                </div>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Website</span>
                  <input
                    className={styles.fieldInput}
                    name="website"
                    type="text"
                    inputMode="url"
                    placeholder="https://"
                    autoComplete="url"
                    disabled={pending}
                  />
                </label>
              </div>

              <div
                className={styles.modalStepPanel}
                hidden={step !== 3}
                aria-hidden={step !== 3}
              >
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Cuenta cliente</span>
                  <input
                    className={styles.fieldInput}
                    name="clientAccount"
                    inputMode="numeric"
                    autoComplete="off"
                    disabled={pending}
                  />
                </label>
                <div className={styles.fieldRow}>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>IBAN</span>
                    <input
                      className={styles.fieldInput}
                      name="iban"
                      autoComplete="off"
                      disabled={pending}
                    />
                  </label>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>SWIFT</span>
                    <input
                      className={styles.fieldInput}
                      name="swift"
                      autoComplete="off"
                      disabled={pending}
                    />
                  </label>
                </div>
              </div>

              {error ? <p className={styles.modalError}>{error}</p> : null}

              <div className={styles.modalActions}>
                {step === 0 ? (
                  <Button type="button" onClick={reset} disabled={pending}>
                    Cancel
                  </Button>
                ) : (
                  <Button type="button" onClick={goBack} disabled={pending}>
                    Back
                  </Button>
                )}
                {isLast ? (
                  <Button type="submit" disabled={pending}>
                    {pending ? "Creating…" : "Create in Holded"}
                  </Button>
                ) : (
                  <Button type="button" onClick={goNext} disabled={pending}>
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
