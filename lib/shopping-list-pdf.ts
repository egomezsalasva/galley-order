import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkitModule from "@pdf-lib/fontkit";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import type { IncomingOrder, IncomingOrderLine } from "./types";

const NO_PROVIDER_KEY = "__none__";
const PAGE_WIDTH = 595.28; // A4
const PAGE_HEIGHT = 841.89;
const MARGIN = 48;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

const TITLE_SIZE = 14;
const PROVIDER_SIZE = 10;
const ITEM_SIZE = 8;
const META_SIZE = 8;
/** Extra space under supplier headings before their lines. */
const PROVIDER_MARGIN_BOTTOM = 5;
/** Empty pickup checkbox beside each product line. */
const CHECKBOX_SIZE = 7;
const CHECKBOX_GAP = 6;
const ITEM_INDENT = 12;

const LOGO_PATH = "public/galley-order-logo-dark.png";
const LOGO_HEIGHT = 18;
const LOGO_GAP = 16;

const SUISSE_REGULAR = "public/fonts/SuisseIntl-Regular.ttf";
const SUISSE_BOLD = "public/fonts/SuisseIntl-Bold.otf";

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

/** Prefer the client message entry over any catalog product match. */
function lineLabel(line: IncomingOrderLine): string {
  return line.raw?.trim() || line.query?.trim() || "Untitled item";
}

/** Title-case supplier labels (e.g. "lácteos del sur" → "Lácteos Del Sur"). */
function capitalizeLabel(label: string): string {
  return label
    .trim()
    .toLocaleLowerCase("es")
    .replace(/(^|[\s/-])(\S)/g, (_, sep: string, ch: string) => {
      return `${sep}${ch.toLocaleUpperCase("es")}`;
    });
}

