import {
  combineQuantity,
  matchOrderQueriesWithLlm,
} from "./openai-order-match";
import {
  buildFreshOrderLine,
  normalizeOrderLineRaw,
  parseOrderLines,
  type ParsedOrderLine,
} from "./parse-order-message";
import type { IncomingOrderLine, Product } from "./types";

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
 * Re-parse a client message and rematch products.
 * Unchanged message lines (same normalized raw) keep their full previous
 * IncomingOrderLine — including supplier and recorded purchase data — but
 * refresh quantity/query from the latest local parse.
 * New or changed lines are LLM-matched (fuzzy fallback); quantity is the
 * combined LLM + local parse result.
 */
export async function rematchOrderLines(input: {
  rawMessage: string;
  previousLines?: IncomingOrderLine[];
  products: Product[];
  model?: unknown;
}): Promise<IncomingOrderLine[]> {
  const parsed = parseOrderLines(input.rawMessage);
  const previous = input.previousLines ?? [];
  const queues = previousLineQueues(previous);

  const kept: Array<{ index: number; line: IncomingOrderLine } | null> =
    parsed.map(() => null);
  const needMatch: Array<{ index: number; parsed: ParsedOrderLine }> = [];

  parsed.forEach((row, index) => {
    const key = normalizeOrderLineRaw(row.raw);
    const queue = queues.get(key);
    const prior = queue?.shift() ?? null;
    if (prior) {
      // Preserve sourcing/pricing; refresh qty/query from the latest parse.
      kept[index] = {
        index,
        line: {
          ...prior,
          raw: row.raw,
          quantity: row.quantity,
          query: row.query,
        },
      };
      return;
    }
    needMatch.push({ index, parsed: row });
  });

  const matches = await matchOrderQueriesWithLlm(
    needMatch.map((row) => row.parsed),
    input.products,
    input.model,
  );

  const freshByIndex = new Map<number, IncomingOrderLine>();
  needMatch.forEach((entry, matchIndex) => {
    const result = matches[matchIndex];
    const quantity = combineQuantity(
      entry.parsed.quantity,
      result?.quantity ?? null,
    );
    freshByIndex.set(
      entry.index,
      buildFreshOrderLine(entry.parsed, result?.match ?? null, quantity),
    );
  });

  return parsed.map((row, index) => {
    const keptLine = kept[index];
    if (keptLine) return keptLine.line;
    return freshByIndex.get(index) ?? buildFreshOrderLine(row, null);
  });
}
