"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Badge, Button } from "@/components/ui";
import { priceMargin } from "@/lib/format";
import {
  DEFAULT_MARGIN_PERCENT,
  formatMarginInput,
  formatStoredAmount,
  marginPercentFromPrices,
  parseAmount,
  sellingFromMargin,
} from "@/lib/price-calc";
import { pricesEqual } from "@/lib/product-pricing";
import {
  ProviderAutocomplete,
  type ProviderOption,
} from "../../orders/ProviderAutocomplete";
import { updateProductProviderPrice } from "../actions";
import styles from "../products.module.css";

type SellMode = "price" | "margin";

export type PriceModalProviderOption = ProviderOption & {
  purchasePrice: string;
  sellingPrice?: string | null;
};

function initialDraft(purchasePrice: string, sellingPrice?: string | null) {
  const purchase = parseAmount(purchasePrice) ?? 0;
  const existingSell = sellingPrice ? parseAmount(sellingPrice) : null;
  const selling =
    existingSell ?? sellingFromMargin(purchase, DEFAULT_MARGIN_PERCENT);
  const margin =
    existingSell != null
      ? (marginPercentFromPrices(purchase, existingSell) ??
        DEFAULT_MARGIN_PERCENT)
      : DEFAULT_MARGIN_PERCENT;
  return {
    purchase: formatStoredAmount(purchase),
    selling: formatStoredAmount(selling),
    margin: formatMarginInput(margin),
    mode: "margin" as SellMode,
  };
}