function groupLinesBySupplier(lines: IncomingOrderLine[]): SupplierGroup[] {
  const groups = new Map<string, SupplierGroup>();

  for (const line of lines) {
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

function resolveFontkit():
  | Parameters<PDFDocument["registerFontkit"]>[0]
  | null {
  const mod = fontkitModule as {
    create?: unknown;
    default?: { create?: unknown };
  };
  if (typeof mod?.create === "function") {
    return mod as Parameters<PDFDocument["registerFontkit"]>[0];
  }
  if (typeof mod?.default?.create === "function") {
    return mod.default as Parameters<PDFDocument["registerFontkit"]>[0];
  }
  return null;
}

async function embedSuissePair(
  pdf: PDFDocument,
): Promise<{ regular: PDFFont; bold: PDFFont } | null> {
  const fontkit = resolveFontkit();
  if (!fontkit) {
    console.error("[shopping-list-pdf] @pdf-lib/fontkit unavailable");
    return null;
  }

  try {
    pdf.registerFontkit(fontkit);
    const [regularBytes, boldBytes] = await Promise.all([
      readFile(path.join(process.cwd(), SUISSE_REGULAR)),
      readFile(path.join(process.cwd(), SUISSE_BOLD)),
    ]);
    // Bold OTF breaks under fontkit subsetting (garbled glyphs in Preview).
    const [regular, bold] = await Promise.all([
      pdf.embedFont(regularBytes, { subset: true }),
      pdf.embedFont(boldBytes, { subset: false }),
    ]);
    return { regular, bold };
  } catch (error) {
    console.error("[shopping-list-pdf] Suisse Intl embed failed:", error);
    return null;
  }
}

export async function buildShoppingListPdf(
  input: ShoppingListPdfInput,
): Promise<Uint8Array> {
  const { order, clientName } = input;
  const pdf = await PDFDocument.create();
  const suisse = await embedSuissePair(pdf);
  const font =
    suisse?.regular ?? (await pdf.embedFont(StandardFonts.Helvetica));
  const fontBold =
    suisse?.bold ?? (await pdf.embedFont(StandardFonts.HelveticaBold));

  let page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  let logoWidth = 0;
  try {
    const logoBytes = await readFile(path.join(process.cwd(), LOGO_PATH));
    const logo = await pdf.embedPng(logoBytes);
    logoWidth = (LOGO_HEIGHT * logo.width) / logo.height;
    page.drawImage(logo, {
      x: PAGE_WIDTH - MARGIN - logoWidth,
      y: PAGE_HEIGHT - MARGIN - LOGO_HEIGHT,
      width: logoWidth,
      height: LOGO_HEIGHT,
    });
  } catch (error) {
    console.error("[shopping-list-pdf] logo embed failed:", error);
  }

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
      marginBottom?: number;
      maxWidth?: number;
    } = {},
  ) {
    const size = opts.size ?? META_SIZE;
    const useFont = opts.bold ? fontBold : font;
    const indent = opts.indent ?? 0;
    const maxWidth = opts.maxWidth ?? CONTENT_WIDTH - indent;
    const lines = wrapText(text, useFont, size, maxWidth);
    for (const line of lines) {
      ensureSpace(size + 3);
      page.drawText(line, {
        x: MARGIN + indent,
        y: y - size,
        size,
        font: useFont,
        color: opts.color ?? rgb(0.1, 0.12, 0.15),
      });
      y -= size + 3;
    }
    if (opts.marginBottom && opts.marginBottom > 0) {
      ensureSpace(opts.marginBottom);
      y -= opts.marginBottom;
    }
  }

  function drawGap(amount = 10) {
    ensureSpace(amount);
    y -= amount;
  }

  function drawItemLine(text: string) {
    const textIndent = ITEM_INDENT + CHECKBOX_SIZE + CHECKBOX_GAP;
    const maxWidth = CONTENT_WIDTH - textIndent;
    const lines = wrapText(text, font, ITEM_SIZE, maxWidth);
    const bandHeight = Math.max(CHECKBOX_SIZE, ITEM_SIZE);
    const lineStep = bandHeight + 5;
    ensureSpace(lineStep);

    // Share one vertical midpoint so box and label are center-aligned.
    const midY = y - bandHeight / 2;
    const boxY = midY - CHECKBOX_SIZE / 2;
    const textBaseline = midY - ITEM_SIZE / 2 + 1;
    page.drawRectangle({
      x: MARGIN + ITEM_INDENT,
      y: boxY,
      width: CHECKBOX_SIZE,
      height: CHECKBOX_SIZE,
      borderColor: rgb(0.35, 0.38, 0.42),
      borderWidth: 0.75,
    });

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      if (i === 0) {
        page.drawText(line, {
          x: MARGIN + textIndent,
          y: textBaseline,
          size: ITEM_SIZE,
          font,
          color: rgb(0.1, 0.12, 0.15),
        });
        y -= lineStep;
      } else {
        ensureSpace(ITEM_SIZE + 5);
        page.drawText(line, {
          x: MARGIN + textIndent,
          y: y - ITEM_SIZE,
          size: ITEM_SIZE,
          font,
          color: rgb(0.1, 0.12, 0.15),
        });
        y -= ITEM_SIZE + 5;
      }
    }
  }

  const titleName = clientName?.trim() || "Unknown client";
  const titleMaxWidth =
    logoWidth > 0
      ? Math.max(120, CONTENT_WIDTH - logoWidth - LOGO_GAP)
      : CONTENT_WIDTH;
  drawText(`${titleName} [${order.id}]`, {
    size: TITLE_SIZE,
    bold: true,
    maxWidth: titleMaxWidth,
  });
  drawGap(6);

  drawText(`Client: ${titleName}`, { size: META_SIZE });
  if (order.att?.trim()) {
    drawText(`Attn: ${order.att.trim()}`, { size: META_SIZE });
  }
  if (order.department?.trim()) {
    drawText(`Department: ${order.department.trim()}`, { size: META_SIZE });
  }
  if (order.crewOrGuests === "crew") {
    drawText("For: Crew", { size: META_SIZE });
  }
  if (order.crewOrGuests === "guests") {
    drawText("For: Guests", { size: META_SIZE });
  }
  if (order.reference?.trim()) {
    drawText(`Ref: ${order.reference.trim()}`, { size: META_SIZE });
  }
  if (order.deliveryLocation?.trim()) {
    drawText(`Delivery: ${order.deliveryLocation.trim()}`, { size: META_SIZE });
  }
  const due = formatDue(order.deliveryDueDate, order.deliveryDueTime);
  if (due) drawText(`Due: ${due}`, { size: META_SIZE });

  drawGap(14);

  const groups = groupLinesBySupplier(order.lines);
  if (groups.length === 0) {
    drawText("No lines on this shopping list.", {
      size: META_SIZE,
      color: rgb(0.4, 0.45, 0.5),
    });
  } else {
    for (const group of groups) {
      drawGap(10);
      drawText(capitalizeLabel(group.label), {
        size: PROVIDER_SIZE,
        bold: true,
        marginBottom: PROVIDER_MARGIN_BOTTOM,
      });
      for (const line of group.lines) {
        drawItemLine(lineLabel(line));
      }
    }
  }

  return pdf.save();
}
