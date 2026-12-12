import { asc, desc, eq, isNotNull, like } from "drizzle-orm";
import { getDb } from "./db";
import { orders } from "./db/schema";
import type { IncomingOrder } from "./types";

export type DeliveryLocationSuggestion = {
  location: string;
  clientId: string;
};

function normalizeLocationKey(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim();
}

/** Unique past delivery locations, most recently used first. */
export async function getDeliveryLocationSuggestions(): Promise<
  DeliveryLocationSuggestion[]
> {
  const db = getDb();
  const rows = await db
    .select({
      location: orders.deliveryLocation,
      clientId: orders.clientId,
    })
    .from(orders)
    .where(isNotNull(orders.deliveryLocation))
    .orderBy(desc(orders.createdAt));

  const seen = new Set<string>();
  const out: DeliveryLocationSuggestion[] = [];
  for (const row of rows) {
    const location = row.location?.trim();
    if (!location) continue;
    const key = normalizeLocationKey(location);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ location, clientId: row.clientId });
  }
  return out;
}

const ORDER_ID_PREFIX = "GO";

/** Calendar year in Europe/Madrid for sequential order numbers. */
export function orderIdYear(date: Date = new Date()): number {
  const year = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
  }).format(date);
  return Number(year);
}

function formatOrderId(year: number, seq: number): string {
  return `${ORDER_ID_PREFIX}-${year}-${String(seq).padStart(4, "0")}`;
}

function parseOrderSeq(id: string, year: number): number | null {
  const match = new RegExp(`^${ORDER_ID_PREFIX}-${year}-(\\d+)$`).exec(id);
  if (!match) return null;
  const seq = Number(match[1]);
  return Number.isFinite(seq) ? seq : null;
}

function withProviderSends<
  T extends { providerSends?: IncomingOrder["providerSends"] | null },
>(row: T): T & { providerSends: IncomingOrder["providerSends"] } {
  return { ...row, providerSends: row.providerSends ?? {} };
}

export async function getOrders(): Promise<IncomingOrder[]> {
  const db = getDb();
  const rows = await db.select().from(orders).orderBy(desc(orders.createdAt));
  return rows.map(withProviderSends);
}

export async function getOrdersByClientId(
  clientId: string,
): Promise<IncomingOrder[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(orders)
    .where(eq(orders.clientId, clientId))
    .orderBy(desc(orders.createdAt));
  return rows.map(withProviderSends);
}

export async function getOrderById(
  id: string,
): Promise<IncomingOrder | undefined> {
  const db = getDb();
  const rows = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  const row = rows[0];
  return row ? withProviderSends(row) : undefined;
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
      att: order.att,
      deliveryLocation: order.deliveryLocation,
      deliveryDueDate: order.deliveryDueDate,
      deliveryDueTime: order.deliveryDueTime,
      department: order.department,
      crewOrGuests: order.crewOrGuests,
      reference: order.reference,
      providerSends: order.providerSends ?? {},
    })
    .where(eq(orders.id, order.id))
    .returning();
  return updated[0];
}

/** Next human-readable id for the year, e.g. GO-2026-0001. */
export async function newOrderId(date: Date = new Date()): Promise<string> {
  const year = orderIdYear(date);
  const db = getDb();
  const rows = await db
    .select({ id: orders.id })
    .from(orders)
    .where(like(orders.id, `${ORDER_ID_PREFIX}-${year}-%`));

  let maxSeq = 0;
  for (const row of rows) {
    const seq = parseOrderSeq(row.id, year);
    if (seq != null && seq > maxSeq) maxSeq = seq;
  }

  return formatOrderId(year, maxSeq + 1);
}

/** Remint legacy opaque ids to GO-YYYY-NNNN in createdAt order (one-shot). */
export async function remintLegacyOrderIds(): Promise<
  { from: string; to: string }[]
> {
  const db = getDb();
  const rows = await db.select().from(orders).orderBy(asc(orders.createdAt));

  const changes: { from: string; to: string }[] = [];
  const nextByYear = new Map<number, number>();

  for (const row of rows) {
    if (row.id.startsWith(`${ORDER_ID_PREFIX}-`)) {
      const year = orderIdYear(new Date(row.createdAt));
      const seq = parseOrderSeq(row.id, year);
      if (seq != null) {
        nextByYear.set(year, Math.max(nextByYear.get(year) ?? 0, seq));
      }
      continue;
    }

    const year = orderIdYear(new Date(row.createdAt));
    const next = (nextByYear.get(year) ?? 0) + 1;
    nextByYear.set(year, next);
    const to = formatOrderId(year, next);

    // PK update: insert new row then delete old (neon-http has no multi-statement tx).
    await db.insert(orders).values({ ...row, id: to });
    await db.delete(orders).where(eq(orders.id, row.id));
    changes.push({ from: row.id, to });
  }

  return changes;
}