export function UpdatePriceModal({
  open,
  onClose,
  productId,
  providerId,
  providerTitle,
  purchasePrice,
  sellingPrice,
  title,
  orderId,
  lineIndex,
  providerOptions,
}: {
  open: boolean;
  onClose: () => void;
  productId: string;
  providerId: string;
  providerTitle: string;
  purchasePrice: string;
  /** When set, seeds selling/margin instead of default margin. */
  sellingPrice?: string | null;
  /** Defaults to "Update price · {provider}". */
  title?: string;
  /** When set with lineIndex, also snapshots purchase on that order line. */
  orderId?: string;
  lineIndex?: number;
  /** When set, show provider autocomplete (defaults to providerId). */
  providerOptions?: PriceModalProviderOption[];
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const [selectedProviderId, setSelectedProviderId] = useState(providerId);
  const [draft, setDraft] = useState(() =>
    initialDraft(purchasePrice, sellingPrice),
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    setSelectedProviderId(providerId);
    setDraft(initialDraft(purchasePrice, sellingPrice));
    setError(null);
  }, [open, purchasePrice, sellingPrice, providerId]);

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

  const preview = priceMargin(draft.purchase, draft.selling);
  const baselinePurchase =
    providerOptions?.find((row) => row.id === selectedProviderId)
      ?.purchasePrice ?? purchasePrice;
  const purchaseUnchanged = pricesEqual(draft.purchase, baselinePurchase);
  const sellingAmount = parseAmount(draft.selling);

  function setPurchase(value: string) {
    setDraft((prev) => {
      const purchase = parseAmount(value);
      if (purchase == null) {
        return { ...prev, purchase: value };
      }
      if (prev.mode === "margin") {
        const margin = parseAmount(prev.margin) ?? DEFAULT_MARGIN_PERCENT;
        return {
          ...prev,
          purchase: value,
          selling: formatStoredAmount(sellingFromMargin(purchase, margin)),
        };
      }
      return { ...prev, purchase: value };
    });
  }

  function setSelling(value: string) {
    setDraft((prev) => {
      const purchase = parseAmount(prev.purchase);
      const selling = parseAmount(value);
      if (purchase == null || selling == null) {
        return { ...prev, selling: value };
      }
      const margin = marginPercentFromPrices(purchase, selling);
      return {
        ...prev,
        selling: value,
        margin: margin == null ? prev.margin : formatMarginInput(margin),
      };
    });
  }

  function setMargin(value: string) {
    setDraft((prev) => {
      const purchase = parseAmount(prev.purchase);
      const margin = parseAmount(value);
      if (purchase == null || margin == null) {
        return { ...prev, margin: value };
      }
      return {
        ...prev,
        margin: value,
        selling: formatStoredAmount(sellingFromMargin(purchase, margin)),
      };
    });
  }

  function setMode(mode: SellMode) {
    setDraft((prev) => {
      if (mode === prev.mode) return prev;
      const purchase = parseAmount(prev.purchase);
      if (mode === "margin") {
        const selling = parseAmount(prev.selling);
        const margin =
          purchase != null && selling != null
            ? (marginPercentFromPrices(purchase, selling) ??
              DEFAULT_MARGIN_PERCENT)
            : DEFAULT_MARGIN_PERCENT;
        return {
          ...prev,
          mode,
          margin: formatMarginInput(margin),
          selling:
            purchase == null
              ? prev.selling
              : formatStoredAmount(sellingFromMargin(purchase, margin)),
        };
      }
      return { ...prev, mode };
    });
  }

  function onProviderChange(nextId: string) {
    setSelectedProviderId(nextId);
    const option = providerOptions?.find((row) => row.id === nextId);
    if (!option) return;
    setDraft(initialDraft(option.purchasePrice, option.sellingPrice));
  }

  function onSave() {
    setError(null);
    if (providerOptions && !selectedProviderId) {
      setError("Select a provider");
      return;
    }
    const formData = new FormData();
    formData.set("productId", productId);
    formData.set("providerId", selectedProviderId);
    formData.set("purchasePrice", draft.purchase);
    formData.set("sellingPrice", draft.selling);
    if (orderId != null && lineIndex != null) {
      formData.set("orderId", orderId);
      formData.set("lineIndex", String(lineIndex));
    }
    startTransition(async () => {
      const result = await updateProductProviderPrice(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onClose();
    });
  }

  const selectedOption =
    providerOptions?.find((row) => row.id === selectedProviderId) ?? null;
  const modalTitle =
    title ?? `Update price · ${selectedOption?.name ?? providerTitle}`;

  return (
    <div className={styles.modalBackdrop} onClick={onClose} role="presentation">
      <div
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.modalHeader}>
          <h2 id={titleId} className={styles.modalTitle}>
            {modalTitle}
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
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className={styles.priceForm}>
          {providerOptions && providerOptions.length > 0 ? (
            <label className={styles.priceField}>
              <span className={styles.priceFieldLabel}>Provider</span>
              <ProviderAutocomplete
                providers={providerOptions}
                value={selectedProviderId}
                onChange={onProviderChange}
                disabled={pending}
                inputClassName={styles.priceFieldInput}
              />
            </label>
          ) : null}

          <label className={styles.priceField}>
            <span className={styles.priceFieldLabelRow}>
              <span className={styles.priceFieldLabel}>Purchase price</span>
              {purchaseUnchanged ? (
                <span className={styles.priceFieldHint}>Same as before</span>
              ) : null}
            </span>
            <input
              className={styles.priceFieldInput}
              inputMode="decimal"
              value={draft.purchase}
              onChange={(event) => setPurchase(event.target.value)}
              disabled={pending}
            />
          </label>

          <div className={styles.priceModeField}>
            <span className={styles.priceFieldLabel}>
              {draft.mode === "margin" ? "Margin %" : "Selling price"}
            </span>
            <div className={styles.priceModeRow}>
              <div
                className={styles.priceModeToggle}
                role="group"
                aria-label="Selling input mode"
              >
                <button
                  type="button"
                  className={`${styles.priceModeButton}${
                    draft.mode === "margin"
                      ? ` ${styles.priceModeButtonActive}`
                      : ""
                  }`}
                  aria-pressed={draft.mode === "margin"}
                  disabled={pending}
                  onClick={() => setMode("margin")}
                >
                  Margin
                </button>
                <button
                  type="button"
                  className={`${styles.priceModeButton}${
                    draft.mode === "price"
                      ? ` ${styles.priceModeButtonActive}`
                      : ""
                  }`}
                  aria-pressed={draft.mode === "price"}
                  disabled={pending}
                  onClick={() => setMode("price")}
                >
                  Price
                </button>
              </div>
              {draft.mode === "margin" ? (
                <input
                  className={styles.priceFieldInput}
                  inputMode="decimal"
                  aria-label="Margin percent"
                  value={draft.margin}
                  onChange={(event) => setMargin(event.target.value)}
                  disabled={pending}
                />
              ) : (
                <input
                  className={styles.priceFieldInput}
                  inputMode="decimal"
                  aria-label="Selling price"
                  value={draft.selling}
                  onChange={(event) => setSelling(event.target.value)}
                  disabled={pending}
                />
              )}
            </div>
          </div>

          <div className={styles.priceFormPreview}>
            {draft.mode === "margin" ? (
              <div>
                <span className={styles.priceFieldLabel}>Selling price</span>
                <div className={styles.priceFormPreviewValue}>
                  {sellingAmount != null
                    ? formatStoredAmount(sellingAmount)
                    : "—"}
                </div>
              </div>
            ) : (
              <div>
                <span className={styles.priceFieldLabel}>Margin %</span>
                <div className={styles.priceFormPreviewValue}>
                  {draft.margin || "—"}
                </div>
              </div>
            )}
            <div>
              <span className={styles.priceFieldLabel}>Margin</span>
              <div>
                {preview ? (
                  <Badge tone={preview.tone}>{preview.label}</Badge>
                ) : (
                  <Badge tone="neutral">—</Badge>
                )}
              </div>
            </div>
          </div>

          {error ? <p className={styles.priceFormError}>{error}</p> : null}
        </div>

        <div className={styles.modalActions}>
          <Button type="button" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="button" onClick={onSave} disabled={pending}>
            {pending ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>
    </div>
  );
}
