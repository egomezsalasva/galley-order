import { randomBytes } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import type { OrderInvoiceKind } from "./types";

const UPLOAD_ROOT = path.join(process.cwd(), "uploads", "invoices");
const MAX_BYTES = 15 * 1024 * 1024;

export class InvoiceStorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvoiceStorageError";
  }
}

function madridYearMonth(date: Date = new Date()): {
  year: string;
  month: string;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "0000";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  return { year, month };
}

function safeFileName(name: string): string {
  const base = path
    .basename(name)
    .replace(/[^\w.\-()+ ]+/g, "_")
    .trim();
  const cleaned = base.replace(/\s+/g, "-") || "invoice.pdf";
  return cleaned.toLowerCase().endsWith(".pdf") ? cleaned : `${cleaned}.pdf`;
}

/** Absolute path for a stored relative path under uploads/invoices. */
export function absoluteInvoicePath(storedPath: string): string {
  const resolved = path.resolve(UPLOAD_ROOT, storedPath);
  if (
    !resolved.startsWith(UPLOAD_ROOT + path.sep) &&
    resolved !== UPLOAD_ROOT
  ) {
    throw new InvoiceStorageError("Invalid invoice path");
  }
  return resolved;
}

export async function saveInvoicePdf(input: {
  orderId: string;
  kind: OrderInvoiceKind;
  originalName: string;
  bytes: Buffer;
  mimeType: string;
}): Promise<{ storedPath: string; sizeBytes: number; mimeType: string }> {
  if (input.mimeType !== "application/pdf") {
    throw new InvoiceStorageError("Only PDF files are allowed");
  }
  if (!input.originalName.toLowerCase().endsWith(".pdf")) {
    throw new InvoiceStorageError("Only PDF files are allowed");
  }
  if (input.bytes.length === 0) {
    throw new InvoiceStorageError("Empty file");
  }
  if (input.bytes.length > MAX_BYTES) {
    throw new InvoiceStorageError("PDF must be 15MB or smaller");
  }

  const { year, month } = madridYearMonth();
  const dirRel = path.join(year, month, input.orderId, input.kind);
  const dirAbs = path.join(UPLOAD_ROOT, dirRel);
  await fs.mkdir(dirAbs, { recursive: true });

  const id = randomBytes(6).toString("hex");
  const fileName = `${id}-${safeFileName(input.originalName)}`;
  const storedPath = path.join(dirRel, fileName);
  const abs = absoluteInvoicePath(storedPath);
  await fs.writeFile(abs, input.bytes);

  return {
    storedPath: storedPath.split(path.sep).join("/"),
    sizeBytes: input.bytes.length,
    mimeType: "application/pdf",
  };
}

export async function readInvoicePdf(storedPath: string): Promise<Buffer> {
  const abs = absoluteInvoicePath(storedPath.split("/").join(path.sep));
  return fs.readFile(abs);
}

export async function deleteInvoicePdf(storedPath: string): Promise<void> {
  const abs = absoluteInvoicePath(storedPath.split("/").join(path.sep));
  try {
    await fs.unlink(abs);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}
