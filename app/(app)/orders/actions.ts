"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { clientById } from "@/lib/clients-store";
import { getCategories } from "@/lib/categories-store";
import { resolveInheritedDefaultSupplierId } from "@/lib/category-match";
import { resolveOrderLineDefaults } from "@/lib/order-line-defaults";
import { statusFromLines } from "@/lib/order-status";
import {
  addOrder,
  getOrderById,
  newOrderId,
  updateOrder,
} from "@/lib/orders-store";
import { rematchOrderLines } from "@/lib/order-line-rematch";
import { formatStoredAmount, parseAmount } from "@/lib/price-calc";
import { newHistoryId } from "@/lib/product-pricing";
import {
  appendProductSupplierPriceHistory,
  getPreferredSupplierIdsByPurchaseHistory,
} from "@/lib/product-suppliers-price-history-store";
import {
  addProductSupplierLink,
  getProductSuppliers,
} from "@/lib/product-suppliers-store";
import {
  addProduct,
  getProducts,
  newLocalProductId,
} from "@/lib/products-store";
import {
  addSupplier,
  getSuppliers,
  newLocalSupplierId,
} from "@/lib/suppliers-store";
import { requireSession } from "@/lib/auth/session";
import type {
  IncomingOrder,
  IncomingOrderLine,
  Product,
  Supplier,
} from "@/lib/types";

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

function optionalCrewOrGuests(formData: FormData): "crew" | "guests" | null {
  const value = String(formData.get("crewOrGuests") ?? "")
    .trim()
    .toLowerCase();
  if (value === "crew" || value === "guests") return value;
  return null;
}

export async function createOrderFromMessage(
  formData: FormData,
): Promise<void> {
  await requireSession();
  const clientId = String(formData.get("clientId") ?? "").trim();
  const rawMessage = String(formData.get("message") ?? "").trim();
  const att = optionalFormText(formData, "att");
  const deliveryLocation = optionalFormText(formData, "deliveryLocation");
  const deliveryDueDate = optionalFormDate(formData, "deliveryDueDate");
  const deliveryDueTime = deliveryDueDate
    ? optionalFormTime(formData, "deliveryDueTime")
    : null;
  const department = optionalFormText(formData, "department");
  const crewOrGuests = optionalCrewOrGuests(formData);
  const reference = optionalFormText(formData, "reference");

  if (!clientId) throw new Error("Client is required");
  if (!rawMessage) throw new Error("Message is required");

  const client = await clientById(clientId);
  if (!client) throw new Error("Client not found");

  const [products, categories] = await Promise.all([
    getProducts(),
    getCategories(),
  ]);
  const lines = await resolveOrderLineDefaults(
    await rematchOrderLines({
      rawMessage,
      previousLines: [],
      products,
      categories,
    }),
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
    crewOrGuests,
    reference,
    providerSends: {},
  };

  await addOrder(order);
  revalidatePath("/orders");
  revalidatePath(`/orders/${order.id}`);
  revalidatePath("/");
  redirect(`/orders/${order.id}`);
}

