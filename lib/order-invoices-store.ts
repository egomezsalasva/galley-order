import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "./db";
import { clients, orderInvoices, orders } from "./db/schema";
import type { OrderInvoice, OrderInvoiceKind } from "./types";

export type OrderInvoiceWithContext = OrderInvoice & {
  clientId: string;
  clientName: string;
};

export function newOrderInvoiceId(): string {
  return `inv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function getInvoicesForOrder(
  orderId: string,
): Promise<OrderInvoice[]> {
  const db = getDb();
  return db
    .select()
    .from(orderInvoices)
    .where(eq(orderInvoices.orderId, orderId))
    .orderBy(asc(orderInvoices.uploadedAt));
}

/** Lightweight counts for list views: orderId → invoices by kind. */
export async function getInvoiceKindCountsByOrderId(): Promise<
  Map<string, { supplier: number; client: number; other: number }>
> {
  const db = getDb();
  const rows = await db
    .select({
      orderId: orderInvoices.orderId,
      kind: orderInvoices.kind,
    })
    .from(orderInvoices);

  const byOrder = new Map<
    string,
    { supplier: number; client: number; other: number }
  >();

  for (const row of rows) {
    const current = byOrder.get(row.orderId) ?? {
      supplier: 0,
      client: 0,
      other: 0,
    };
    if (row.kind === "supplier") current.supplier += 1;
    else if (row.kind === "client") current.client += 1;
    else current.other += 1;
    byOrder.set(row.orderId, current);
  }

  return byOrder;
}

export async function getAllInvoicesWithContext(): Promise<
  OrderInvoiceWithContext[]
> {
  const db = getDb();
  const rows = await db
    .select({
      id: orderInvoices.id,
      orderId: orderInvoices.orderId,
      kind: orderInvoices.kind,
      originalName: orderInvoices.originalName,
      storedPath: orderInvoices.storedPath,
      driveFileId: orderInvoices.driveFileId,
      mimeType: orderInvoices.mimeType,
      sizeBytes: orderInvoices.sizeBytes,
      uploadedAt: orderInvoices.uploadedAt,
      paidAt: orderInvoices.paidAt,
      clientId: orders.clientId,
      clientName: clients.name,
    })
    .from(orderInvoices)
    .innerJoin(orders, eq(orderInvoices.orderId, orders.id))
    .innerJoin(clients, eq(orders.clientId, clients.id))
    .orderBy(desc(orderInvoices.uploadedAt));

  return rows.map((row) => ({
    ...row,
    clientName: row.clientName?.trim() || "Unknown client",
  }));
}

export async function getInvoiceById(
  id: string,
): Promise<OrderInvoice | undefined> {
  const db = getDb();
  const rows = await db
    .select()
    .from(orderInvoices)
    .where(eq(orderInvoices.id, id))
    .limit(1);
  return rows[0];
}

export async function addOrderInvoice(
  invoice: OrderInvoice,
): Promise<OrderInvoice> {
  const db = getDb();
  await db.insert(orderInvoices).values(invoice);
  return invoice;
}

export async function removeOrderInvoice(id: string): Promise<void> {
  const db = getDb();
  await db.delete(orderInvoices).where(eq(orderInvoices.id, id));
}

export async function setOrderInvoicePaid(
  id: string,
  paid: boolean,
): Promise<OrderInvoice | undefined> {
  const db = getDb();
  const updated = await db
    .update(orderInvoices)
    .set({ paidAt: paid ? new Date().toISOString() : null })
    .where(eq(orderInvoices.id, id))
    .returning();
  return updated[0];
}

export function isOrderInvoiceKind(value: string): value is OrderInvoiceKind {
  return value === "supplier" || value === "client" || value === "other";
}
