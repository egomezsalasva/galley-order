import { buildCategoryTree, flattenCategoryTree } from "./categories-store";
import { normalizeOrderLineRaw } from "./parse-order-message";
import type { ProductCategory } from "./types";

function scoreMatch(queryNorm: string, targetNorm: string): number {
  if (!queryNorm || !targetNorm) return 0;
  if (queryNorm === targetNorm) return 1000 + targetNorm.length;
  if (queryNorm.includes(targetNorm) && targetNorm.length >= 3) {
    return 500 + targetNorm.length;
  }
  if (targetNorm.includes(queryNorm) && queryNorm.length >= 4) {
    return 300 + queryNorm.length;
  }

  const queryTokens = queryNorm.split(" ").filter(Boolean);
  const targetTokens = targetNorm.split(" ").filter(Boolean);
  if (targetTokens.length === 0 || queryTokens.length === 0) return 0;

  let bestToken = 0;
  for (const queryToken of queryTokens) {
    if (queryToken.length < 3) continue;
    for (const targetToken of targetTokens) {
      if (targetToken.length < 3) continue;
      if (queryToken === targetToken) {
        bestToken = Math.max(bestToken, 800 + targetToken.length);
      } else if (
        queryToken.includes(targetToken) ||
        targetToken.includes(queryToken)
      ) {
        bestToken = Math.max(
          bestToken,
          400 + Math.min(queryToken.length, targetToken.length),
        );
      }
    }
  }
  if (bestToken > 0) return bestToken;

  const querySet = new Set(queryTokens);
  const overlap = targetTokens.filter((token) => querySet.has(token)).length;
  if (overlap === 0) return 0;
  const ratio = overlap / targetTokens.length;
  if (ratio < 0.5) return 0;
  return Math.round(100 * ratio) + targetNorm.length;
}

/**
 * Keyword heuristics for common Spanish/English produce when names
 * don't overlap category labels (e.g. kiwi → Fruit).
 * `prefer` is an ordered list of category name fragments to look for.
 */
const CATEGORY_KEYWORD_RULES: Array<{
  pattern: RegExp;
  prefer: string[];
}> = [
  {
    pattern:
      /\b(arandan|blueberry|frambuesa|raspberry|fresa|strawberry|mora|grosella)\w*/i,
    prefer: ["berr", "fruit"],
  },
  {
    pattern:
      /\b(mango|aguacate|avocado|papaya|maracuy|passion|pi[nñ]a|pineapple|coco|guayaba|lichi|lychee|kiwi)\w*/i,
    prefer: ["tropical", "fruit"],
  },
  {
    pattern:
      /\b(manzana|apple|pera|pear|naranja|orange|limon|lemon|lima|lime|uva|grape|melon|sand[ií]a|watermelon|ciruela|plum|melocoton|peach|albaricoque|apricot|higo|fig|granada|pomegranate|caqui|persimmon|pomelo|grapefruit|mandarina|clementina|cereza|cherry|pl[aá]tano|banana)\w*/i,
    prefer: ["fruit"],
  },
  {
    // Mushrooms are never meat; only map if a veg/fungi category exists.
    pattern:
      /\b(champi[nñ]\w*|mushroom\w*|setas?|portobello|shiitake|oyster\s*mushroom)\b/i,
    prefer: ["veget", "verdura", "hortal", "seta", "fung", "mushroom"],
  },
  {
    pattern:
      /\b(perejil|parsley|cebollino|chive|albahaca|basil|cilantro|coriander|eneldo|dill|romero|rosemary|tomillo|thyme|menta|mint|oregano|hierbabuena|estragon|tarragon|laurel|bay\s*leaf)\w*/i,
    prefer: ["herb", "hierba", "aromatic", "veget", "verdura"],
  },
  {
    pattern:
      /\b(tomate|tomato|pepino|cucumber|lechuga|lettuce|r[uú]cula|arugula|cebolla|onion|ajo|garlic|pimiento|pepper|zanahoria|carrot|calabacin|zucchini|berenjena|eggplant|patata|potato|remolacha|beet|espinaca|spinach|apio|celery|puerro|leek|pak\s*choy|bok)\w*/i,
    prefer: ["veget", "verdura", "hortal", "fruit"],
  },
  {
    pattern:
      /\b(lubina|dorada|salmon|salm[oó]n|at[uú]n|tuna|bacalao|merluza|rape|rodaballo|lenguado|boqueron|sardina|trucha|pescado|fish)\w*/i,
    prefer: ["fish", "seafood", "marisco"],
  },
  {
    pattern:
      /\b(gamba|langostino|mejill[oó]n|ostra|calamar|pulpo|sepia|marisco|seafood|crab|shrimp)\w*/i,
    prefer: ["seafood", "marisco", "fish"],
  },
  {
    pattern:
      /\b(ternera|vacuno|cerdo|pork|cordero|lamb|pollo|chicken|pavo|turkey|carne|meat|solomillo|entrecot|chuleta)\w*/i,
    prefer: ["meat", "carne"],
  },
];

