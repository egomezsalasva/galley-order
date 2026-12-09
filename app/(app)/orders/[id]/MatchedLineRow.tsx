"use client";

import Link from "next/link";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Badge, EditIconButton, Mono } from "@/components/ui";
import { formatEuroPrice, priceMargin } from "@/lib/format";
import { sortProvidersByPrice } from "@/lib/order-line-providers";
import type { IncomingOrderLine, ProductProvider, Provider } from "@/lib/types";
import { UpdatePriceModal } from "../../products/[id]/UpdatePriceModal";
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
  catalogProviders,
}: {
  orderId: string;
  lineIndex: number;
  line: IncomingOrderLine;
  providers: ProductProvider[];
  catalogProviders: Provider[];
}) {
  const sorted = sortProvidersByPrice(providers);
  const selected = sorted.find((p) => p.providerId === line.providerId);
  const [recordOpen, setRecordOpen] = useState(false);
  const recorded = Boolean(line.purchaseRecordedAt);
  const pricesByProvider = new Map(
    sorted.map((provider) => [provider.providerId, provider]),
  );
  const providerOptions = (() => {
    const options = catalogProviders.map((provider) => {
      const linked = pricesByProvider.get(provider.id);
      return {
        id: provider.id,
        name: provider.name,
        purchasePrice: linked?.purchasePrice ?? "0",
        sellingPrice: linked?.sellingPrice ?? null,
      };
    });
    const seen = new Set(options.map((row) => row.id));
    for (const provider of sorted) {
      if (seen.has(provider.providerId)) continue;
      options.push({
        id: provider.providerId,
        name: provider.providerName?.trim() || provider.providerId,
        purchasePrice: provider.purchasePrice,
        sellingPrice: provider.sellingPrice,
      });
    }
    return options.sort((a, b) => a.name.localeCompare(b.name, "es"));
  })();
  const recordedMargin =
    recorded && line.purchasePrice
      ? priceMargin(line.purchasePrice, line.sellingPrice)
      : null;
  const modalProviderId = line.providerId ?? selected?.providerId ?? "";
  const modalProviderTitle =
    line.providerName?.trim() ||
    selected?.providerName?.trim() ||
    modalProviderId;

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

      {recorded && line.productId ? (
        <>
          <div className={styles.recordedPrices}>
            <div className={styles.recordedPricesInner}>
              {line.providerName?.trim() ? (
                <span className={styles.recordedProvider}>
                  {line.providerName.trim()}
                </span>
              ) : null}
              <div className={styles.recordedPriceGrid}>
                <div className={styles.recordedPriceCell}>
                  <span className={styles.recordedPriceLabel}>Purchase</span>
                  <span className={styles.recordedPriceValue}>
                    <Mono>
                      {line.purchasePrice
                        ? formatEuroPrice(line.purchasePrice)
                        : "—"}
                    </Mono>
                  </span>
                </div>
                <div className={styles.recordedPriceCell}>
                  <span className={styles.recordedPriceLabel}>Selling</span>
                  <span className={styles.recordedPriceValue}>
                    <Mono>
                      {line.sellingPrice
                        ? formatEuroPrice(line.sellingPrice)
                        : "—"}
                    </Mono>
                  </span>
                </div>
                <div className={styles.recordedPriceCell}>
                  <span className={styles.recordedPriceLabel}>Margin</span>
                  <span className={styles.recordedPriceValue}>
                    {recordedMargin ? (
                      <Badge tone={recordedMargin.tone}>
                        {recordedMargin.label}
                      </Badge>
                    ) : (
                      <Badge tone="neutral">—</Badge>
                    )}
                  </span>
                </div>
              </div>
            </div>
            <UpdatePriceModal
              open={recordOpen}
              onClose={() => setRecordOpen(false)}
              productId={line.productId}
              providerId={modalProviderId}
              providerTitle={modalProviderTitle}
              purchasePrice={line.purchasePrice ?? "0"}
              sellingPrice={line.sellingPrice}
              title="Update purchase"
              orderId={orderId}
              lineIndex={lineIndex}
              providerOptions={providerOptions}
            />
          </div>
          <div className={styles.recordedEditCell}>
            <EditIconButton
              label="Edit purchase"
              onClick={() => setRecordOpen(true)}
            />
          </div>
        </>
      ) : (
        <>
          {selected && line.productId ? (
            <div className={styles.recordPriceCell}>
              <button
                type="button"
                className={styles.recordPriceButton}
                onClick={() => setRecordOpen(true)}
              >
                Record purchase
              </button>
              <UpdatePriceModal
                open={recordOpen}
                onClose={() => setRecordOpen(false)}
                productId={line.productId}
                providerId={selected.providerId}
                providerTitle={
                  selected.providerName?.trim() || selected.providerId
                }
                purchasePrice={selected.purchasePrice}
                sellingPrice={selected.sellingPrice}
                title="Record purchase"
                orderId={orderId}
                lineIndex={lineIndex}
                providerOptions={providerOptions}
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
        </>
      )}
    </li>
  );
}
