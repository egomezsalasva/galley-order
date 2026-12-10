import { randomBytes } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import {
  deleteDriveFile,
  downloadDriveFile,
  ensureDriveFolderPath,
  uploadDrivePdf,
} from "./google-drive";
import { madridParts, monthLabel } from "./invoice-groups";
import type { OrderInvoiceKind } from "./types";

const UPLOAD_ROOT = path.join(process.cwd(), "uploads", "invoices");
const MAX_BYTES = 15 * 1024 * 1024;

export class InvoiceStorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvoiceStorageError";
  }
}

function safeFileName(name: string): string {
  const base = path
    .basename(name)
    .replace(/[^\w.\-()+ ]+/g, "_")
    .trim();
  const cleaned = base.replace(/\s+/g, "-") || "invoice.pdf";
  return cleaned.toLowerCase().endsWith(".pdf") ? cleaned : `${cleaned}.pdf`;
}

/** Drive / path-safe folder segment (client names, etc.). */
function safeFolderName(name: string): string {
  const cleaned = name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\w.\-()+ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || "Unknown client";
}

function kindFolderName(kind: OrderInvoiceKind): string {
  if (kind === "supplier") return "Supplier";
  if (kind === "client") return "Client";
  return "Other";
}

/** Absolute path for a stored relative path under uploads/invoices (legacy local files). */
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

function validatePdf(input: {
  originalName: string;
  bytes: Buffer;
  mimeType: string;
}): void {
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
}

/**
 * Drive layout mirrors Invoices page (By month → client):
 *   {Month Year}/
 *     {Client}/
 *       {Supplier|Client|Other}/
 *         {orderId}-{file}.pdf
 */
export async function saveInvoicePdf(input: {
  orderId: string;
  clientName: string;
  kind: OrderInvoiceKind;
  originalName: string;
  bytes: Buffer;
  mimeType: string;
}): Promise<{
  storedPath: string;
  driveFileId: string;
  sizeBytes: number;
  mimeType: string;
}> {
  validatePdf(input);

  const now = new Date().toISOString();
  const { year, month } = madridParts(now);
  const monthFolder = monthLabel(year, month);
  const clientFolder = safeFolderName(input.clientName);
  const kindFolder = kindFolderName(input.kind);
  const id = randomBytes(6).toString("hex");
  const fileName = `${input.orderId}-${id}-${safeFileName(input.originalName)}`;
  const segments = [monthFolder, clientFolder, kindFolder];
  const storedPath = [...segments, fileName].join("/");

  try {
    const folderId = await ensureDriveFolderPath(segments);
    const uploaded = await uploadDrivePdf({
      folderId,
      fileName,
      bytes: input.bytes,
    });
    return {
      storedPath,
      driveFileId: uploaded.fileId,
      sizeBytes: input.bytes.length,
      mimeType: "application/pdf",
    };
  } catch (error) {
    if (error instanceof InvoiceStorageError) throw error;
    const message =
      error instanceof Error ? error.message : "Google Drive upload failed";
    throw new InvoiceStorageError(message);
  }
}

export async function readInvoicePdf(input: {
  storedPath: string;
  driveFileId?: string | null;
}): Promise<Buffer> {
  if (input.driveFileId) {
    try {
      return await downloadDriveFile(input.driveFileId);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Google Drive download failed";
      throw new InvoiceStorageError(message);
    }
  }

  // Legacy local files (pre-Drive).
  const abs = absoluteInvoicePath(input.storedPath.split("/").join(path.sep));
  return fs.readFile(abs);
}

export async function deleteInvoicePdf(input: {
  storedPath: string;
  driveFileId?: string | null;
}): Promise<void> {
  if (input.driveFileId) {
    try {
      await deleteDriveFile(input.driveFileId);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Google Drive delete failed";
      throw new InvoiceStorageError(message);
    }
    return;
  }

  const abs = absoluteInvoicePath(input.storedPath.split("/").join(path.sep));
  try {
    await fs.unlink(abs);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}
