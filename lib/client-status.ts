import type { IncomingOrder } from "./types";

export type ClientPendingOrder = {
  id: string;
};

/** Pending / unmatched orders keyed by client id. */
export function buildPendingOrdersByClientId(
  orders: IncomingOrder[],
): Map<string, ClientPendingOrder[]> {
  const byClient = new Map<string, ClientPendingOrder[]>();

  for (const order of orders) {
    const isPending =
      order.status === "pending" || order.lines.some((line) => !line.matched);
    if (!isPending) continue;

    const list = byClient.get(order.clientId) ?? [];
    list.push({ id: order.id });
    byClient.set(order.clientId, list);
  }

  return byClient;
}
