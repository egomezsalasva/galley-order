import { getClients } from "./clients-store";
import { orderInvoiceProgress } from "./order-invoice-progress";
import {
  getAllInvoicesWithContext,
  getInvoiceKindCountsByOrderId,
} from "./order-invoices-store";
import { getOrders } from "./orders-store";
import { listDuplicateGroups } from "./product-duplicates";
import { getProductSuppliers } from "./product-suppliers-store";
import { getProducts } from "./products-store";
import { getSuppliers } from "./suppliers-store";

const RECENT_ORDERS = 30;
const NAME_CAP = 80;
const UNPAID_CAP = 25;
const RECENT_INVOICES = 40;
const DUP_GROUPS_CAP = 100;

export type AiSnapshotClient = {
  id: string;
  name: string;
  holdedId: string | null;
  email: string | null;
  phone: string | null;
  city: string | null;
};

export type AiSnapshotInvoice = {
  id: string;
  orderId: string;
  clientName: string;
  originalName: string;
  uploadedAt: string;
  kind: string;
  paidAt: string | null;
};

export type AiSnapshotProductSupplier = {
  supplierId: string;
  supplierName: string | null;
  purchasePrice: string;
  sellingPrice: string | null;
};

export type AiSnapshotProduct = {
  id: string;
  name: string;
  description: string | null;
  holdedId: string | null;
  suppliers: AiSnapshotProductSupplier[];
};

export type AiDataSnapshot = {
  generatedAt: string;
  counts: {
    clients: number;
    suppliers: number;
    products: number;
    orders: number;
    ordersWithUnmatchedLines: number;
    ordersMissingInvoiceSet: number;
    unpaidClientInvoices: number;
    productDuplicateGroups: number;
  };
  /** Precomputed near-duplicate product groups (same logic as overview). */
  productDuplicateGroups: Array<{
    members: Array<{ id: string; name: string }>;
  }>;
  productDuplicateGroupsTruncated: boolean;
  recentOrders: Array<{
    id: string;
    clientId: string;
    clientName: string;
    status: string;
    createdAt: string;
    deliveryDueDate: string | null;
    matchedLines: string;
    invoices: { supplier: number; client: number; other: number };
  }>;
  clients: AiSnapshotClient[];
  clientsTruncated: boolean;
  suppliers: Array<{ id: string; name: string; holdedId: string | null }>;
  suppliersTruncated: boolean;
  products: AiSnapshotProduct[];
  productsTruncated: boolean;
  unpaidClientInvoices: AiSnapshotInvoice[];
  unpaidTruncated: boolean;
  recentInvoices: AiSnapshotInvoice[];
  recentInvoicesTruncated: boolean;
};

/** Structured snapshot used for prompts and entity-link extraction. */
export async function buildAiDataSnapshot(): Promise<AiDataSnapshot> {
  const [
    orders,
    clients,
    products,
    suppliers,
    productSuppliers,
    invoiceCounts,
    invoices,
  ] = await Promise.all([
    getOrders(),
    getClients(),
    getProducts(),
    getSuppliers(),
    getProductSuppliers(),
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

  const productById = new Map(products.map((p) => [p.id, p]));
  const duplicateIdGroups = listDuplicateGroups(products);
  const productDuplicateGroups = duplicateIdGroups
    .slice(0, DUP_GROUPS_CAP)
    .map((memberIds) => ({
      members: memberIds.map((id) => ({
        id,
        name: productById.get(id)?.name ?? id,
      })),
    }));

  const suppliersByProduct = new Map<string, AiSnapshotProductSupplier[]>();
  for (const row of productSuppliers) {
    const list = suppliersByProduct.get(row.productId) ?? [];
    list.push({
      supplierId: row.supplierId,
      supplierName: row.supplierName,
      purchasePrice: row.purchasePrice,
      sellingPrice: row.sellingPrice,
    });
    suppliersByProduct.set(row.productId, list);
  }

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

  const mapInvoice = (inv: (typeof invoices)[number]): AiSnapshotInvoice => ({
    id: inv.id,
    orderId: inv.orderId,
    clientName: inv.clientName,
    originalName: inv.originalName,
    uploadedAt: inv.uploadedAt,
    kind: inv.kind,
    paidAt: inv.paidAt,
  });

  return {
    generatedAt: new Date().toISOString(),
    counts: {
      clients: clients.length,
      suppliers: suppliers.length,
      products: products.length,
      orders: orders.length,
      ordersWithUnmatchedLines: unmatchedOrders.length,
      ordersMissingInvoiceSet: missingInvoiceOrders.length,
      unpaidClientInvoices: unpaid.length,
      productDuplicateGroups: duplicateIdGroups.length,
    },
    productDuplicateGroups,
    productDuplicateGroupsTruncated: duplicateIdGroups.length > DUP_GROUPS_CAP,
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
    products: products.map(
      (p): AiSnapshotProduct => ({
        id: p.id,
        name: p.name,
        description: p.description,
        holdedId: p.holdedId,
        suppliers: suppliersByProduct.get(p.id) ?? [],
      }),
    ),
    productsTruncated: false,
    unpaidClientInvoices: unpaid.slice(0, UNPAID_CAP).map(mapInvoice),
    unpaidTruncated: unpaid.length > UNPAID_CAP,
    recentInvoices: invoices.slice(0, RECENT_INVOICES).map(mapInvoice),
    recentInvoicesTruncated: invoices.length > RECENT_INVOICES,
  };
}

/** Compact local snapshot JSON for the AI system prompt. */
export async function buildAiDataContext(): Promise<string> {
  return JSON.stringify(await buildAiDataSnapshot());
}
