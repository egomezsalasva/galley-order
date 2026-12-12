"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { Button, Mono } from "@/components/ui";
import {
  buildProviderOrderMessage,
  PROVIDER_SEND_TEST_TO,
  type ProviderMessageLocale,
} from "@/lib/provider-order-message";
import {
  capitalizeSupplierLabel,
  type SupplierLineGroup,
} from "@/lib/shopping-list-groups";
import type { ProviderSendRecord } from "@/lib/types";
import { recordProviderSend } from "../actions";
import styles from "../orders.module.css";

type StepOutcome = "sent" | "skipped";

type StepDraft = {
  subject: string;
  body: string;
};

export function ProviderSendIcon({
  className,
  size = 11,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <svg
      className={className ?? styles.providerSendProgressIcon}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
    </svg>
  );
}

function SendIcon() {
  return <ProviderSendIcon />;
}

function outcomesFromRecords(
  records: Record<string, ProviderSendRecord> | null | undefined,
): Record<string, StepOutcome> {
  const out: Record<string, StepOutcome> = {};
  for (const [key, value] of Object.entries(records ?? {})) {
    if (value?.status === "sent" || value?.status === "skipped") {
      out[key] = value.status;
    }
  }
  return out;
}

function firstOpenStepIndex(
  steps: SupplierLineGroup[],
  outcomes: Record<string, StepOutcome>,
): number {
  const idx = steps.findIndex((step) => outcomes[step.key] !== "sent");
  return idx === -1 ? 0 : idx;
}

function furthestReachedIndex(
  steps: SupplierLineGroup[],
  outcomes: Record<string, StepOutcome>,
  current: number,
): number {
  let max = current;
  for (let i = 0; i < steps.length; i++) {
    if (outcomes[steps[i]!.key]) max = Math.max(max, i);
  }
  return max;
}

