import OpenAI from "openai";
import { resolveAiModel } from "./ai-models";
import {
  buildCategoryTree,
  flattenCategoryTree,
  getCategories,
} from "./categories-store";
import {
  isMeatLikeCategory,
  isMushroomText,
  matchCategoryByKeywords,
  matchCategoryFuzzy,
} from "./category-match";
import { applyDefaultSuppliers } from "./order-line-suppliers";
import { getPreferredSupplierIdsByPurchaseHistory } from "./product-suppliers-price-history-store";
import { getProductSuppliers } from "./product-suppliers-store";
import { getSuppliers } from "./suppliers-store";
import type {
  IncomingOrderLine,
  ProductCategory,
  ProductSupplier,
} from "./types";

function getClient(): OpenAI | null {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;
  return new OpenAI({ apiKey });
}

function lineMatchText(line: IncomingOrderLine): string {
  return (line.productName ?? line.query ?? line.raw).trim();
}

function withCategory(
  line: IncomingOrderLine,
  category: ProductCategory | null,
): IncomingOrderLine {
  return {
    ...line,
    categoryId: category?.id ?? null,
    categoryName: category?.name ?? null,
  };
}

function resolveLocalCategory(
  line: IncomingOrderLine,
  categories: ProductCategory[],
): ProductCategory | null {
  const byId = new Map(categories.map((row) => [row.id, row]));
  const text = lineMatchText(line);
  const keyword = matchCategoryByKeywords(text, categories);
  if (keyword) return keyword;

  const existing =
    line.categoryId && byId.has(line.categoryId)
      ? byId.get(line.categoryId)!
      : null;

  // Never keep mushrooms under Meat from a prior LLM mistake.
  if (existing && isMushroomText(text) && isMeatLikeCategory(existing)) {
    return null;
  }

  if (existing) return existing;
  return matchCategoryFuzzy(text, categories);
}

/** Fill missing categoryId/name via fuzzy + keywords, then LLM for leftovers. */
export async function attachCategoriesToLines(
  lines: IncomingOrderLine[],
  categories: ProductCategory[],
  options: { useLlm?: boolean } = {},
): Promise<IncomingOrderLine[]> {
  const useLlm = options.useLlm !== false;
  if (categories.length === 0) {
    return lines.map((line) => withCategory(line, null));
  }

  const byId = new Map(categories.map((row) => [row.id, row]));
  let next = lines.map((line) => {
    // Staff / Boss manual category picks must survive keyword/LLM re-attach.
    if (line.categoryLocked && line.categoryId && byId.has(line.categoryId)) {
      return {
        ...line,
        categoryName: byId.get(line.categoryId)!.name,
      };
    }

    const text = lineMatchText(line);
    const previous =
      line.categoryId && byId.has(line.categoryId)
        ? byId.get(line.categoryId)!
        : null;
    const category = resolveLocalCategory(line, categories);
    const cleared = withCategory(line, category);
    // Drop meat provider that came from a wrong mushroom→Meat classification.
    if (
      !line.purchaseRecordedAt &&
      isMushroomText(text) &&
      previous &&
      isMeatLikeCategory(previous)
    ) {
      return {
        ...cleared,
        supplierId: null,
        supplierName: null,
        purchasePrice: null,
        sellingPrice: null,
      };
    }
    return cleared;
  });

  const needLlmIndexes = next
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => !line.categoryId && !line.categoryLocked);

  if (useLlm && needLlmIndexes.length > 0) {
    const client = getClient();
    if (client) {
      const flat = flattenCategoryTree(buildCategoryTree(categories));
      const categoryCatalog = flat.map((row) => ({
        id: row.id,
        name: row.name,
        path: row.pathLabel,
      }));

      try {
        const completion = await client.chat.completions.create({
          model: resolveAiModel(undefined),
          temperature: 0,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content: `You assign yacht galley order lines to the most specific matching product category.

Rules:
- Only use category ids from the provided list. Never invent ids.
- Prefer specific leaves when clear (Mango over Fruit; Fish over Fish & Seafood).
- Fruit examples: kiwi, manzana, pera, naranja, plátano → Fruit or Tropical Fruit when that fits.
- Tropical examples: mango, aguacate, papaya, piña, kiwi → Tropical Fruit if present, else Fruit.
- Berries: arándano, frambuesa, fresa → Berries.
- Herbs (perejil, cebollino, albahaca, cilantro): use Herbs/Hierbas if present, else Vegetables.
- Vegetables (tomate, lechuga, pepino, remolacha, rúcula): use Vegetables/Verdura if present; if the only produce category is Fruit, use Fruit.
- Mushrooms (champiñón): Vegetables/Mushrooms if present — never Meat.
- Seafood: lubina, dorada, salmón → Fish; gambas → Seafood.
- Never put mushrooms, cheese, dairy, or herbs under Meat.
- Return null only when truly unrelated (e.g. cheese with no Dairy category).
- Return JSON only: {"matches":[{"index":0,"categoryId":"id-or-null"}, ...]}
- Include every index exactly once.`,
            },
            {
              role: "user",
              content: JSON.stringify({
                lines: needLlmIndexes.map(({ line, index }) => ({
                  index,
                  raw: line.raw,
                  query: line.query,
                  productName: line.productName,
                })),
                categories: categoryCatalog,
              }),
            },
          ],
        });

        const text = completion.choices[0]?.message?.content?.trim() ?? "";
        const parsed = JSON.parse(text) as {
          matches?: Array<{ index?: unknown; categoryId?: unknown }>;
        };
        if (Array.isArray(parsed.matches)) {
          const updated = [...next];
          for (const row of parsed.matches) {
            const index = Number(row.index);
            if (
              !Number.isInteger(index) ||
              index < 0 ||
              index >= updated.length
            ) {
              continue;
            }
            const categoryId =
              typeof row.categoryId === "string" && byId.has(row.categoryId)
                ? row.categoryId
                : null;
            if (!categoryId) continue;
            updated[index] = withCategory(
              updated[index]!,
              byId.get(categoryId)!,
            );
          }
          next = updated;
        }
      } catch {
        /* keep local matches */
      }
    }
  }

  // Final keyword pass for anything still empty (covers LLM nulls like kiwi).
  return next.map((line) => {
    if (line.categoryLocked && line.categoryId) return line;
    if (line.categoryId) return line;
    const category = matchCategoryByKeywords(lineMatchText(line), categories);
    return category ? withCategory(line, category) : line;
  });
}

/** Load categories + catalog, attach categories, apply providers. */
export async function resolveOrderLineDefaults(
  lines: IncomingOrderLine[],
  productSuppliers?: ProductSupplier[],
  options: { useLlm?: boolean } = {},
): Promise<IncomingOrderLine[]> {
  const [suppliers, categories, catalog, preferredSupplierByProduct] =
    await Promise.all([
      productSuppliers
        ? Promise.resolve(productSuppliers)
        : getProductSuppliers(),
      getCategories(),
      getSuppliers(),
      getPreferredSupplierIdsByPurchaseHistory(),
    ]);

  const withCategories = await attachCategoriesToLines(lines, categories, {
    useLlm: options.useLlm,
  });

  return applyDefaultSuppliers(withCategories, suppliers, {
    categories,
    catalogSuppliers: catalog.map((row) => ({
      id: row.id,
      name: row.name,
    })),
    preferredSupplierByProduct,
  });
}
