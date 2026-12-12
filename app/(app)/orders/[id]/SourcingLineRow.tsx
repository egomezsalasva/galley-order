"use client";

import { useState } from "react";
import type { IncomingOrderLine, Supplier } from "@/lib/types";
import styles from "../orders.module.css";
import { ClientMessageLine } from "./ClientMessageLine";
import { PickProviderModal } from "./PickProviderModal";

export function SourcingLineRow({
  orderId,
  lineIndex,
  line,
  catalogSuppliers,
  categoryPath = null,
}: {
  orderId: string;
  lineIndex: number;
  line: IncomingOrderLine;
  catalogSuppliers: Supplier[];
  categoryPath?: string | null;
}) {
  const [pickingProvider, setPickingProvider] = useState(false);
  const providerLabel = line.supplierName?.trim() || line.supplierId;
  const categoryLabel =
    categoryPath?.trim() || line.categoryName?.trim() || null;

  return (
    <li className={styles.lineItem}>
      <div className={styles.lineBody}>
        <div className={styles.lineName}>
          <ClientMessageLine text={line.raw} prominent />
        </div>
        {categoryLabel ? (
          <p className={styles.lineCategory}>{categoryLabel}</p>
        ) : null}
      </div>

      <div className={styles.unmatchedActions}>
        {providerLabel ? (
          <button
            type="button"
            className={`${styles.supplierPick} ${styles.supplierPickSelected} ${styles.supplierPickInline}`}
            onClick={() => setPickingProvider(true)}
            title="Change provider"
          >
            <span className={styles.supplierPickName}>{providerLabel}</span>
          </button>
        ) : (
          <button
            type="button"
            className={styles.pickProviderButton}
            onClick={() => setPickingProvider(true)}
          >
            Pick provider
          </button>
        )}
      </div>

      <PickProviderModal
        open={pickingProvider}
        onClose={() => setPickingProvider(false)}
        orderId={orderId}
        lineIndex={lineIndex}
        lineLabel={line.raw}
        catalogSuppliers={catalogSuppliers}
      />
    </li>
  );
}