export function ProviderSendModal({
  open,
  onClose,
  orderId,
  deliveryDueDate = null,
  deliveryDueTime = null,
  steps,
  initialProviderSends = {},
}: {
  open: boolean;
  onClose: () => void;
  orderId: string;
  deliveryDueDate?: string | null;
  deliveryDueTime?: string | null;
  steps: SupplierLineGroup[];
  initialProviderSends?: Record<string, ProviderSendRecord>;
}) {
  const titleId = useId();
  const bodyId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [locale, setLocale] = useState<ProviderMessageLocale>("es");
  const [outcomes, setOutcomes] = useState<Record<string, StepOutcome>>({});
  const [drafts, setDrafts] = useState<Record<string, StepDraft>>({});
  const [maxReached, setMaxReached] = useState(0);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    const nextOutcomes = outcomesFromRecords(initialProviderSends);
    const nextIndex = firstOpenStepIndex(steps, nextOutcomes);
    setOutcomes(nextOutcomes);
    setStepIndex(nextIndex);
    setMaxReached(furthestReachedIndex(steps, nextOutcomes, nextIndex));
    setDrafts({});
    setLocale("es");
    // Hydrate only when the modal opens (not on every prop identity change).
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const step = steps[stepIndex] ?? null;
  const draft = useMemo(() => {
    if (!step) return null;
    return buildProviderOrderMessage({
      orderId,
      supplierLabel: step.label,
      lines: step.lines,
      deliveryDueDate,
      deliveryDueTime,
      locale,
    });
  }, [step, orderId, deliveryDueDate, deliveryDueTime, locale]);

  useEffect(() => {
    if (!step || !draft) {
      setSubject("");
      setBody("");
      return;
    }
    const draftKey = `${step.key}:${locale}`;
    const saved = drafts[draftKey];
    setSubject(saved?.subject ?? draft.subject);
    setBody(saved?.body ?? draft.body);
    // Only hydrate when the active step or locale changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- drafts read intentionally once per step/locale
  }, [step?.key, draft, stepIndex, locale]);

  if (!open) return null;

  function saveCurrentDraft() {
    if (!step) return;
    const draftKey = `${step.key}:${locale}`;
    setDrafts((prev) => ({
      ...prev,
      [draftKey]: { subject, body },
    }));
  }

  function changeLocale(next: ProviderMessageLocale) {
    if (next === locale) return;
    saveCurrentDraft();
    setLocale(next);
  }

  function goToStep(index: number) {
    if (pending) return;
    if (index === stepIndex) return;
    saveCurrentDraft();
    setStepIndex(index);
    setMaxReached((prev) => Math.max(prev, index));
  }

  function advance(outcome: StepOutcome) {
    if (!step || pending) return;
    const supplierId = step.key;
    saveCurrentDraft();
    const nextOutcomes = { ...outcomes, [supplierId]: outcome };
    setOutcomes(nextOutcomes);

    startTransition(async () => {
      try {
        await recordProviderSend({
          orderId,
          supplierId,
          status: outcome,
        });
      } catch (error) {
        console.error("[provider-send]", error);
      }
    });

    const nextOpen = steps.findIndex(
      (item, index) => index > stepIndex && nextOutcomes[item.key] !== "sent",
    );
    if (nextOpen === -1) {
      onClose();
      return;
    }
    setStepIndex(nextOpen);
    setMaxReached((prev) => Math.max(prev, nextOpen));
  }

  const supplierTitle = step
    ? capitalizeSupplierLabel(step.label)
    : "Providers";

  return (
    <div
      className={styles.modalBackdrop}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className={`${styles.modal} ${styles.providerSendModal}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className={styles.modalHeader}>
          <h2 id={titleId} className={styles.modalTitle}>
            {steps.length === 0 ? "Send to providers" : supplierTitle}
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

        {steps.length === 0 || !step || !draft ? (
          <>
            <p className={styles.modalHint}>
              No providers assigned yet. Assign suppliers on the shopping list
              first.
            </p>
            <div className={styles.formActions}>
              <Button type="button" onClick={onClose}>
                Close
              </Button>
            </div>
          </>
        ) : (
          <>
            <div
              className={styles.providerSendProgress}
              role="progressbar"
              aria-valuemin={1}
              aria-valuemax={steps.length}
              aria-valuenow={stepIndex + 1}
              aria-label={`Step ${stepIndex + 1} of ${steps.length}`}
            >
              {steps.map((item, index) => {
                const outcome = outcomes[item.key];
                const isSent = outcome === "sent";
                const isCurrent = index === stepIndex;
                const canGoBack =
                  !isSent &&
                  !isCurrent &&
                  index <= maxReached &&
                  (index < stepIndex || outcome === "skipped");
                // Only sent dots read as filled; skipped stay empty.
                const state = isSent ? "sent" : isCurrent ? "current" : "todo";
                const label = capitalizeSupplierLabel(item.label);
                // Fill the path up to the active step; never ahead of it.
                const lineDone = index <= stepIndex;
                const dotClass = `${styles.providerSendProgressDot}${
                  state === "sent"
                    ? ` ${styles.providerSendProgressDotSent}`
                    : state === "current"
                      ? ` ${styles.providerSendProgressDotCurrent}`
                      : ""
                }${
                  canGoBack ? ` ${styles.providerSendProgressDotClickable}` : ""
                }${
                  index === 0
                    ? ` ${styles.providerSendProgressDotFirst}`
                    : index === steps.length - 1
                      ? ` ${styles.providerSendProgressDotLast}`
                      : ""
                }`;

                return (
                  <div
                    key={item.key}
                    className={styles.providerSendProgressItem}
                  >
                    {index > 0 ? (
                      <span
                        className={`${styles.providerSendProgressLine}${
                          lineDone
                            ? ` ${styles.providerSendProgressLineDone}`
                            : ""
                        }`}
                        aria-hidden="true"
                      />
                    ) : null}
                    {canGoBack ? (
                      <button
                        type="button"
                        className={dotClass}
                        data-tooltip={label}
                        aria-label={`Go back to ${label}`}
                        disabled={pending}
                        onClick={() => goToStep(index)}
                      />
                    ) : (
                      <span
                        className={dotClass}
                        data-tooltip={label}
                        aria-label={isSent ? `${label} (sent)` : label}
                      >
                        {isSent ? <SendIcon /> : null}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            <dl className={styles.providerSendMeta}>
              <div>
                <dt>To</dt>
                <dd>
                  <Mono>{PROVIDER_SEND_TEST_TO}</Mono>
                  <span className={styles.providerSendTestNote}>
                    {" "}
                    (test inbox — real provider emails disabled)
                  </span>
                </dd>
              </div>
              <div>
                <dt>Subject</dt>
                <dd>
                  <input
                    type="text"
                    className={styles.providerSendSubject}
                    value={subject}
                    onChange={(event) => setSubject(event.target.value)}
                    disabled={pending}
                    aria-label="Subject"
                  />
                </dd>
              </div>
            </dl>

            <label className={styles.providerSendBodyLabel} htmlFor={bodyId}>
              Message
            </label>
            <textarea
              id={bodyId}
              className={styles.providerSendPreview}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              disabled={pending}
              rows={14}
              spellCheck
            />

            <div className={styles.providerSendFooter}>
              <div
                className={`${styles.viewToggle} ${styles.providerSendLangToggle}`}
                role="group"
                aria-label="Message language"
              >
                <button
                  type="button"
                  className={`${styles.viewToggleButton}${
                    locale === "es" ? ` ${styles.viewToggleButtonActive}` : ""
                  }`}
                  aria-pressed={locale === "es"}
                  disabled={pending}
                  onClick={() => changeLocale("es")}
                >
                  ES
                </button>
                <button
                  type="button"
                  className={`${styles.viewToggleButton}${
                    locale === "en" ? ` ${styles.viewToggleButtonActive}` : ""
                  }`}
                  aria-pressed={locale === "en"}
                  disabled={pending}
                  onClick={() => changeLocale("en")}
                >
                  EN
                </button>
              </div>
              <div className={styles.formActions}>
                <Button
                  type="button"
                  disabled={pending}
                  onClick={() => advance("skipped")}
                >
                  Skip
                </Button>
                <Button
                  type="button"
                  disabled={pending}
                  onClick={() => advance("sent")}
                >
                  <span className={styles.providerSendButtonLabel}>
                    <SendIcon />
                    Send
                  </span>
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
