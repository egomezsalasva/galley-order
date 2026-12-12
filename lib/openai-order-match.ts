import OpenAI from "openai";
import { resolveAiModel } from "./ai-models";
import {
  matchProductFuzzy,
  type ParsedOrderLine,
  type ProductMatch,
} from "./parse-order-message";
import type { Product } from "./types";

export type LineMatchResult = {
  match: ProductMatch | null;
  /** Quantity suggested by the LLM; null if omitted / invalid. */
  quantity: number | null;
};

function getClient(): OpenAI | null {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;
  return new OpenAI({ apiKey });
}

function catalogPayload(products: Product[]) {
  return products.map((product) => ({
    id: product.id,
    name: product.name,
    description: product.description?.trim() || null,
  }));
}

function fuzzyMatchAll(
  lines: ParsedOrderLine[],
  products: Product[],
): LineMatchResult[] {
  return lines.map((line) => ({
    match: matchProductFuzzy(line.query, products),
    quantity: null,
  }));
}

function parseQuantity(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return value;
  }
  if (typeof value === "string" && value.trim()) {
    const num = Number(value.trim().replace(",", "."));
    if (Number.isFinite(num) && num > 0) return num;
  }
  return null;
}

function parseMatchResponse(
  content: string,
  queryCount: number,
  productsById: Map<string, Product>,
): {
  byIndex: Map<number, { match: ProductMatch | null; quantity: number | null }>;
} | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content) as unknown;
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const matches = (parsed as { matches?: unknown }).matches;
  if (!Array.isArray(matches)) return null;

  const byIndex = new Map<
    number,
    { match: ProductMatch | null; quantity: number | null }
  >();
  for (const row of matches) {
    if (!row || typeof row !== "object") continue;
    const queryIndex = Number((row as { queryIndex?: unknown }).queryIndex);
    if (
      !Number.isInteger(queryIndex) ||
      queryIndex < 0 ||
      queryIndex >= queryCount
    ) {
      continue;
    }
    const quantity = parseQuantity((row as { quantity?: unknown }).quantity);
    const productIdRaw = (row as { productId?: unknown }).productId;
    if (productIdRaw == null || productIdRaw === "") {
      byIndex.set(queryIndex, { match: null, quantity });
      continue;
    }
    if (typeof productIdRaw !== "string") {
      byIndex.set(queryIndex, { match: null, quantity });
      continue;
    }
    const product = productsById.get(productIdRaw);
    byIndex.set(queryIndex, {
      match: product
        ? { productId: product.id, productName: product.name }
        : null,
      quantity,
    });
  }

  return { byIndex };
}

/** Prefer a valid LLM quantity; otherwise keep the local parser value. */
export function combineQuantity(
  localQuantity: number | null,
  llmQuantity: number | null,
): number {
  if (llmQuantity != null && Number.isFinite(llmQuantity) && llmQuantity > 0) {
    return llmQuantity;
  }
  if (
    localQuantity != null &&
    Number.isFinite(localQuantity) &&
    localQuantity > 0
  ) {
    return localQuantity;
  }
  return 1;
}

/**
 * Map order lines to catalog products via LLM, and extract quantities.
 * Local quantity hints are sent as context; LLM quantity wins when valid.
 * Falls back to fuzzy product matching (no LLM qty) if the API is unavailable.
 */
export async function matchOrderQueriesWithLlm(
  lines: ParsedOrderLine[],
  products: Product[],
  model?: unknown,
): Promise<LineMatchResult[]> {
  if (lines.length === 0) return [];

  const client = getClient();
  if (!client || products.length === 0) {
    return fuzzyMatchAll(lines, products);
  }

  const productsById = new Map(
    products.map((product) => [product.id, product]),
  );
  const catalog = catalogPayload(products);
  const queryList = lines.map((line, queryIndex) => ({
    queryIndex,
    raw: line.raw,
    query: line.query,
    quantityHint: line.quantity,
  }));

  try {
    const completion = await client.chat.completions.create({
      model: resolveAiModel(model),
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `You match yacht galley order line items to a product catalog and read quantities.

Rules:
- For each line, pick the single best catalog product id, or null if none fits.
- Only use product ids from the provided catalog. Never invent ids.
- Prefer exact or close name matches; use description when helpful.
- Also extract quantity from the raw line (Spanish/English). Examples: "x 2 ud", "2x", "3 uds", "(4)", "x2".
- quantityHint is from a local parser — use it when the raw line is ambiguous, but correct it when the raw line clearly shows another amount.
- If no quantity is stated, use 1.
- Lines may be Spanish or English, informal, abbreviated, or misspelled.
- Return JSON only: {"matches":[{"queryIndex":0,"productId":"id-or-null","quantity":2}, ...]}
- Include every queryIndex exactly once.`,
        },
        {
          role: "user",
          content: JSON.stringify({
            lines: queryList,
            catalog,
          }),
        },
      ],
    });

    const text = completion.choices[0]?.message?.content?.trim() ?? "";
    const parsed = parseMatchResponse(text, lines.length, productsById);
    if (!parsed) {
      return fuzzyMatchAll(lines, products);
    }

    return lines.map((line, index) => {
      if (!parsed.byIndex.has(index)) {
        return {
          match: matchProductFuzzy(line.query, products),
          quantity: null,
        };
      }
      const row = parsed.byIndex.get(index)!;
      return {
        match: row.match,
        quantity: row.quantity,
      };
    });
  } catch {
    return fuzzyMatchAll(lines, products);
  }
}
