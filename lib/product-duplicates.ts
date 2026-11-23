/** Local catalog near-duplicate detection (does not touch Holded). */

const STOPWORDS = new Set([
  "a",
  "an",
  "al",
  "and",
  "de",
  "del",
  "e",
  "el",
  "en",
  "for",
  "la",
  "las",
  "los",
  "o",
  "of",
  "or",
  "the",
  "un",
  "una",
  "with",
  "y",
]);

/** Too common to count as evidence of a duplicate on their own. */
const GENERIC = new Set([
  ...STOPWORDS,
  "aceite",
  "agua",
  "arroz",
  "azucar",
  "baby",
  "beer",
  "bio",
  "black",
  "blanco",
  "blanca",
  "bread",
  "cafe",
  "carne",
  "cerveza",
  "cheese",
  "chicken",
  "cl",
  "coffee",
  "eco",
  "extra",
  "fresco",
  "fresh",
  "fruta",
  "g",
  "girasol",
  "juice",
  "kg",
  "l",
  "lata",
  "leche",
  "loncheado",
  "marinado",
  "meat",
  "milk",
  "mini",
  "ml",
  "natural",
  "oil",
  "oliva",
  "olive",
  "pan",
  "pasta",
  "pollo",
  "premium",
  "pt",
  "queso",
  "rice",
  "rojo",
  "roja",
  "sal",
  "salsa",
  "salt",
  "sauce",
  "seleccion",
  "sugar",
  "sunflower",
  "tea",
  "te",
  "tomate",
  "tomato",
  "u",
  "ud",
  "uds",
  "verde",
  "verdura",
  "vino",
  "virgin",
  "vnr",
  "water",
  "wine",
  "zumo",
]);

/** Pack / unit sizes from a name, normalized (e.g. 50cl, 1.5l). */
function extractSizes(name: string): string[] {
  const text = normalizeProductText(name);
  const sizes: string[] = [];
  for (const match of text.matchAll(/(\d+(?:[.,]\d+)?)(ml|cl|l|kg|g|cm)\b/gi)) {
    const amount = match[1]!.replace(",", ".");
    const unit = match[2]!.toLowerCase();
    sizes.push(`${amount}${unit}`);
  }
  for (const match of text.matchAll(/x\s*(\d+)\s*u\b/gi)) {
    sizes.push(`x${match[1]}u`);
  }
  return [...new Set(sizes)];
}

function sizesConflict(a: string[], b: string[]): boolean {
  if (a.length === 0 || b.length === 0) return false;
  return a.every((size) => !b.includes(size));
}

export function normalizeProductText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[.,;:'"´`]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/(\d)\s+(ml|cl|l|kg|g|u|ud|uds|unidades)\b/gi, "$1$2");
}

/** Compact key from the product name only (spacing / unit variants). */
export function compactProductKey(name: string): string {
  return normalizeProductText(name).replace(/\s+/g, "");
}

function tokenize(text: string): string[] {
  return [
    ...new Set(
      normalizeProductText(text)
        .split(" ")
        .map((t) => t.trim())
        .filter((t) => t.length >= 3 && !STOPWORDS.has(t)),
    ),
  ];
}

export function productTokens(
  name: string,
  description?: string | null,
): string[] {
  return tokenize([name, description ?? ""].filter(Boolean).join(" "));
}

function distinctiveTokens(tokens: string[]): string[] {
  return tokens.filter((t) => !GENERIC.has(t) && !/^\d+[a-z]*$/.test(t));
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 4) return 99;
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0),
  );
  for (let i = 0; i <= m; i++) dp[i]![0] = i;
  for (let j = 0; j <= n; j++) dp[0]![j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i]![j] = Math.min(
        dp[i - 1]![j]! + 1,
        dp[i]![j - 1]! + 1,
        dp[i - 1]![j - 1]! + cost,
      );
    }
  }
  return dp[m]![n]!;
}

function sharedPrefixLen(a: string, b: string): number {
  const n = Math.min(a.length, b.length);
  let i = 0;
  while (i < n && a[i] === b[i]) i++;
  return i;
}

/** Near brand/spelling match, e.g. capisol ↔ capiplus. */
function brandsSimilar(a: string, b: string): boolean {
  if (a === b) return false;
  if (a.length < 5 || b.length < 5) return false;
  const dist = editDistance(a, b);
  const maxLen = Math.max(a.length, b.length);
  if (dist <= 2) return true;
  if (dist <= 3 && maxLen >= 7) return true;
  // shared stem + short typo tail (Capisol / Capiplus)
  if (sharedPrefixLen(a, b) >= 4 && dist <= 4 && maxLen >= 7) return true;
  return false;
}

function nearBrandCount(a: string[], b: string[]): number {
  let hits = 0;
  for (const ta of a) {
    for (const tb of b) {
      if (brandsSimilar(ta, tb)) hits++;
    }
  }
  return hits;
}

function jaccard(a: string[], b: string[]): { score: number; overlap: number } {
  const setB = new Set(b);
  let overlap = 0;
  for (const t of a) if (setB.has(t)) overlap++;
  const union = new Set([...a, ...b]).size;
  return { score: union === 0 ? 0 : overlap / union, overlap };
}

