"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { clientById } from "@/lib/clients-store";
import { applyDefaultProviders } from "@/lib/order-line-providers";
import { statusFromLines } from "@/lib/order-status";
import {
  addOrder,
  getOrderById,
  newOrderId,
  updateOrder,
} from "@/lib/orders-store";
import { parseOrderMessage } from "@/lib/parse-order-message";
import { getProductProviders } from "@/lib/product-providers-store";
import {
  addProduct,
  getProducts,
  newLocalProductId,
} from "@/lib/products-store";
import type { IncomingOrder, Product } from "@/lib/types";

function optionalFormText(formData: FormData, key: string): string | null {
  const value = String(formData.get(key) ?? "").trim();
  return value.length > 0 ? value : null;
}

function optionalFormDate(formData: FormData, key: string): string | null {
  const value = String(formData.get(key) ?? "").trim();
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error("Delivery due date must be YYYY-MM-DD");
  }
  return value;
}

function optionalFormTime(formData: FormData, key: string): string | null {
  const value = String(formData.get(key) ?? "").trim();
  if (!value) return null;
  const match = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(value);
  if (!match) throw new Error("Delivery due time must be HH:MM");
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) {
    throw new Error("Delivery due time must be HH:MM");
  }
  return `${match[1]}:${match[2]}`;
}

export async function createOrderFromMessage(
  formData: FormData,
): Promise<void> {
  const clientId = String(formData.get("clientId") ?? "").trim();
  const rawMessage = String(formData.get("message") ?? "").trim();
  const att = optionalFormText(formData, "att");
  const deliveryLocation = optionalFormText(formData, "deliveryLocation");
  const deliveryDueDate = optionalFormDate(formData, "deliveryDueDate");
  const deliveryDueTime = deliveryDueDate
    ? optionalFormTime(formData, "deliveryDueTime")
    : null;
  const department = optionalFormText(formData, "department");

  if (!clientId) throw new Error("Client is required");
  if (!rawMessage) throw new Error("Message is required");

  const client = await clientById(clientId);
  if (!client) throw new Error("Client not found");

  const [products, providers] = await Promise.all([
    getProducts(),
    getProductProviders(),
  ]);
  const lines = applyDefaultProviders(
    parseOrderMessage(rawMessage, products),
    providers,
  );

  const createdAt = new Date();
  const order: IncomingOrder = {
    id: await newOrderId(createdAt),
    clientId,
    createdAt: createdAt.toISOString(),
    rawMessage,
    status: statusFromLines(lines),
    lines,
    att,
    deliveryLocation,
    deliveryDueDate,
    deliveryDueTime,
    department,
  };

  await addOrder(order);
  revalidatePath("/orders");
  revalidatePath(`/orders/${order.id}`);
  revalidatePath("/");
  redirect(`/orders/${order.id}`);
}

export async function setOrderLineProvider(formData: FormData): Promise<void> {
  const orderId = String(formData.get("orderId") ?? "").trim();
  const lineIndex = Number(formData.get("lineIndex"));
  const providerId = String(formData.get("providerId") ?? "").trim();

  if (!orderId) throw new Error("Order is required");
  if (!Number.isInteger(lineIndex) || lineIndex < 0) {
    throw new Error("Invalid line");
  }
  if (!providerId) throw new Error("Provider is required");

  const order = await getOrderById(orderId);
  if (!order) throw new Error("Order not found");

  const line = order.lines[lineIndex];
  if (!line?.matched || !line.productId) {
    throw new Error("Line is not a matched product");
  }

  const providers = await getProductProviders();
  const option = providers.find(
    (row) => row.productId === line.productId && row.providerId === providerId,
  );
  if (!option) throw new Error("Provider not found for this product");

  const nextLines = order.lines.map((row, index) =>
    index === lineIndex
      ? {
          ...row,
          providerId: option.providerId,
          providerName: option.providerName,
          purchasePrice: option.purchasePrice,
        }
      : row,
  );

  await updateOrder({
    ...order,
    lines: nextLines,
    status: statusFromLines(nextLines),
  });
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/orders");
  revalidatePath("/");
}

export async function updateOrderMessage(formData: FormData): Promise<void> {
  const orderId = String(formData.get("orderId") ?? "").trim();
  const rawMessage = String(formData.get("message") ?? "").trim();

  if (!orderId) throw new Error("Order is required");
  if (!rawMessage) throw new Error("Message is required");

  const order = await getOrderById(orderId);
  if (!order) throw new Error("Order not found");

  await updateOrder({
    ...order,
    rawMessage,
  });
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/orders");
  revalidatePath("/");
}

export async function updateOrderDetails(formData: FormData): Promise<void> {
  const orderId = String(formData.get("orderId") ?? "").trim();
  if (!orderId) throw new Error("Order is required");

  const order = await getOrderById(orderId);
  if (!order) throw new Error("Order not found");

  const deliveryDueDate = optionalFormDate(formData, "deliveryDueDate");
  await updateOrder({
    ...order,
    att: optionalFormText(formData, "att"),
    deliveryLocation: optionalFormText(formData, "deliveryLocation"),
    deliveryDueDate,
    deliveryDueTime: deliveryDueDate
      ? optionalFormTime(formData, "deliveryDueTime")
      : null,
    department: optionalFormText(formData, "department"),
  });
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/orders");
  revalidatePath("/");
}

export async function addProductFromOrderLine(
  formData: FormData,
): Promise<void> {
  const orderId = String(formData.get("orderId") ?? "").trim();
  const lineIndex = Number(formData.get("lineIndex"));

  if (!orderId) throw new Error("Order is required");
  if (!Number.isInteger(lineIndex) || lineIndex < 0) {
    throw new Error("Invalid line");
  }

  const order = await getOrderById(orderId);
  if (!order) throw new Error("Order not found");

  const line = order.lines[lineIndex];
  if (!line || line.matched) {
    throw new Error("Line is already matched or missing");
  }

  const name = line.query.trim() || line.raw.trim();
  if (!name) throw new Error("Nothing to add as a product");

  const product: Product = {
    id: newLocalProductId(),
    name,
    description: null,
    holdedId: null,
  };
  await addProduct(product);

  const nextLines = order.lines.map((row, index) =>
    index === lineIndex
      ? {
          ...row,
          productId: product.id,
          productName: product.name,
          matched: true,
          providerId: null,
          providerName: null,
          purchasePrice: null,
        }
      : row,
  );

  await updateOrder({
    ...order,
    lines: nextLines,
    status: statusFromLines(nextLines),
  });
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/orders");
  revalidatePath("/products");
  revalidatePath("/");
}
