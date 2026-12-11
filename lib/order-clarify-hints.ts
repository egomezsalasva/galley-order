import type { IncomingOrderLine, Product } from "./types";

export type ClarifyHint = {
  id: string;
  label: string;
  prompt: string;
};

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Produce / grocery bases that often need a variety or type. */
const VAGUE_BASES: Array<{ keys: string[]; ask: string }> = [
  {
    keys: ["onion", "cebolla", "cebollas"],
    ask: "cebolla — ¿roja, blanca o amarilla?",
  },
  {
    keys: ["tomato", "tomate", "tomates"],
    ask: "tomate — ¿qué tipo / tamaño?",
  },
  {
    keys: ["potato", "patata", "patatas", "papa", "papas"],
    ask: "patata — ¿qué tipo?",
  },
  {
    keys: ["lettuce", "lechuga", "lechugas"],
    ask: "lechuga — ¿qué variedad?",
  },
  {
    keys: ["pepper", "pimiento", "pimientos", "pimenton"],
    ask: "pimiento — ¿rojo, verde o amarillo?",
  },
  {
    keys: ["oil", "aceite"],
    ask: "aceite — ¿oliva, girasol u otro?",
  },
  {
    keys: ["rice", "arroz"],
    ask: "arroz — ¿qué tipo?",
  },
  {
    keys: ["flour", "harina"],
    ask: "harina — ¿qué tipo?",
  },
  {
    keys: ["apple", "manzana", "manzanas"],
    ask: "manzana — ¿qué variedad?",
  },
  {
    keys: ["lemon", "limon", "limones"],
    ask: "limón — ¿cantidad / tamaño?",
  },
  {
    keys: ["milk", "leche"],
    ask: "leche — ¿entera, semidesnatada, sin lactosa…?",
  },
  {
    keys: ["cheese", "queso"],
    ask: "queso — ¿qué tipo?",
  },
  {
    keys: ["bread", "pan"],
    ask: "pan — ¿qué tipo?",
  },
  {
    keys: ["butter", "mantequilla", "manteca"],
    ask: "mantequilla — ¿con sal / sin sal?",
  },
  {
    keys: ["cream", "nata", "crema"],
    ask: "nata — ¿para cocinar o montar? ¿qué %?",
  },
  {
    keys: ["garlic", "ajo", "ajos"],
    ask: "ajo — ¿fresco, en diente, en polvo?",
  },
  {
    keys: ["asparagus", "esparrago", "esparragos"],
    ask: "espárrago — ¿verde o blanco?",
  },
  {
    keys: ["mushroom", "champinon", "champinones", "seta", "setas"],
    ask: "champiñón / seta — ¿qué tipo?",
  },
  {
    keys: ["egg", "eggs", "huevo", "huevos"],
    ask: "huevos — ¿tamaño / camperos?",
  },
  {
    keys: ["wine", "vino"],
    ask: "vino — ¿tinto, blanco, rosado? ¿alguna marca?",
  },
  {
    keys: ["salt", "sal"],
    ask: "sal — ¿fina, gruesa, en escamas?",
  },
  {
    keys: ["sugar", "azucar"],
    ask: "azúcar — ¿blanco, moreno, glass?",
  },
];

function lineLabel(line: IncomingOrderLine): string {
  return (line.raw || line.query || line.productName || "").trim();
}

function findVagueBase(queryNorm: string) {
  const tokens = new Set(queryNorm.split(" ").filter(Boolean));
  for (const entry of VAGUE_BASES) {
    if (entry.keys.some((key) => tokens.has(key) || queryNorm === key)) {
      return entry;
    }
  }
  return null;
}

function catalogVariantsForBase(products: Product[], keys: string[]): string[] {
  const names: string[] = [];
  for (const product of products) {
    const norm = normalize(product.name);
    if (!norm) continue;
    if (
      keys.some(
        (key) =>
          norm === key ||
          norm.includes(` ${key}`) ||
          norm.startsWith(`${key} `),
      )
    ) {
      names.push(product.name.trim());
    }
  }
  return [...new Set(names)].slice(0, 6);
}

/**
 * Suggest clarification chips from order lines + catalog variants.
 */
export function buildClarifyHints(
  lines: IncomingOrderLine[],
  products: Product[],
): ClarifyHint[] {
  const hints: ClarifyHint[] = [];
  const seen = new Set<string>();

  function push(hint: ClarifyHint) {
    const key = hint.prompt.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    hints.push(hint);
  }

  lines.forEach((line, index) => {
    const label = lineLabel(line);
    if (!label) return;
    const queryNorm = normalize(line.query || line.raw || "");
    const idBase = `line-${index}`;

    if (!line.matched) {
      push({
        id: `${idBase}-unmatched`,
        label: `Unmatched: ${label}`,
        prompt: `Confirm what they mean by “${label}” (not in catalog).`,
      });
    }

    const vague = findVagueBase(queryNorm);
    if (vague) {
      const variants = catalogVariantsForBase(products, vague.keys);
      const variantNote =
        variants.length >= 2 ? ` Catalog options: ${variants.join(", ")}.` : "";
      // Only suggest variety when the query itself is short/generic
      // (e.g. "cebolla") or catalog has multiple variants.
      const tokenCount = queryNorm.split(" ").filter(Boolean).length;
      if (tokenCount <= 2 || variants.length >= 2) {
        push({
          id: `${idBase}-vague`,
          label: `Clarify: ${label}`,
          prompt: `Ask: ${vague.ask} (from “${label}”).${variantNote}`,
        });
      }
    }
  });

  return hints.slice(0, 12);
}
