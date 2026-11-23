"use client";

import Link from "next/link";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Mono } from "@/components/ui";
import { formatEuroPrice } from "@/lib/format";
import { sortProvidersByPrice } from "@/lib/order-line-providers";
import type { IncomingOrderLine, ProductProvider } from "@/lib/types";
import { UpdatePriceModal } from "@/app/products/[id]/UpdatePriceModal";
import { setOrderLineProvider } from "../actions";
import styles from "../orders.module.css";
import { ClientMessageLine } from "./ClientMessageLine";

function ProviderPickButton({
  provider,
  selected,
}: {
  provider: ProductProvider;
  selected: boolean;
}) {
  const { pending } = useFormStatus();
  const label = provider.providerName?.trim() || provider.providerId;

  return (
    <button
      type="submit"
      name="providerId"
      value={provider.providerId}
      disabled={pending || selected}
      className={`${styles.providerPick}${
        selected ? ` ${styles.providerPickSelected}` : ""
      }`}
      aria-pressed={selected}
      title={selected ? `Selected: ${label}` : `Use ${label}`}
    >
      <span className={styles.providerPickName}>{label}</span>
      <Mono>{formatEuroPrice(provider.purchasePrice)}</Mono>
    </button>
  );
}

export function MatchedLineRow({
  orderId,
  lineIndex,
  line,
  providers,
}: {
  orderId: string;
  lineIndex: number;
  line: IncomingOrderLine;
  providers: ProductProvider[];
}) {
  const sorted = sortProvidersByPrice(providers);
  const selected = sorted.find((p) => p.providerId === line.providerId);
  const [recordOpen, setRecordOpen] = useState(false);

  return (
    <li className={styles.lineItem}>
      <span className={styles.lineQty}>
        <Mono>×{line.quantity ?? 1}</Mono>
      </span>

      <div className={styles.lineBody}>
        <div className={styles.lineName}>
          {line.productId ? (
            <Link
              href={`/products/${line.productId}`}
              className={styles.orderLink}
            >
              {line.productName ?? line.query}
            </Link>
          ) : (
            (line.productName ?? line.query)
          )}
        </div>
        <ClientMessageLine text={line.raw} />
      </div>

      {selected && line.productId ? (
        <div className={styles.recordPriceCell}>
          <button
            type="button"
            className={styles.recordPriceButton}
            onClick={() => setRecordOpen(true)}
          >
            {line.purchaseRecordedAt ? "Update purchase" : "Record purchase"}
          </button>
          <UpdatePriceModal
            open={recordOpen}
            onClose={() => setRecordOpen(false)}
            productId={line.productId}
            providerId={selected.providerId}
            providerTitle={selected.providerName?.trim() || selected.providerId}
            purchasePrice={selected.purchasePrice}
            title={`Record purchase · ${
              selected.providerName?.trim() || selected.providerId
            }`}
            orderId={orderId}
            lineIndex={lineIndex}
          />
        </div>
      ) : (
        <div className={styles.recordPriceCell} aria-hidden="true" />
      )}

      {sorted.length > 0 ? (
        <div className={styles.providerPicks}>
          <span className={styles.providerPicksLabel}>
            Last buy (shopping list ref)
          </span>
          <form
            action={setOrderLineProvider}
            className={styles.providerPickList}
          >
            <input type="hidden" name="orderId" value={orderId} />
            <input type="hidden" name="lineIndex" value={lineIndex} />
            {sorted.map((provider) => (
              <ProviderPickButton
                key={provider.providerId}
                provider={provider}
                selected={line.providerId === provider.providerId}
              />
            ))}
          </form>
        </div>
      ) : (
        <p className={`${styles.providerPicks} ${styles.providerHint}`}>
          No providers linked yet
        </p>
      )}
    </li>
  );
}
