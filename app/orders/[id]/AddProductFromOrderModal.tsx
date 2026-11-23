"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Badge, Button, Mono } from "@/components/ui";
import { priceMargin } from "@/lib/format";
import {
  DEFAULT_MARGIN_PERCENT,
  formatMarginInput,
  formatStoredAmount,
  marginPercentFromPrices,
  parseAmount,
  sellingFromMargin,
} from "@/lib/price-calc";
import type { IncomingOrderLine, Provider } from "@/lib/types";
import productStyles from "@/app/products/products.module.css";
import { addProductFromOrderLine } from "../actions";
import styles from "../orders.module.css";

type SellMode = "price" | "margin";
type ProviderMode = "existing" | "new";

function initialPriceDraft() {
  return {
    purchase: "",
    selling: "",
    margin: formatMarginInput(DEFAULT_MARGIN_PERCENT),
    mode: "margin" as SellMode,
  };
}

export function AddProductFromOrderModal({
  open,
  onClose,
  orderId,
  lineIndex,
  line,
  catalogProviders,
}: {
  open: boolean;
  onClose: () => void;
  orderId: string;
  lineIndex: number;
  line: IncomingOrderLine;
  catalogProviders: Provider[];
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const defaultName = line.query.trim() || line.raw.trim();
  const [name, setName] = useState(defaultName);
  const [description, setDescription] = useState("");
  const [providerMode, setProviderMode] = useState<ProviderMode>(
    catalogProviders.length > 0 ? "existing" : "new",
  );
  const [providerId, setProviderId] = useState(catalogProviders[0]?.id ?? "");
  const [newProviderName, setNewProviderName] = useState("");
  const [draft, setDraft] = useState(initialPriceDraft);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    setName(defaultName);
    setDescription("");
    setProviderMode(catalogProviders.length > 0 ? "existing" : "new");
    setProviderId(catalogProviders[0]?.id ?? "");
    setNewProviderName("");
    setDraft(initialPriceDraft());
    setError(null);
  }, [open, defaultName, catalogProviders]);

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

  function onSave() {
    setError(null);
    const formData = new FormData();
    formData.set("orderId", orderId);
    formData.set("lineIndex", String(lineIndex));
    formData.set("name", name);
    formData.set("description", description);
    formData.set("providerMode", providerMode);
    formData.set("providerId", providerId);
    formData.set("newProviderName", newProviderName);
    formData.set("purchasePrice", draft.purchase);
    formData.set("sellingPrice", draft.selling);
    startTransition(async () => {
      const result = await addProductFromOrderLine(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onClose();
    });
  }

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
            Add product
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

        <p className={styles.modalHint}>
          From order line: <Mono>{line.raw}</Mono>
        </p>

        <div className={styles.form}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Name</span>
            <input
              className={styles.fieldSelect}
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={pending}
            />
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Description</span>
            <textarea
              className={styles.fieldTextareaShort}
              rows={2}
              placeholder="Optional"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              disabled={pending}
            />
          </label>

          <div className={styles.field}>
            <span className={styles.fieldLabel}>Provider</span>
            <div
              className={productStyles.priceModeToggle}
              role="group"
              aria-label="Provider mode"
            >
              <button
                type="button"
                className={`${productStyles.priceModeButton}${
                  providerMode === "existing"
                    ? ` ${productStyles.priceModeButtonActive}`
                    : ""
                }`}
                aria-pressed={providerMode === "existing"}
                disabled={pending || catalogProviders.length === 0}
                onClick={() => setProviderMode("existing")}
              >
                Existing
              </button>
              <button
                type="button"
                className={`${productStyles.priceModeButton}${
                  providerMode === "new"
                    ? ` ${productStyles.priceModeButtonActive}`
                    : ""
                }`}
                aria-pressed={providerMode === "new"}
                disabled={pending}
                onClick={() => setProviderMode("new")}
              >
                New
              </button>
            </div>
            {providerMode === "existing" ? (
              <select
                className={styles.fieldSelect}
                value={providerId}
                onChange={(event) => setProviderId(event.target.value)}
                disabled={pending || catalogProviders.length === 0}
              >
                {catalogProviders.length === 0 ? (
                  <option value="">No providers yet</option>
                ) : (
                  catalogProviders.map((provider) => (
                    <option key={provider.id} value={provider.id}>
                      {provider.name}
                    </option>
                  ))
                )}
              </select>
            ) : (
              <input
                className={styles.fieldSelect}
                placeholder="Provider name"
                value={newProviderName}
                onChange={(event) => setNewProviderName(event.target.value)}
                disabled={pending}
              />
            )}
          </div>

          <div className={productStyles.priceForm}>
            <label className={productStyles.priceField}>
              <span className={productStyles.priceFieldLabel}>
                Purchase price
              </span>
              <input
                className={productStyles.priceFieldInput}
                inputMode="decimal"
                value={draft.purchase}
                onChange={(event) => setPurchase(event.target.value)}
                disabled={pending}
              />
            </label>

            <div className={productStyles.priceModeField}>
              <span className={productStyles.priceFieldLabel}>
                {draft.mode === "margin" ? "Margin %" : "Selling price"}
              </span>
              <div className={productStyles.priceModeRow}>
                <div
                  className={productStyles.priceModeToggle}
                  role="group"
                  aria-label="Selling input mode"
                >
                  <button
                    type="button"
                    className={`${productStyles.priceModeButton}${
                      draft.mode === "margin"
                        ? ` ${productStyles.priceModeButtonActive}`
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
                    className={`${productStyles.priceModeButton}${
                      draft.mode === "price"
                        ? ` ${productStyles.priceModeButtonActive}`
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
                    className={productStyles.priceFieldInput}
                    inputMode="decimal"
                    aria-label="Margin percent"
                    value={draft.margin}
                    onChange={(event) => setMargin(event.target.value)}
                    disabled={pending}
                  />
                ) : (
                  <input
                    className={productStyles.priceFieldInput}
                    inputMode="decimal"
                    aria-label="Selling price"
                    value={draft.selling}
                    onChange={(event) => setSelling(event.target.value)}
                    disabled={pending}
                  />
                )}
              </div>
            </div>

            <div className={productStyles.priceFormPreview}>
              {draft.mode === "margin" ? (
                <div>
                  <span className={productStyles.priceFieldLabel}>
                    Selling price
                  </span>
                  <div className={productStyles.priceFormPreviewValue}>
                    {sellingAmount != null
                      ? formatStoredAmount(sellingAmount)
                      : "—"}
                  </div>
                </div>
              ) : (
                <div>
                  <span className={productStyles.priceFieldLabel}>
                    Margin %
                  </span>
                  <div className={productStyles.priceFormPreviewValue}>
                    {draft.margin || "—"}
                  </div>
                </div>
              )}
              <div>
                <span className={productStyles.priceFieldLabel}>Margin</span>
                <div>
                  {preview ? (
                    <Badge tone={preview.tone}>{preview.label}</Badge>
                  ) : (
                    <Badge tone="neutral">—</Badge>
                  )}
                </div>
              </div>
            </div>
          </div>

          {error ? (
            <p className={productStyles.priceFormError}>{error}</p>
          ) : null}

          <div className={styles.formActions}>
            <Button type="button" onClick={onClose} disabled={pending}>
              Cancel
            </Button>
            <Button type="button" onClick={onSave} disabled={pending}>
              {pending ? "Saving…" : "Save product"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
