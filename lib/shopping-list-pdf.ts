import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import type { IncomingOrder, IncomingOrderLine } from "./types";

const NO_PROVIDER_KEY = "__none__";
const PAGE_WIDTH = 595.28; // A4
const PAGE_HEIGHT = 841.89;
const MARGIN = 48;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

type SupplierGroup = {
  key: string;
  label: string;
  lines: IncomingOrderLine[];
};

export type ShoppingListPdfInput = {
  order: IncomingOrder;
  clientName: string;
};

/** Filename stem: zuluwaves-limited-go-2026-0001 */
export function shoppingListFilename(
  clientName: string,
  orderId: string,
): string {
  return `${clientName}-${orderId}`
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function formatDue(date: string | null, time: string | null): string | null {
  if (!date) return null;
  return time ? `${date} ${time}` : date;
}

function lineLabel(line: IncomingOrderLine): string {
  return (
    line.productName?.trim() ||
    line.query?.trim() ||
    line.raw?.trim() ||
    "Untitled item"
  );
}

function qtyLabel(line: IncomingOrderLine): string {
  if (line.quantity == null || !Number.isFinite(line.quantity)) return "1";
  return String(line.quantity);
}

function groupLinesBySupplier(lines: IncomingOrderLine[]): SupplierGroup[] {
  const groups = new Map<string, SupplierGroup>();

  for (const line of lines) {
    if (!line.matched) continue;
    const key = line.supplierId ?? NO_PROVIDER_KEY;
    const label =
      key === NO_PROVIDER_KEY
        ? "No supplier selected"
        : line.supplierName?.trim() || line.supplierId || key;
    const existing = groups.get(key);
    if (existing) {
      existing.lines.push(line);
    } else {
      groups.set(key, { key, label, lines: [line] });
    }
  }

  return [...groups.values()].sort((a, b) => {
    if (a.key === NO_PROVIDER_KEY) return 1;
    if (b.key === NO_PROVIDER_KEY) return -1;
    return a.label.localeCompare(b.label, "es");
  });
}

function wrapText(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let current = words[0]!;

  for (let i = 1; i < words.length; i++) {
    const word = words[i]!;
    const next = `${current} ${word}`;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = word;
    }
  }
  lines.push(current);
  return lines;
}

export async function buildShoppingListPdf(
  input: ShoppingListPdfInput,
): Promise<Uint8Array> {
  const { order, clientName } = input;
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  let page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  function ensureSpace(needed: number) {
    if (y - needed >= MARGIN) return;
    page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = PAGE_HEIGHT - MARGIN;
  }

  function drawText(
    text: string,
    opts: {
      size?: number;
      bold?: boolean;
      color?: ReturnType<typeof rgb>;
      indent?: number;
    } = {},
  ) {
    const size = opts.size ?? 11;
    const useFont = opts.bold ? fontBold : font;
    const indent = opts.indent ?? 0;
    const maxWidth = CONTENT_WIDTH - indent;
    const lines = wrapText(text, useFont, size, maxWidth);
    for (const line of lines) {
      ensureSpace(size + 4);
      page.drawText(line, {
        x: MARGIN + indent,
        y: y - size,
        size,
        font: useFont,
        color: opts.color ?? rgb(0.1, 0.12, 0.15),
      });
      y -= size + 4;
    }
  }

  function drawGap(amount = 10) {
    ensureSpace(amount);
    y -= amount;
  }

  // Title: client + order id (e.g. ZuluWaves Limited [GO-2026-0001])
  const titleName = clientName?.trim() || "Unknown client";
  drawText(`${titleName} [${order.id}]`, { size: 16, bold: true });
  drawGap(6);

  // Order details
  drawText(`Client: ${titleName}`);
  if (order.att?.trim()) drawText(`Attn: ${order.att.trim()}`);
  if (order.department?.trim())
    drawText(`Department: ${order.department.trim()}`);
  if (order.crewOrGuests === "crew") drawText("For: Crew");
  if (order.crewOrGuests === "guests") drawText("For: Guests");
  if (order.reference?.trim()) drawText(`Ref: ${order.reference.trim()}`);
  if (order.deliveryLocation?.trim()) {
    drawText(`Delivery: ${order.deliveryLocation.trim()}`);
  }
  const due = formatDue(order.deliveryDueDate, order.deliveryDueTime);
  if (due) drawText(`Due: ${due}`);

  drawGap(14);

  const groups = groupLinesBySupplier(order.lines);
  if (groups.length === 0) {
    drawText("No matched products to buy.", {
      color: rgb(0.4, 0.45, 0.5),
    });
  } else {
    for (const group of groups) {
      drawGap(8);
      drawText(group.label, { size: 12, bold: true });
      for (const line of group.lines) {
        const qty = qtyLabel(line);
        const name = lineLabel(line);
        drawText(`${qty}  ×  ${name}`, { indent: 12, size: 11 });
      }
    }
  }

  const unmatched = order.lines.filter((line) => !line.matched);
  if (unmatched.length > 0) {
    drawGap(14);
    drawText("Not matched", { size: 12, bold: true });
    drawText("Resolve these before buying if needed.", {
      size: 9,
      color: rgb(0.45, 0.45, 0.5),
    });
    for (const line of unmatched) {
      const qty = qtyLabel(line);
      const name = lineLabel(line);
      drawText(`${qty}  ×  ${name}`, { indent: 12, size: 11 });
    }
  }

  return pdf.save();
}
