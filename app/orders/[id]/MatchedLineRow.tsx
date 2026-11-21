"use client";

import { useFormStatus } from "react-dom";
import { Mono } from "@/components/ui";
import { formatEuroPrice } from "@/lib/format";
import { sortProvidersByPrice } from "@/lib/order-line-providers";
import type { IncomingOrderLine, ProductProvider } from "@/lib/types";
import { setOrderLineProvider } from "../actions";
import styles from "../orders.module.css";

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

  return (
    <li className={styles.lineItem}>
      <span className={styles.lineQty}>
        {line.quantity != null ? (
          <Mono>×{line.quantity}</Mono>
        ) : (
          <Mono>—</Mono>
        )}
      </span>

      <div className={styles.lineBody}>
        <div className={styles.lineName}>
          {line.productName ?? line.query}
        </div>
        <div className={styles.lineRaw}>{line.raw}</div>
      </div>

      {sorted.length > 0 ? (
        <form action={setOrderLineProvider} className={styles.providerPicks}>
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
      ) : (
        <p className={`${styles.providerPicks} ${styles.providerHint}`}>
          No providers linked yet
        </p>
      )}
    </li>
  );
}
