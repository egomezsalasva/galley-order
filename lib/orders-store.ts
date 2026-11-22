import { desc, eq } from "drizzle-orm";
import { getDb } from "./db";
import { orders } from "./db/schema";
import type { IncomingOrder } from "./types";

export async function getOrders(): Promise<IncomingOrder[]> {
  const db = getDb();
  return db.select().from(orders).orderBy(desc(orders.createdAt));
}

export async function getOrderById(
  id: string,
): Promise<IncomingOrder | undefined> {
  const db = getDb();
  const rows = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  return rows[0];
}

export async function saveOrders(rows: IncomingOrder[]): Promise<void> {
  const db = getDb();
  await db.delete(orders);
  if (rows.length === 0) return;
  await db.insert(orders).values(rows);
}

export async function addOrder(order: IncomingOrder): Promise<IncomingOrder> {
  const db = getDb();
  await db.insert(orders).values(order);
  return order;
}

export async function updateOrder(
  order: IncomingOrder,
): Promise<IncomingOrder | undefined> {
  const db = getDb();
  const updated = await db
    .update(orders)
    .set({
      clientId: order.clientId,
      createdAt: order.createdAt,
      rawMessage: order.rawMessage,
      status: order.status,
      lines: order.lines,
    })
    .where(eq(orders.id, order.id))
    .returning();
  return updated[0];
}

export function newOrderId(): string {
  return `ord_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
