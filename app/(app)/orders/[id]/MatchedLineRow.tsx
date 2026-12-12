"use client";

import Link from "next/link";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Badge, EditIconButton, Mono } from "@/components/ui";
import { formatEuroPrice, priceMargin } from "@/lib/format";
import { sortSuppliersByPrice } from "@/lib/order-line-suppliers";
import type { IncomingOrderLine, ProductSupplier, Supplier } from "@/lib/types";
import { UpdatePriceModal } from "../../products/[id]/UpdatePriceModal";
import { setOrderLineSupplier } from "../actions";
import styles from "../orders.module.css";
import { ClientMessageLine } from "./ClientMessageLine";

function SupplierPickButton({
  supplier,
  selected,
}: {
  supplier: ProductSupplier;
  selected: boolean;
}) {
  const { pending } = useFormStatus();
  const label = supplier.supplierName?.trim() || supplier.supplierId;

  return (
    <button
      type="submit"
      name="supplierId"
      value={supplier.supplierId}
      disabled={pending || selected}
      className={`${styles.supplierPick}${
        selected ? ` ${styles.supplierPickSelected}` : ""
      }`}
      aria-pressed={selected}
      title={selected ? `Selected: ${label}` : `Use ${label}`}
    >
      <span className={styles.supplierPickName}>{label}</span>
      <Mono>{formatEuroPrice(supplier.purchasePrice)}</Mono>
    </button>
  );
}

export function MatchedLineRow({
  orderId,
  lineIndex,
  line,
  suppliers,
  catalogSuppliers,
  mode = "sourcing",
}: {
  orderId: string;
  lineIndex: number;
  line: IncomingOrderLine;
  suppliers: ProductSupplier[];
  catalogSuppliers: Supplier[];
  mode?: "sourcing" | "billing";
}) {
  const sorted = sortSuppliersByPrice(suppliers);
  const selected = sorted.find((p) => p.supplierId === line.supplierId);
  const [recordOpen, setRecordOpen] = useState(false);
  const recorded = Boolean(line.purchaseRecordedAt);
  const pricesBySupplier = new Map(
    sorted.map((supplier) => [supplier.supplierId, supplier]),
  );
  const supplierOptions = (() => {
    const options = catalogSuppliers.map((supplier) => {
      const linked = pricesBySupplier.get(supplier.id);
      return {
        id: supplier.id,
        name: supplier.name,
        purchasePrice: linked?.purchasePrice ?? "0",
        sellingPrice: linked?.sellingPrice ?? null,
      };
    });
    const seen = new Set(options.map((row) => row.id));
    for (const supplier of sorted) {
      if (seen.has(supplier.supplierId)) continue;
      options.push({
        id: supplier.supplierId,
        name: supplier.supplierName?.trim() || supplier.supplierId,
        purchasePrice: supplier.purchasePrice,
        sellingPrice: supplier.sellingPrice,
      });
    }
    return options.sort((a, b) => a.name.localeCompare(b.name, "es"));
  })();
  const recordedMargin =
    recorded && line.purchasePrice
      ? priceMargin(line.purchasePrice, line.sellingPrice)
      : null;
  const modalSupplierId = line.supplierId ?? selected?.supplierId ?? "";
  const modalSupplierTitle =
    line.supplierName?.trim() ||
    selected?.supplierName?.trim() ||
    modalSupplierId;
  const plannedSupplierLabel =
    line.supplierName?.trim() ||
    selected?.supplierName?.trim() ||
    (line.supplierId ? line.supplierId : null);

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
        {mode === "billing" && plannedSupplierLabel ? (
          <p className={styles.plannedSupplier}>
            Shopping list: {plannedSupplierLabel}
          </p>
        ) : null}
      </div>

      {mode === "sourcing" ? (
        sorted.length > 0 ? (
          <div className={styles.supplierPicks}>
            <span className={styles.supplierPicksLabel}>
              Last buy (shopping list ref)
            </span>
            <form
              action={setOrderLineSupplier}
              className={styles.supplierPickList}
            >
              <input type="hidden" name="orderId" value={orderId} />
              <input type="hidden" name="lineIndex" value={lineIndex} />
              {sorted.map((supplier) => (
                <SupplierPickButton
                  key={supplier.supplierId}
                  supplier={supplier}
                  selected={line.supplierId === supplier.supplierId}
                />
              ))}
            </form>
          </div>
        ) : (
          <p className={`${styles.supplierPicks} ${styles.supplierHint}`}>
            No suppliers linked yet
          </p>
        )
      ) : recorded && line.productId ? (
        <>
          <div className={styles.recordedPrices}>
            <div className={styles.recordedPricesInner}>
              {line.supplierName?.trim() ? (
                <span className={styles.recordedSupplier}>
                  {line.supplierName.trim()}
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
              supplierId={modalSupplierId}
              supplierTitle={modalSupplierTitle}
              purchasePrice={line.purchasePrice ?? "0"}
              sellingPrice={line.sellingPrice}
              title="Update purchase"
              orderId={orderId}
              lineIndex={lineIndex}
              supplierOptions={supplierOptions}
            />
          </div>
          <div className={styles.recordedEditCell}>
            <EditIconButton
              label="Edit purchase"
              onClick={() => setRecordOpen(true)}
            />
          </div>
        </>
      ) : line.productId && (selected || supplierOptions.length > 0) ? (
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
            supplierId={modalSupplierId || supplierOptions[0]?.id || ""}
            supplierTitle={
              modalSupplierTitle || supplierOptions[0]?.name || "Supplier"
            }
            purchasePrice={
              selected?.purchasePrice ??
              supplierOptions[0]?.purchasePrice ??
              "0"
            }
            sellingPrice={
              selected?.sellingPrice ?? supplierOptions[0]?.sellingPrice ?? null
            }
            title="Record purchase"
            orderId={orderId}
            lineIndex={lineIndex}
            supplierOptions={supplierOptions}
          />
        </div>
      ) : (
        <div className={styles.recordPriceCell} aria-hidden="true" />
      )}
    </li>
  );
}