type ProductMeta = {
  id: string;
  name: string;
  compact: string;
  nameTokens: string[];
  nameDistinctive: string[];
  sizes: string[];
  allTokens: string[];
};

/**
 * Higher = closer. 0 = not a candidate.
 * Name-first so shared English descriptions (e.g. "Sunflower Oil") do not
 * glue unrelated catalog rows into huge groups.
 */
function pairScore(a: ProductMeta, b: ProductMeta): number {
  if (a.compact && a.compact === b.compact) return 1000;
  // Different pack sizes are different SKUs, not duplicates.
  if (sizesConflict(a.sizes, b.sizes)) return 0;

  const nameAll = jaccard(a.nameTokens, b.nameTokens);
  const nameDist = jaccard(a.nameDistinctive, b.nameDistinctive);
  const near = nearBrandCount(a.nameDistinctive, b.nameDistinctive);

  // Brand typo + at least one shared name token (type/size/etc.)
  if (near >= 1 && nameAll.overlap >= 1) {
    return 900 + near * 10 + nameAll.overlap * 5 + nameAll.score * 20;
  }

  // Strong distinctive name overlap (same specific product wording)
  if (nameDist.overlap >= 2 && nameDist.score >= 0.7 && nameAll.score >= 0.55) {
    return 800 + nameDist.score * 100;
  }

  // Nearly identical names (minor particle / order differences)
  if (
    nameAll.overlap >= 3 &&
    nameAll.score >= 0.8 &&
    a.nameDistinctive.length > 0 &&
    b.nameDistinctive.length > 0 &&
    nameDist.overlap >= 1
  ) {
    return 700 + nameAll.score * 100;
  }

  // One name is almost a subset of the other with a brand/sku token shared
  if (
    nameDist.overlap >= 1 &&
    nameAll.score >= 0.7 &&
    Math.min(a.nameTokens.length, b.nameTokens.length) >= 3
  ) {
    return 650 + nameAll.score * 50;
  }

  return 0;
}

export type DuplicateProductInput = {
  id: string;
  name: string;
  description: string | null;
};

/** Stable group key from sorted member ids. */
export function duplicateGroupKey(memberIds: string[]): string {
  return [...memberIds].sort().join("|");
}

/**
 * Near-duplicate groups for review:
 * - exact name compact variants can be 2+ members
 * - fuzzy matches are tight pairs only (no transitive mega-groups)
 */
export function listDuplicateGroups(
  products: DuplicateProductInput[],
): string[][] {
  const meta: ProductMeta[] = products.map((p) => {
    const nameTokens = tokenize(p.name);
    return {
      id: p.id,
      name: p.name,
      compact: compactProductKey(p.name),
      nameTokens,
      nameDistinctive: distinctiveTokens(nameTokens),
      sizes: extractSizes(p.name),
      allTokens: productTokens(p.name, p.description),
    };
  });

  const byId = new Map(meta.map((m) => [m.id, m]));
  const claimed = new Set<string>();
  const groups: string[][] = [];

  // 1) Exact compact-name buckets (true spacing/unit clones)
  const compactBuckets = new Map<string, string[]>();
  for (const m of meta) {
    if (!m.compact) continue;
    const list = compactBuckets.get(m.compact) ?? [];
    list.push(m.id);
    compactBuckets.set(m.compact, list);
  }
  for (const members of compactBuckets.values()) {
    if (members.length < 2) continue;
    const sorted = [...members].sort();
    groups.push(sorted);
    for (const id of sorted) claimed.add(id);
  }

  // 2) Fuzzy: score pairs, greedily take best unused pairs only
  const candidates: { a: string; b: string; score: number }[] = [];
  const free = meta.filter((m) => !claimed.has(m.id));
  for (let i = 0; i < free.length; i++) {
    for (let j = i + 1; j < free.length; j++) {
      const left = free[i]!;
      const right = free[j]!;
      const score = pairScore(left, right);
      if (score <= 0) continue;
      candidates.push({ a: left.id, b: right.id, score });
    }
  }
  candidates.sort((x, y) => y.score - x.score || x.a.localeCompare(y.a));

  for (const { a, b } of candidates) {
    if (claimed.has(a) || claimed.has(b)) continue;
    const left = byId.get(a);
    const right = byId.get(b);
    if (!left || !right || pairScore(left, right) <= 0) continue;
    claimed.add(a);
    claimed.add(b);
    groups.push([a, b].sort());
  }

  return groups.sort((a, b) => {
    const na = byId.get(a[0]!)?.name ?? a[0]!;
    const nb = byId.get(b[0]!)?.name ?? b[0]!;
    return na.localeCompare(nb, "es");
  });
}

/**
 * Returns map of productId → other ids in the same near-duplicate group.
 * Only products that belong to a group of size ≥ 2 are present.
 */
export function findDuplicateGroups(
  products: DuplicateProductInput[],
): Map<string, string[]> {
  const byProduct = new Map<string, string[]>();
  for (const members of listDuplicateGroups(products)) {
    for (const id of members) {
      byProduct.set(
        id,
        members.filter((other) => other !== id),
      );
    }
  }
  return byProduct;
}