async function applyOrderLineSupplier(input: {
  orderId: string;
  lineIndex: number;
  supplierId: string;
}): Promise<void> {
  const orderId = input.orderId.trim();
  const lineIndex = input.lineIndex;
  const supplierId = input.supplierId.trim();

  if (!orderId) throw new Error("Order is required");
  if (!Number.isInteger(lineIndex) || lineIndex < 0) {
    throw new Error("Invalid line");
  }
  if (!supplierId) throw new Error("Supplier is required");

  const order = await getOrderById(orderId);
  if (!order) throw new Error("Order not found");

  const line = order.lines[lineIndex];
  if (!line) throw new Error("Line not found");

  const catalog = await getSuppliers();
  const supplier = catalog.find((row) => row.id === supplierId);
  if (!supplier) throw new Error("Supplier not found");

  let purchasePrice: string | null = null;
  if (line.matched && line.productId) {
    const productSuppliers = await getProductSuppliers();
    let option = productSuppliers.find(
      (row) =>
        row.productId === line.productId && row.supplierId === supplierId,
    );

    if (!option) {
      await addProductSupplierLink({
        productId: line.productId,
        supplierId: supplier.id,
        supplierName: supplier.name,
      });
      option = {
        productId: line.productId,
        supplierId: supplier.id,
        supplierName: supplier.name,
        purchasePrice: "0",
        sellingPrice: null,
        lastUpdatedAt: new Date().toISOString(),
      };
    }
    purchasePrice = option.purchasePrice;
  }

  const nextLines = order.lines.map((row, index) =>
    index === lineIndex
      ? {
          ...row,
          supplierId: supplier.id,
          supplierName: supplier.name,
          purchasePrice,
          sellingPrice: null,
          purchaseRecordedAt: null,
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

export async function setOrderLineSupplier(formData: FormData): Promise<void> {
  await requireSession();
  await applyOrderLineSupplier({
    orderId: String(formData.get("orderId") ?? ""),
    lineIndex: Number(formData.get("lineIndex")),
    supplierId: String(formData.get("supplierId") ?? ""),
  });
}

/** JSON-args variant for Hello Boss Accept. */
export async function setOrderLineSupplierByArgs(input: {
  orderId: string;
  lineIndex: number;
  supplierId: string;
}): Promise<void> {
  await requireSession();
  await applyOrderLineSupplier(input);
}

export async function setOrderLineCategory(input: {
  orderId: string;
  lineIndex: number;
  categoryId: string;
}): Promise<void> {
  await requireSession();
  const orderId = input.orderId.trim();
  const lineIndex = input.lineIndex;
  const categoryId = input.categoryId.trim();

  if (!orderId) throw new Error("Order is required");
  if (!Number.isInteger(lineIndex) || lineIndex < 0) {
    throw new Error("Invalid line");
  }
  if (!categoryId) throw new Error("Category is required");

  const order = await getOrderById(orderId);
  if (!order) throw new Error("Order not found");

  const line = order.lines[lineIndex];
  if (!line) throw new Error("Line not found");

  const categories = await getCategories();
  const category = categories.find((row) => row.id === categoryId);
  if (!category) throw new Error("Category not found");

  const oldCategory = line.categoryId
    ? (categories.find((row) => row.id === line.categoryId) ?? null)
    : null;
  const oldDefaultSupplierId = resolveInheritedDefaultSupplierId(
    oldCategory,
    categories,
  );

  let nextLine: IncomingOrderLine = {
    ...line,
    categoryId: category.id,
    categoryName: category.name,
    categoryLocked: true,
  };

  if (!line.purchaseRecordedAt) {
    const preferredByProduct = await getPreferredSupplierIdsByPurchaseHistory();
    const hasHistoryPreferred = Boolean(
      line.matched && line.productId && preferredByProduct.get(line.productId),
    );
    const supplierWasEmpty = !line.supplierId;
    const supplierWasCategoryDefault = Boolean(
      line.supplierId &&
        oldDefaultSupplierId &&
        line.supplierId === oldDefaultSupplierId,
    );

    if (
      !hasHistoryPreferred &&
      (supplierWasEmpty || supplierWasCategoryDefault)
    ) {
      const cleared: IncomingOrderLine = {
        ...nextLine,
        supplierId: null,
        supplierName: null,
        purchasePrice: null,
        sellingPrice: null,
      };
      const [resolved] = await resolveOrderLineDefaults([cleared], undefined, {
        useLlm: false,
      });
      nextLine = {
        ...(resolved ?? cleared),
        categoryId: category.id,
        categoryName: category.name,
        categoryLocked: true,
      };
    }
  }

  const nextLines = order.lines.map((row, index) =>
    index === lineIndex ? nextLine : row,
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

export async function linkOrderLineToProduct(
  formData: FormData,
): Promise<void> {
  await requireSession();
  const orderId = String(formData.get("orderId") ?? "").trim();
  const lineIndex = Number(formData.get("lineIndex"));
  const productId = String(formData.get("productId") ?? "").trim();

  if (!orderId) throw new Error("Order is required");
  if (!Number.isInteger(lineIndex) || lineIndex < 0) {
    throw new Error("Invalid line");
  }
  if (!productId) throw new Error("Product is required");

  const order = await getOrderById(orderId);
  if (!order) throw new Error("Order not found");

  const line = order.lines[lineIndex];
  if (!line) throw new Error("Line not found");

  const [products, productSuppliers] = await Promise.all([
    getProducts(),
    getProductSuppliers(),
  ]);
  const product = products.find((row) => row.id === productId);
  if (!product) throw new Error("Product not found");

  const linked = order.lines.map((row, index) =>
    index === lineIndex
      ? {
          ...row,
          productId: product.id,
          productName: product.name,
          matched: true,
          categoryId: null,
          categoryName: null,
          // Keep a previously picked shopping-list supplier if possible;
          // defaults are applied below.
          sellingPrice: null,
          purchaseRecordedAt: null,
        }
      : row,
  );

  const lines = await resolveOrderLineDefaults(linked, productSuppliers);

  await updateOrder({
    ...order,
    lines,
    status: statusFromLines(lines),
  });
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/orders");
  revalidatePath("/");
}

export async function updateOrderMessage(formData: FormData): Promise<void> {
  await requireSession();
  const orderId = String(formData.get("orderId") ?? "").trim();
  const rawMessage = String(formData.get("message") ?? "").trim();

  if (!orderId) throw new Error("Order is required");
  if (!rawMessage) throw new Error("Message is required");

  const order = await getOrderById(orderId);
  if (!order) throw new Error("Order not found");

  const [products, categories] = await Promise.all([
    getProducts(),
    getCategories(),
  ]);
  const rematched = await rematchOrderLines({
    rawMessage,
    previousLines: order.lines,
    products,
    categories,
  });
  // Re-derive category + provider on message edit.
  // Keep lines that already recorded an actual purchase.
  const forDefaults = rematched.map((line) =>
    line.purchaseRecordedAt
      ? line
      : {
          ...line,
          categoryId: null,
          categoryName: null,
          supplierId: null,
          supplierName: null,
          purchasePrice: null,
          sellingPrice: null,
        },
  );
  const lines = await resolveOrderLineDefaults(forDefaults);

  await updateOrder({
    ...order,
    rawMessage,
    lines,
    status: statusFromLines(lines),
  });
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/orders");
  revalidatePath("/");
}

export async function updateOrderDetails(formData: FormData): Promise<void> {
  await requireSession();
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
    crewOrGuests: optionalCrewOrGuests(formData),
    reference: optionalFormText(formData, "reference"),
  });
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/orders");
  revalidatePath("/");
}

export async function recordProviderSend(input: {
  orderId: string;
  supplierId: string;
  status: "sent" | "skipped";
}): Promise<void> {
  await requireSession();
  const orderId = input.orderId.trim();
  const supplierId = input.supplierId.trim();
  if (!orderId) throw new Error("Order is required");
  if (!supplierId) throw new Error("Supplier is required");
  if (input.status !== "sent" && input.status !== "skipped") {
    throw new Error("Invalid status");
  }

  const order = await getOrderById(orderId);
  if (!order) throw new Error("Order not found");

  await updateOrder({
    ...order,
    providerSends: {
      ...(order.providerSends ?? {}),
      [supplierId]: {
        status: input.status,
        at: new Date().toISOString(),
      },
    },
  });
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/orders");
}

export async function addProductFromOrderLine(
  formData: FormData,
): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireSession();
  const orderId = String(formData.get("orderId") ?? "").trim();
  const lineIndex = Number(formData.get("lineIndex"));
  const name = String(formData.get("name") ?? "").trim();
  const description = optionalFormText(formData, "description");
  const supplierMode = String(formData.get("supplierMode") ?? "").trim();
  const supplierIdRaw = String(formData.get("supplierId") ?? "").trim();
  const newSupplierName = String(formData.get("newSupplierName") ?? "").trim();
  const purchaseRaw = String(formData.get("purchasePrice") ?? "").trim();
  const sellingRaw = String(formData.get("sellingPrice") ?? "").trim();

  if (!orderId) return { ok: false, error: "Order is required" };
  if (!Number.isInteger(lineIndex) || lineIndex < 0) {
    return { ok: false, error: "Invalid line" };
  }
  if (!name) return { ok: false, error: "Product name is required" };

  const purchaseAmount = parseAmount(purchaseRaw);
  const sellingAmount = parseAmount(sellingRaw);
  if (purchaseAmount == null || purchaseAmount < 0) {
    return { ok: false, error: "Enter a valid purchase price" };
  }
  if (sellingAmount == null || sellingAmount < 0) {
    return { ok: false, error: "Enter a valid selling price" };
  }

  const order = await getOrderById(orderId);
  if (!order) return { ok: false, error: "Order not found" };

  const line = order.lines[lineIndex];
  if (!line || line.matched) {
    return { ok: false, error: "Line is already matched or missing" };
  }

  let supplierId: string;
  let supplierName: string;

  if (supplierMode === "new") {
    if (!newSupplierName) {
      return { ok: false, error: "Supplier name is required" };
    }
    const supplier: Supplier = {
      id: newLocalSupplierId(),
      name: newSupplierName,
      email: null,
      phone: null,
      city: null,
      website: null,
      address: null,
      postalCode: null,
      province: null,
      country: null,
      countryCode: null,
      holdedId: null,
      isPerson: null,
      tradeName: null,
      taxId: null,
      vatNumber: null,
      supplierAccount: null,
      iban: null,
      swift: null,
      language: null,
      currency: null,
      paymentMethod: null,
      dueDays: null,
    };
    await addSupplier(supplier);
    supplierId = supplier.id;
    supplierName = supplier.name;
  } else {
    if (!supplierIdRaw) {
      return { ok: false, error: "Select a supplier" };
    }
    const catalog = await getSuppliers();
    const existing = catalog.find((row) => row.id === supplierIdRaw);
    if (!existing) {
      return { ok: false, error: "Supplier not found" };
    }
    supplierId = existing.id;
    supplierName = existing.name;
  }

  const purchasePrice = formatStoredAmount(purchaseAmount);
  const sellingPrice = formatStoredAmount(sellingAmount);

  const product: Product = {
    id: newLocalProductId(),
    name,
    description,
    holdedId: null,
  };
  await addProduct(product);
  await addProductSupplierLink({
    productId: product.id,
    supplierId,
    supplierName,
  });
  await appendProductSupplierPriceHistory({
    id: newHistoryId(),
    productId: product.id,
    supplierId,
    purchasePrice,
    sellingPrice,
    changedAt: new Date().toISOString(),
    orderId,
  });

  const nextLines = order.lines.map((row, index) =>
    index === lineIndex
      ? {
          ...row,
          productId: product.id,
          productName: product.name,
          matched: true,
          supplierId,
          supplierName,
          purchasePrice,
          sellingPrice,
          purchaseRecordedAt: new Date().toISOString(),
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
  revalidatePath(`/products/${product.id}`);
  revalidatePath("/suppliers");
  revalidatePath("/");
  return { ok: true };
}