const MUSHROOM_PATTERN =
  /\b(champi[nñ]\w*|mushroom\w*|setas?|portobello|shiitake|oyster\s*mushroom)\b/i;

export function isMushroomText(text: string): boolean {
  const haystack = normalizeOrderLineRaw(text);
  return MUSHROOM_PATTERN.test(haystack) || MUSHROOM_PATTERN.test(text);
}

export function isMeatLikeCategory(category: ProductCategory): boolean {
  const name = normalizeOrderLineRaw(category.name);
  return (
    name.includes("meat") ||
    name.includes("carne") ||
    name.includes("vacuno") ||
    name.includes("cerdo") ||
    name.includes("pollo")
  );
}

function findCategoryByNamePrefer(
  categories: ProductCategory[],
  prefer: string[],
): ProductCategory | null {
  const normalized = categories.map((category) => ({
    category,
    name: normalizeOrderLineRaw(category.name),
  }));
  for (const fragment of prefer) {
    const needle = normalizeOrderLineRaw(fragment);
    if (!needle) continue;
    const hit = normalized.find((row) => row.name.includes(needle));
    if (hit) return hit.category;
  }
  return null;
}

/** Keyword-based category match (kiwi → Fruit, tomate → Vegetables/Fruit, …). */
export function matchCategoryByKeywords(
  text: string,
  categories: ProductCategory[],
): ProductCategory | null {
  if (categories.length === 0) return null;
  const haystack = normalizeOrderLineRaw(text);
  if (!haystack) return null;

  for (const rule of CATEGORY_KEYWORD_RULES) {
    if (!rule.pattern.test(haystack) && !rule.pattern.test(text)) continue;
    const hit = findCategoryByNamePrefer(categories, rule.prefer);
    if (hit) return hit;
  }
  return null;
}

/**
 * Fuzzy-match order text / product name to a catalog category.
 * Prefers deeper (more specific) categories on score ties.
 */
export function matchCategoryFuzzy(
  text: string,
  categories: ProductCategory[],
): ProductCategory | null {
  if (categories.length === 0) return null;
  const queryNorm = normalizeOrderLineRaw(text);
  if (!queryNorm) return null;

  const flat = flattenCategoryTree(buildCategoryTree(categories));
  let best: {
    category: ProductCategory;
    score: number;
    depth: number;
  } | null = null;

  for (const row of flat) {
    const nameNorm = normalizeOrderLineRaw(row.name);
    const pathNorm = normalizeOrderLineRaw(row.pathLabel.replace(/\//g, " "));
    const score = Math.max(
      scoreMatch(queryNorm, nameNorm),
      scoreMatch(queryNorm, pathNorm) * 0.85,
    );
    if (score <= 0) continue;
    if (
      !best ||
      score > best.score ||
      (score === best.score && row.depth > best.depth)
    ) {
      best = {
        category: {
          id: row.id,
          name: row.name,
          parentId: row.parentId,
          defaultSupplierId: row.defaultSupplierId,
          sortOrder: row.sortOrder,
        },
        score,
        depth: row.depth,
      };
    }
  }

  if (!best || best.score < 300) return null;
  return best.category;
}

/** Walk parents until a default provider is found. */
export function resolveInheritedDefaultSupplierId(
  category: ProductCategory | null | undefined,
  categories: ProductCategory[],
): string | null {
  if (!category) return null;
  const byId = new Map(categories.map((row) => [row.id, row]));
  let current: ProductCategory | undefined = category;
  const seen = new Set<string>();
  while (current) {
    if (seen.has(current.id)) break;
    seen.add(current.id);
    if (current.defaultSupplierId) return current.defaultSupplierId;
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return null;
}

export function categoryPathLabel(
  categoryId: string,
  categories: ProductCategory[],
): string | null {
  const byId = new Map(categories.map((row) => [row.id, row]));
  const parts: string[] = [];
  let current = byId.get(categoryId);
  const seen = new Set<string>();
  while (current) {
    if (seen.has(current.id)) break;
    seen.add(current.id);
    parts.unshift(current.name);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return parts.length > 0 ? parts.join(" / ") : null;
}

/** Walk to the top-level ancestor (or the category itself if already root). */
export function resolveRootCategory(
  categoryId: string,
  categories: ProductCategory[],
): ProductCategory | null {
  const byId = new Map(categories.map((row) => [row.id, row]));
  let current = byId.get(categoryId);
  if (!current) return null;
  const seen = new Set<string>();
  while (current.parentId) {
    if (seen.has(current.id)) break;
    seen.add(current.id);
    const parent = byId.get(current.parentId);
    if (!parent) break;
    current = parent;
  }
  return current;
}
