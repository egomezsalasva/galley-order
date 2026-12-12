import {
  matchOrderQueriesWithLlm,
  resolveLocalQuantity,
} from "./openai-order-match";
import {
  buildFreshOrderLine,
  normalizeOrderLineRaw,
  parseOrderLines,
  type ParsedOrderLine,
} from "./parse-order-message";
import type { IncomingOrderLine, Product, ProductCategory } from "./types";

function previousLineQueues(
  previousLines: IncomingOrderLine[],
): Map<string, IncomingOrderLine[]> {
  const queues = new Map<string, IncomingOrderLine[]>();
  for (const line of previousLines) {
    const key = normalizeOrderLineRaw(line.raw);
    const list = queues.get(key) ?? [];
    list.push(line);
    queues.set(key, list);
  }
  return queues;
}

/**
 * Re-parse a client message and rematch products + categories.
 * Unchanged message lines (same normalized raw) keep their full previous
 * IncomingOrderLine — including supplier and recorded purchase data — but
 * refresh quantity/query from the latest local parse.
 * New or changed lines are LLM-matched (fuzzy fallback).
 */
export async function rematchOrderLines(input: {
  rawMessage: string;
  previousLines?: IncomingOrderLine[];
  products: Product[];
  categories?: ProductCategory[];
  model?: unknown;
}): Promise<IncomingOrderLine[]> {
  const parsed = parseOrderLines(input.rawMessage);
  const previous = input.previousLines ?? [];
  const categories = input.categories ?? [];
  const categoriesById = new Map(
    categories.map((category) => [category.id, category]),
  );
  const queues = previousLineQueues(previous);

  const kept: Array<{ index: number; line: IncomingOrderLine } | null> =
    parsed.map(() => null);
  const needMatch: Array<{ index: number; parsed: ParsedOrderLine }> = [];

  parsed.forEach((row, index) => {
    const key = normalizeOrderLineRaw(row.raw);
    const queue = queues.get(key);
    const prior = queue?.shift() ?? null;
    if (prior) {
      kept[index] = {
        index,
        line: {
          ...prior,
          raw: row.raw,
          quantity: row.quantity,
          query: row.query,
          categoryId: prior.categoryId ?? null,
          categoryName: prior.categoryName ?? null,
        },
      };
      return;
    }
    needMatch.push({ index, parsed: row });
  });

  const matches = await matchOrderQueriesWithLlm(
    needMatch.map((row) => row.parsed),
    input.products,
    { categories, model: input.model },
  );

  const freshByIndex = new Map<number, IncomingOrderLine>();
  needMatch.forEach((entry, matchIndex) => {
    const result = matches[matchIndex];
    const quantity = resolveLocalQuantity(entry.parsed.quantity);
    const categoryId = result?.categoryId ?? null;
    const category = categoryId ? categoriesById.get(categoryId) : null;
    freshByIndex.set(
      entry.index,
      buildFreshOrderLine(
        entry.parsed,
        result?.match ?? null,
        quantity,
        category ? { id: category.id, name: category.name } : null,
      ),
    );
  });

  return parsed.map((row, index) => {
    const keptLine = kept[index];
    if (keptLine) return keptLine.line;
    return freshByIndex.get(index) ?? buildFreshOrderLine(row, null);
  });
}
