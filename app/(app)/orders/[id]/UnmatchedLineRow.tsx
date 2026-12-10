"use client";

import { useState } from "react";
import { Mono } from "@/components/ui";
import type { IncomingOrderLine, Supplier } from "@/lib/types";
import styles from "../orders.module.css";
import { AddProductFromOrderModal } from "./AddProductFromOrderModal";
import { ClientMessageLine } from "./ClientMessageLine";

export function UnmatchedLineRow({
  orderId,
  lineIndex,
  line,
  catalogSuppliers,
}: {
  orderId: string;
  lineIndex: number;
  line: IncomingOrderLine;
  catalogSuppliers: Supplier[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <li className={styles.lineItem}>
      <span className={styles.lineQty}>
        <Mono>×{line.quantity ?? 1}</Mono>
      </span>
      <div className={styles.lineBody}>
        <div className={styles.lineName}>{line.query}</div>
        <ClientMessageLine text={line.raw} />
      </div>

      <div className={styles.recordPriceCell} aria-hidden="true" />

      <div
        className={`${styles.supplierPicks} ${styles.supplierPicksCentered}`}
      >
        <button
          type="button"
          className={styles.addProductButton}
          title="Add this line as a catalog product"
          onClick={() => setOpen(true)}
        >
          Add product
        </button>
      </div>

      <AddProductFromOrderModal
        open={open}
        onClose={() => setOpen(false)}
        orderId={orderId}
        lineIndex={lineIndex}
        line={line}
        catalogSuppliers={catalogSuppliers}
      />
    </li>
  );
}
