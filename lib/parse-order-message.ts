import type { IncomingOrderLine, Product } from "./types";

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseLine(raw: string): { quantity: number | null; query: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { quantity: null, query: "" };

  const patterns: RegExp[] = [
    /^(\d+(?:[.,]\d+)?)\s*[x×]\s*(.+)$/i,
    /^(.+?)\s*[x×]\s*(\d+(?:[.,]\d+)?)$/i,
    /^\(\s*(\d+(?:[.,]\d+)?)\s*\)\s*(.+)$/i,
    /^(.+?)\s*\(\s*(\d+(?:[.,]\d+)?)\s*\)$/i,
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
      return { quantity: aNum, query: b.trim() };
    }
    if (Number.isFinite(bNum) && !Number.isFinite(aNum)) {
      return { quantity: bNum, query: a.trim() };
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

function matchProduct(
  query: string,
  products: Product[],
): { productId: string; productName: string } | null {
  const queryNorm = normalize(query);
  if (!queryNorm) return null;

  let best: { product: Product; score: number } | null = null;
  for (const product of products) {
    const nameScore = scoreMatch(queryNorm, normalize(product.name));
    const descScore = product.description
      ? scoreMatch(queryNorm, normalize(product.description)) * 0.5
      : 0;
    const score = Math.max(nameScore, descScore);
    if (score <= 0) continue;
    if (!best || score > best.score) best = { product, score };
  }

  if (!best || best.score < 100) return null;
  return { productId: best.product.id, productName: best.product.name };
}

export function parseOrderMessage(
  message: string,
  products: Product[],
): IncomingOrderLine[] {
  const lines = message.split(/\r?\n/);
  const result: IncomingOrderLine[] = [];

  for (const rawLine of lines) {
    const raw = rawLine.trim();
    if (!raw) continue;
    // skip pure separators / greetings-ish very short lines without letters
    if (!/[a-zA-ZáéíóúñÁÉÍÓÚÑ]/.test(raw)) continue;

    const { quantity, query } = parseLine(raw);
    if (!query) continue;

    const matched = matchProduct(query, products);
    result.push({
      raw,
      quantity,
      query,
      productId: matched?.productId ?? null,
      productName: matched?.productName ?? null,
      matched: Boolean(matched),
      providerId: null,
      providerName: null,
      purchasePrice: null,
      sellingPrice: null,
      purchaseRecordedAt: null,
    });
  }

  return result;
}
