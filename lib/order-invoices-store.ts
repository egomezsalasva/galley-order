import { asc, eq } from "drizzle-orm";
import { getDb } from "./db";
import { orderInvoices } from "./db/schema";
import type { OrderInvoice, OrderInvoiceKind } from "./types";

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

export function isOrderInvoiceKind(value: string): value is OrderInvoiceKind {
  return value === "provider" || value === "client" || value === "other";
}
