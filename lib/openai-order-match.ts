import OpenAI from "openai";
import { resolveAiModel } from "./ai-models";
import { buildCategoryTree, flattenCategoryTree } from "./categories-store";
import { matchCategoryByKeywords, matchCategoryFuzzy } from "./category-match";
import {
  matchProductFuzzy,
  type ParsedOrderLine,
  type ProductMatch,
} from "./parse-order-message";
import type { Product, ProductCategory } from "./types";

export type LineMatchResult = {
  match: ProductMatch | null;
  categoryId: string | null;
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

function categoriesPayload(categories: ProductCategory[]) {
  const flat = flattenCategoryTree(buildCategoryTree(categories));
  return flat.map((row) => ({
    id: row.id,
    name: row.name,
    path: row.pathLabel,
  }));
}

function localCategoryId(
  text: string,
  categories: ProductCategory[],
): string | null {
  return (
    matchCategoryFuzzy(text, categories)?.id ??
    matchCategoryByKeywords(text, categories)?.id ??
    null
  );
}

function fuzzyMatchAll(
  lines: ParsedOrderLine[],
  products: Product[],
  categories: ProductCategory[],
): LineMatchResult[] {
  return lines.map((line) => {
    const match = matchProductFuzzy(line.query, products);
    const text = match?.productName ?? line.query;
    return {
      match,
      categoryId: localCategoryId(text, categories),
    };
  });
}

function parseMatchResponse(
  content: string,
  queryCount: number,
  productsById: Map<string, Product>,
  categoriesById: Map<string, ProductCategory>,
): {
  byIndex: Map<
    number,
    {
      match: ProductMatch | null;
      categoryId: string | null;
    }
  >;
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
    {
      match: ProductMatch | null;
      categoryId: string | null;
    }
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
    const productIdRaw = (row as { productId?: unknown }).productId;
    const categoryIdRaw = (row as { categoryId?: unknown }).categoryId;

    let match: ProductMatch | null = null;
    if (typeof productIdRaw === "string" && productIdRaw) {
      const product = productsById.get(productIdRaw);
      if (product) {
        match = { productId: product.id, productName: product.name };
      }
    }

    let categoryId: string | null = null;
    if (typeof categoryIdRaw === "string" && categoryIdRaw) {
      if (categoriesById.has(categoryIdRaw)) categoryId = categoryIdRaw;
    }

    byIndex.set(queryIndex, { match, categoryId });
  }

  return { byIndex };
}

/** Local parser quantity, defaulting to 1. */
export function resolveLocalQuantity(localQuantity: number | null): number {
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
 * Map order lines to catalog products + categories via LLM.
 * Falls back to fuzzy matching if the API is unavailable.
 * Quantity stays with the local parser (not the LLM).
 */
export async function matchOrderQueriesWithLlm(
  lines: ParsedOrderLine[],
  products: Product[],
  options: {
    categories?: ProductCategory[];
    model?: unknown;
  } = {},
): Promise<LineMatchResult[]> {
  if (lines.length === 0) return [];

  const categories = options.categories ?? [];
  const client = getClient();
  if (!client || products.length === 0) {
    return fuzzyMatchAll(lines, products, categories);
  }

  const productsById = new Map(
    products.map((product) => [product.id, product]),
  );
  const categoriesById = new Map(
    categories.map((category) => [category.id, category]),
  );
  const catalog = catalogPayload(products);
  const categoryCatalog = categoriesPayload(categories);
  const queryList = lines.map((line, queryIndex) => ({
    queryIndex,
    raw: line.raw,
    query: line.query,
  }));

  try {
    const completion = await client.chat.completions.create({
      model: resolveAiModel(options.model),
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `You match yacht galley order line items to a product catalog and a nested category tree.

Rules:
- For each line, pick the single best catalog product id, or null if none fits.
- Only use product ids from the provided catalog. Never invent ids.
- Prefer exact or close name matches; use description when helpful.
- Also pick the single best category id from categories (most specific leaf that fits), or null if unsure.
- Only use category ids from the provided categories list. Prefer specific leaves (e.g. Mango over Fruit) when clear.
- Examples: lubina/dorada/salmon → Fish; mango/aguacate/kiwi → Tropical Fruit or Fruit; arándano/frambuesa → Berries; perejil/cebollino → Herbs if present; tomate/lechuga → Vegetables if present, else Fruit.
- Do not extract quantities.
- Lines may be Spanish or English, informal, abbreviated, or misspelled.
- Return JSON only: {"matches":[{"queryIndex":0,"productId":"id-or-null","categoryId":"id-or-null"}, ...]}
- Include every queryIndex exactly once.`,
        },
        {
          role: "user",
          content: JSON.stringify({
            lines: queryList,
            catalog,
            categories: categoryCatalog,
          }),
        },
      ],
    });

    const text = completion.choices[0]?.message?.content?.trim() ?? "";
    const parsed = parseMatchResponse(
      text,
      lines.length,
      productsById,
      categoriesById,
    );
    if (!parsed) {
      return fuzzyMatchAll(lines, products, categories);
    }

    return lines.map((line, index) => {
      if (!parsed.byIndex.has(index)) {
        return fuzzyMatchAll([line], products, categories)[0]!;
      }
      const row = parsed.byIndex.get(index)!;
      let categoryId = row.categoryId;
      if (!categoryId) {
        const matchText = row.match?.productName ?? line.query;
        categoryId = localCategoryId(matchText, categories);
      }
      return {
        match: row.match,
        categoryId,
      };
    });
  } catch {
    return fuzzyMatchAll(lines, products, categories);
  }
}
