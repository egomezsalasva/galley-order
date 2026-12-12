/** Compact shopping-list snapshot passed into Hello Boss edits. */
export type ShoppingListAiLine = {
  lineIndex: number;
  /** Exact client message entry — primary identity for edits. */
  raw: string;
  query: string;
  categoryId: string | null;
  categoryName: string | null;
  supplierId: string | null;
  supplierName: string | null;
};

export type ShoppingListAiContext = {
  orderId: string;
  clientName: string;
  lines: ShoppingListAiLine[];
  categories: Array<{ id: string; name: string; path: string }>;
  suppliers: Array<{ id: string; name: string }>;
};

export function buildShoppingListSeedMessage(
  context: ShoppingListAiContext,
): string {
  const count = context.lines.length;
  const productLabel = count === 1 ? "1 product" : `${count} products`;
  return `Hello Boss, shopping list for **${context.orderId}** (${context.clientName}) is loaded (${productLabel}). Let me know if there's any category or provider that needs to be changed.`;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function asNullableString(value: unknown): string | null {
  if (value === null) return null;
  return asString(value);
}

function asLineIndex(value: unknown): number | null {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0) return null;
  return n;
}

/** Validate client-sent shopping list context for /api/ai/chat. */
export function parseShoppingListContext(
  value: unknown,
): ShoppingListAiContext | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const orderId = asString(record.orderId);
  const clientName = asString(record.clientName);
  if (!orderId || !clientName) return null;
  if (!Array.isArray(record.lines) || !Array.isArray(record.categories)) {
    return null;
  }
  if (!Array.isArray(record.suppliers)) return null;

  const lines: ShoppingListAiLine[] = [];
  for (const item of record.lines) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const lineIndex = asLineIndex(row.lineIndex);
    const raw = asString(row.raw);
    const query = asString(row.query) ?? raw;
    if (lineIndex == null || !raw) continue;
    lines.push({
      lineIndex,
      raw,
      query: query ?? raw,
      categoryId: asNullableString(row.categoryId),
      categoryName: asNullableString(row.categoryName),
      supplierId: asNullableString(row.supplierId),
      supplierName: asNullableString(row.supplierName),
    });
  }

  const categories: ShoppingListAiContext["categories"] = [];
  for (const item of record.categories) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const id = asString(row.id);
    const name = asString(row.name);
    const path = asString(row.path) ?? name;
    if (!id || !name || !path) continue;
    categories.push({ id, name, path });
  }

  const suppliers: ShoppingListAiContext["suppliers"] = [];
  for (const item of record.suppliers) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const id = asString(row.id);
    const name = asString(row.name);
    if (!id || !name) continue;
    suppliers.push({ id, name });
  }

  return { orderId, clientName, lines, categories, suppliers };
}

export function formatShoppingListContextBlock(
  context: ShoppingListAiContext,
): string {
  return `ORDER SHOPPING LIST CONTEXT (focused order — use for category/provider edits):
${JSON.stringify(context)}

Shopping-list rules:
- Only propose line edits with set_order_line_category or set_order_line_supplier tools.
- Each line's identity is the client message entry in \`raw\` (and \`query\`). Refer to lines by that text — never by a catalog product name.
- Resolve lines by lineIndex when clear; otherwise by distinctive \`raw\`.
- Tool lineLabel MUST be the client \`raw\` text for that line.
- categoryId/supplierId MUST come from the categories/suppliers lists above (for tools).
- When answering staff in chat, use category/provider names and paths only — never print ids unless asked.
- Never claim a change was applied — the UI requires Accept first.
- Do not invent lines, categories, or suppliers not in this context.`;
}
