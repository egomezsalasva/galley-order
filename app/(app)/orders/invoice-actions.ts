"use server";

import { revalidatePath } from "next/cache";
import {
  deleteInvoicePdf,
  InvoiceStorageError,
  saveInvoicePdf,
} from "@/lib/invoice-storage";
import {
  addOrderInvoice,
  getInvoiceById,
  isOrderInvoiceKind,
  newOrderInvoiceId,
  removeOrderInvoice,
  setOrderInvoicePaid,
} from "@/lib/order-invoices-store";
import { requireSession } from "@/lib/auth/session";
import { clientById } from "@/lib/clients-store";
import { getOrderById } from "@/lib/orders-store";

export async function uploadOrderInvoice(
  formData: FormData,
): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireSession();
  const orderId = String(formData.get("orderId") ?? "").trim();
  const kindRaw = String(formData.get("kind") ?? "").trim();
  const file = formData.get("file");

  if (!orderId) return { ok: false, error: "Order is required" };
  if (!isOrderInvoiceKind(kindRaw)) {
    return { ok: false, error: "Invalid invoice type" };
  }
  if (!(file instanceof File)) {
    return { ok: false, error: "PDF file is required" };
  }

  const order = await getOrderById(orderId);
  if (!order) return { ok: false, error: "Order not found" };
  const client = await clientById(order.clientId);
  const clientName = client?.name?.trim() || "Unknown client";

  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const saved = await saveInvoicePdf({
      orderId,
      clientName,
      kind: kindRaw,
      originalName: file.name || "invoice.pdf",
      bytes,
      mimeType: file.type || "application/pdf",
    });

    await addOrderInvoice({
      id: newOrderInvoiceId(),
      orderId,
      kind: kindRaw,
      originalName: file.name || "invoice.pdf",
      storedPath: saved.storedPath,
      driveFileId: saved.driveFileId,
      mimeType: saved.mimeType,
      sizeBytes: saved.sizeBytes,
      uploadedAt: new Date().toISOString(),
      paidAt: null,
    });
  } catch (error) {
    const message =
      error instanceof InvoiceStorageError
        ? error.message
        : error instanceof Error
          ? error.message
          : "Upload failed";
    return { ok: false, error: message };
  }

  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/invoices");
  return { ok: true };
}

export async function deleteOrderInvoice(
  formData: FormData,
): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireSession();
  const orderId = String(formData.get("orderId") ?? "").trim();
  const invoiceId = String(formData.get("invoiceId") ?? "").trim();

  if (!orderId || !invoiceId) {
    return { ok: false, error: "Missing invoice" };
  }

  const invoice = await getInvoiceById(invoiceId);
  if (!invoice || invoice.orderId !== orderId) {
    return { ok: false, error: "Invoice not found" };
  }

  await deleteInvoicePdf({
    storedPath: invoice.storedPath,
    driveFileId: invoice.driveFileId,
  });
  await removeOrderInvoice(invoice.id);
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/invoices");
  return { ok: true };
}

export async function markOrderInvoicePaid(
  formData: FormData,
): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireSession();
  const orderId = String(formData.get("orderId") ?? "").trim();
  const invoiceId = String(formData.get("invoiceId") ?? "").trim();
  const paidRaw = String(formData.get("paid") ?? "").trim();
  const paid = paidRaw === "1" || paidRaw === "true";

  if (!orderId || !invoiceId) {
    return { ok: false, error: "Missing invoice" };
  }

  const invoice = await getInvoiceById(invoiceId);
  if (!invoice || invoice.orderId !== orderId) {
    return { ok: false, error: "Invoice not found" };
  }
  if (invoice.kind !== "client") {
    return { ok: false, error: "Only client invoices can be marked paid" };
  }

  await setOrderInvoicePaid(invoice.id, paid);
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/invoices");
  return { ok: true };
}
