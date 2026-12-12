"use client";

import { useState } from "react";
import { Mono } from "@/components/ui";
import type { IncomingOrderLine, Product, Supplier } from "@/lib/types";
import styles from "../orders.module.css";
import { ClientMessageLine } from "./ClientMessageLine";
import { PickProviderModal } from "./PickProviderModal";
import { SearchProductModal } from "./SearchProductModal";

export function UnmatchedLineRow({
  orderId,
  lineIndex,
  line,
  catalogSuppliers,
  products,
}: {
  orderId: string;
  lineIndex: number;
  line: IncomingOrderLine;
  catalogSuppliers: Supplier[];
  products: Product[];
}) {
  const [pickingProvider, setPickingProvider] = useState(false);
  const [searchingProduct, setSearchingProduct] = useState(false);
  const providerLabel = line.supplierName?.trim() || line.supplierId;

  return (
    <li className={styles.lineItem}>
      <span className={styles.lineQty}>
        <Mono>×{line.quantity ?? 1}</Mono>
      </span>
      <div className={styles.lineBody}>
        <div className={styles.lineName}>
          <ClientMessageLine text={line.raw} prominent />
        </div>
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
        <button
          type="button"
          className={styles.searchProductButton}
          aria-label="Search product"
          title="Search product"
          onClick={() => setSearchingProduct(true)}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3-3" />
          </svg>
        </button>
      </div>

      <PickProviderModal
        open={pickingProvider}
        onClose={() => setPickingProvider(false)}
        orderId={orderId}
        lineIndex={lineIndex}
        lineLabel={line.raw}
        catalogSuppliers={catalogSuppliers}
      />
      <SearchProductModal
        open={searchingProduct}
        onClose={() => setSearchingProduct(false)}
        orderId={orderId}
        lineIndex={lineIndex}
        lineLabel={line.raw}
        products={products}
      />
    </li>
  );
}
