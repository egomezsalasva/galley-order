import type { IncomingOrderLine, OrderInvoice } from "./types";

export type OrderInvoiceProgress = {
  have: number;
  needed: number;
  complete: boolean;
};

export function uniqueProviderCount(lines: IncomingOrderLine[]): number {
  const ids = new Set(
    lines
      .map((line) => line.providerId)
      .filter((id): id is string => Boolean(id)),
  );
  return ids.size;
}

/** Provider invoices needed + at least 1 client invoice. */
export function orderInvoiceProgress(
  lines: IncomingOrderLine[],
  invoices:
    | Pick<OrderInvoice, "kind">[]
    | {
        provider: number;
        client: number;
      },
): OrderInvoiceProgress {
  const providerNeeded = uniqueProviderCount(lines);
  const clientNeeded = 1;
  const needed = providerNeeded + clientNeeded;

  const providerHave = Array.isArray(invoices)
    ? invoices.filter((row) => row.kind === "provider").length
    : invoices.provider;
  const clientHave = Array.isArray(invoices)
    ? invoices.filter((row) => row.kind === "client").length
    : invoices.client;

  const have =
    Math.min(providerHave, providerNeeded) + Math.min(clientHave, clientNeeded);

  return {
    have,
    needed,
    complete: have >= needed,
  };
}
