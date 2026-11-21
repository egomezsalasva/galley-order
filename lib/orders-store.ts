import { promises as fs } from "fs";
import path from "path";
import type { IncomingOrder } from "./types";

const DATA_PATH = path.join(process.cwd(), "data", "orders.json");

export async function getOrders(): Promise<IncomingOrder[]> {
  try {
    const raw = await fs.readFile(DATA_PATH, "utf8");
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as IncomingOrder[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

export async function saveOrders(orders: IncomingOrder[]): Promise<void> {
  await fs.writeFile(DATA_PATH, `${JSON.stringify(orders, null, 2)}\n`, "utf8");
}

export async function getOrderById(
  id: string,
): Promise<IncomingOrder | undefined> {
  const orders = await getOrders();
  return orders.find((order) => order.id === id);
}

export async function addOrder(order: IncomingOrder): Promise<IncomingOrder> {
  const orders = await getOrders();
  orders.unshift(order);
  await saveOrders(orders);
  return order;
}

export async function updateOrder(
  order: IncomingOrder,
): Promise<IncomingOrder | undefined> {
  const orders = await getOrders();
  const index = orders.findIndex((row) => row.id === order.id);
  if (index < 0) return undefined;
  orders[index] = order;
  await saveOrders(orders);
  return order;
}

export function newOrderId(): string {
  return `ord_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
