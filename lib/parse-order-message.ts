import type { IncomingOrderLine, Product } from "./types";

export type ParsedOrderLine = {
  raw: string;
  quantity: number | null;
  query: string;
};

export type ProductMatch = {
  productId: string;
  productName: string;
};

export function normalizeOrderLineRaw(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Count / pack units often written after qty (e.g. "x 2 ud"). */
const QTY_UNIT = "(?:ud|uds|u|unidad|unidades|pc|pcs|piece|pieces|caja|cajas)";

function cleanQuery(text: string): string {
  return text
    .replace(new RegExp(`^(?:${QTY_UNIT})\\s+`, "i"), "")
    .replace(new RegExp(`\\s+(?:${QTY_UNIT})$`, "i"), "")
    .replace(/\s*[x×]\s*$/i, "")
    .replace(/^\s*[x×]\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseLine(raw: string): { quantity: number | null; query: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { quantity: null, query: "" };

  const patterns: RegExp[] = [
    // 2x item / 2 x item
    new RegExp(`^(\\d+(?:[.,]\\d+)?)\\s*[x×]\\s*(.+)$`, "i"),
    // x 2 ud item / x2 item
    new RegExp(
      `^[x×]\\s*(\\d+(?:[.,]\\d+)?)(?:\\s*${QTY_UNIT})?\\s+(.+)$`,
      "i",
    ),
    // item x 2 / item x 2 ud / item x2 ud
    new RegExp(
      `^(.+?)\\s*[x×]\\s*(\\d+(?:[.,]\\d+)?)(?:\\s*${QTY_UNIT})?$`,
      "i",
    ),
    // (2) item / item (2)
    /^\(\s*(\d+(?:[.,]\d+)?)\s*\)\s*(.+)$/i,
    /^(.+?)\s*\(\s*(\d+(?:[.,]\d+)?)\s*\)$/i,
    // 2 ud item / 2uds item
    new RegExp(`^(\\d+(?:[.,]\\d+)?)\\s*${QTY_UNIT}\\s+(.+)$`, "i"),
    // item 2 ud
    new RegExp(`^(.+?)\\s+(\\d+(?:[.,]\\d+)?)\\s*${QTY_UNIT}$`, "i"),
    // 2 item (qty first, no unit)
    /^(\d+(?:[.,]\d+)?)\s+(.+)$/i,
  ];

  for (const pattern of patterns) {
    const match = trimmed.match(pattern);
    if (!match) continue;
    const a = match[1];
    const b = match[2];
    const aNum = Number(String(a).replace(",", "."));
    const bNum = Number(String(b).replace(",", "."));
    if (Number.isFinite(aNum) && !Number.isFinite(bNum)) {
      const query = cleanQuery(b);
      if (!query) continue;
      return { quantity: aNum, query };
    }
    if (Number.isFinite(bNum) && !Number.isFinite(aNum)) {
      const query = cleanQuery(a);
      if (!query) continue;
      return { quantity: bNum, query };
    }
  }

  // No quantity in the line → assume 1.
  return { quantity: 1, query: trimmed };
}

function scoreMatch(queryNorm: string, productNorm: string): number {
  if (!queryNorm || !productNorm) return 0;
  if (queryNorm === productNorm) return 1000 + productNorm.length;
  if (queryNorm.includes(productNorm)) return 500 + productNorm.length;
  if (productNorm.includes(queryNorm) && queryNorm.length >= 4) {
    return 300 + queryNorm.length;
  }

  const queryTokens = new Set(queryNorm.split(" ").filter(Boolean));
  const productTokens = productNorm.split(" ").filter(Boolean);
  if (productTokens.length === 0) return 0;
  const overlap = productTokens.filter((t) => queryTokens.has(t)).length;
  if (overlap === 0) return 0;
  const ratio = overlap / productTokens.length;
  if (ratio < 0.6) return 0;
  return Math.round(100 * ratio) + productNorm.length;
}

/** Deterministic fuzzy matcher — used as LLM fallback. */
export function matchProductFuzzy(
  query: string,
  products: Product[],
): ProductMatch | null {
  const queryNorm = normalizeOrderLineRaw(query);
  if (!queryNorm) return null;

  let best: { product: Product; score: number } | null = null;
  for (const product of products) {
    const nameScore = scoreMatch(
      queryNorm,
      normalizeOrderLineRaw(product.name),
    );
    const descScore = product.description
      ? scoreMatch(queryNorm, normalizeOrderLineRaw(product.description)) * 0.5
      : 0;
    const score = Math.max(nameScore, descScore);
    if (score <= 0) continue;
    if (!best || score > best.score) best = { product, score };
  }

  if (!best || best.score < 100) return null;
  return { productId: best.product.id, productName: best.product.name };
}

export function parseOrderLines(message: string): ParsedOrderLine[] {
  const lines = message.split(/\r?\n/);
  const result: ParsedOrderLine[] = [];

  for (const rawLine of lines) {
    const raw = rawLine.trim();
    if (!raw) continue;
    // skip pure separators / greetings-ish very short lines without letters
    if (!/[a-zA-ZáéíóúñÁÉÍÓÚÑ]/.test(raw)) continue;

    const { quantity, query } = parseLine(raw);
    if (!query) continue;

    result.push({ raw, quantity, query });
  }

  return result;
}

export function buildFreshOrderLine(
  parsed: ParsedOrderLine,
  match: ProductMatch | null,
  quantity: number | null = parsed.quantity,
  category: { id: string; name: string } | null = null,
): IncomingOrderLine {
  return {
    raw: parsed.raw,
    quantity,
    query: parsed.query,
    productId: match?.productId ?? null,
    productName: match?.productName ?? null,
    matched: Boolean(match),
    categoryId: category?.id ?? null,
    categoryName: category?.name ?? null,
    supplierId: null,
    supplierName: null,
    purchasePrice: null,
    sellingPrice: null,
    purchaseRecordedAt: null,
  };
}

/** Sync parse + fuzzy match (legacy / fallback path). */
export function parseOrderMessage(
  message: string,
  products: Product[],
): IncomingOrderLine[] {
  return parseOrderLines(message).map((parsed) =>
    buildFreshOrderLine(parsed, matchProductFuzzy(parsed.query, products)),
  );
}
