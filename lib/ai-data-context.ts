import { getClients } from "./clients-store";
import { orderInvoiceProgress } from "./order-invoice-progress";
import {
  getAllInvoicesWithContext,
  getInvoiceKindCountsByOrderId,
} from "./order-invoices-store";
import { getOrders } from "./orders-store";
import { getProducts } from "./products-store";
import { getSuppliers } from "./suppliers-store";

const RECENT_ORDERS = 30;
const NAME_CAP = 80;
const UNPAID_CAP = 25;

/** Compact local snapshot for the AI system prompt (no raw messages / PDFs). */
export async function buildAiDataContext(): Promise<string> {
  const [orders, clients, products, suppliers, invoiceCounts, invoices] =
    await Promise.all([
      getOrders(),
      getClients(),
      getProducts(),
      getSuppliers(),
      getInvoiceKindCountsByOrderId(),
      getAllInvoicesWithContext(),
    ]);

  const clientName = new Map(clients.map((c) => [c.id, c.name]));

  const unmatchedOrders = orders.filter((o) =>
    o.lines.some((line) => !line.matched),
  );
  const missingInvoiceOrders = orders.filter((order) => {
    const counts = invoiceCounts.get(order.id) ?? {
      supplier: 0,
      client: 0,
      other: 0,
    };
    return !orderInvoiceProgress(order.lines, counts).complete;
  });
  const unpaid = invoices.filter((inv) => inv.kind === "client" && !inv.paidAt);

  const recent = orders.slice(0, RECENT_ORDERS).map((order) => {
    const matched = order.lines.filter((l) => l.matched).length;
    const counts = invoiceCounts.get(order.id) ?? {
      supplier: 0,
      client: 0,
      other: 0,
    };
    return {
      id: order.id,
      clientId: order.clientId,
      clientName: clientName.get(order.clientId) ?? "(unknown)",
      status: order.status,
      createdAt: order.createdAt,
      deliveryDueDate: order.deliveryDueDate,
      matchedLines: `${matched}/${order.lines.length}`,
      invoices: counts,
    };
  });

  const snapshot = {
    generatedAt: new Date().toISOString(),
    counts: {
      clients: clients.length,
      suppliers: suppliers.length,
      products: products.length,
      orders: orders.length,
      ordersWithUnmatchedLines: unmatchedOrders.length,
      ordersMissingInvoiceSet: missingInvoiceOrders.length,
      unpaidClientInvoices: unpaid.length,
    },
    recentOrders: recent,
    clients: clients.slice(0, NAME_CAP).map((c) => ({
      id: c.id,
      name: c.name,
      holdedId: c.holdedId,
      email: c.email,
      phone: c.phone,
      city: c.city,
    })),
    clientsTruncated: clients.length > NAME_CAP,
    suppliers: suppliers.slice(0, NAME_CAP).map((s) => ({
      id: s.id,
      name: s.name,
      holdedId: s.holdedId,
    })),
    suppliersTruncated: suppliers.length > NAME_CAP,
    products: products.slice(0, NAME_CAP).map((p) => ({
      id: p.id,
      name: p.name,
      holdedId: p.holdedId,
    })),
    productsTruncated: products.length > NAME_CAP,
    unpaidClientInvoices: unpaid.slice(0, UNPAID_CAP).map((inv) => ({
      id: inv.id,
      orderId: inv.orderId,
      clientName: inv.clientName,
      originalName: inv.originalName,
      uploadedAt: inv.uploadedAt,
    })),
    unpaidTruncated: unpaid.length > UNPAID_CAP,
  };

  return JSON.stringify(snapshot);
}
