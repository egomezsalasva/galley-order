import type { IncomingOrderLine, OrderInvoice } from "./types";

export type OrderInvoiceProgress = {
  have: number;
  needed: number;
  complete: boolean;
};

export function uniqueSupplierCount(lines: IncomingOrderLine[]): number {
  const ids = new Set(
    lines
      .map((line) => line.supplierId)
      .filter((id): id is string => Boolean(id)),
  );
  return ids.size;
}

/** Supplier invoices needed + at least 1 client invoice. */
export function orderInvoiceProgress(
  lines: IncomingOrderLine[],
  invoices:
    | Pick<OrderInvoice, "kind">[]
    | {
        supplier: number;
        client: number;
      },
): OrderInvoiceProgress {
  const supplierNeeded = uniqueSupplierCount(lines);
  const clientNeeded = 1;
  const needed = supplierNeeded + clientNeeded;

  const supplierHave = Array.isArray(invoices)
    ? invoices.filter((row) => row.kind === "supplier").length
    : invoices.supplier;
  const clientHave = Array.isArray(invoices)
    ? invoices.filter((row) => row.kind === "client").length
    : invoices.client;

  const have =
    Math.min(supplierHave, supplierNeeded) + Math.min(clientHave, clientNeeded);

  return {
    have,
    needed,
    complete: have >= needed,
  };
}
