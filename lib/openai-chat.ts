import OpenAI from "openai";
import {
  AI_MUTATION_TOOLS,
  pendingActionsFromToolCalls,
  type PendingAction,
} from "./ai-action-tools";
import { buildAiDataSnapshot, type AiDataSnapshot } from "./ai-data-context";
import { extractEntityLinks, type AiEntityLink } from "./ai-entity-links";
import { resolveAiModel, type AiModelId } from "./ai-models";
import {
  formatCategoriesContextBlock,
  type CategoriesAiContext,
} from "./categories-ai";
import {
  formatShoppingListContextBlock,
  type ShoppingListAiContext,
} from "./shopping-list-ai";

export type ChatTurn = {
  role: "user" | "assistant";
  content: string;
};

export type AiChatResult = {
  reply: string;
  pendingActions: PendingAction[];
  model: AiModelId;
  links: AiEntityLink[];
};

function getClient(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "OPENAI_API_KEY is not set. Add it to the environment to use the assistant.",
    );
  }
  return new OpenAI({ apiKey });
}

const SYSTEM_RULES = `You are the Galley Order assistant ("Hello Boss").
You help with yacht galley ops: orders, clients, suppliers, products, and invoices.

Rules:
- Answer using ONLY the DATA SNAPSHOT JSON below (plus the conversation, and ORDER SHOPPING LIST CONTEXT when present).
- If something is not in the snapshot (or shopping-list context), say you don't have that data.
- Never invent order ids, client ids, or invoice ids.
- Prefer order ids (GO-YYYY-NNNN), exact client names from the snapshot, invoice file names (originalName), and dates when referring to invoices.
- When you mention a client, use their exact name from the snapshot so the UI can link them.
- When you mention an invoice, use the exact file name from the snapshot (and the related order id when useful).
- Do NOT mention local invoice database ids (inv_…) unless the user explicitly asks for the DB/invoice id.
- List products, clients, and suppliers by **name only** by default. Do NOT mention Holded ids (or external/Holded codes) unless the user explicitly asks for a Holded id, Holded code, or external id.
- products[] is the full product catalog. Product purchase and selling prices live on each product’s suppliers[] entries (not as top-level product fields). Use those when answering price questions.
- For product duplicate / same-name questions, use productDuplicateGroups and counts.productDuplicateGroups from the snapshot (precomputed across the full catalog). Do not say you lack duplicate data if those fields are present.
- For ANY delete or edit that would change data (especially Holded), you MUST call the matching tool to propose the action. Do not claim you already deleted or edited anything.
- Holded deletes are permanent and also remove the local client — always use the delete_client tool when the user asks to delete a client/contact.
- Prefer concise, practical answers. Use order ids when helpful.`;

const SHOPPING_LIST_SYSTEM_RULES = `You are the Galley Order assistant ("Hello Boss") in shopping-list focus mode.

Rules:
- Answer using ONLY the ORDER SHOPPING LIST CONTEXT below (plus the conversation).
- categories[] is the full category tree (flat rows with name + path). Answer category questions from it (e.g. what sits under Fruit).
- suppliers[] is the provider list for this mode.
- There is no full product catalog in this mode — do not invent products, prices, invoices, or other orders.
- Help staff change category or provider on shopping-list lines.
- For ANY category/provider change you MUST call set_order_line_category or set_order_line_supplier. Never claim a change was applied — Accept is required in the UI.
- Resolve lines by lineIndex when clear; otherwise by distinctive client raw text. Always refer to lines by the client message entry (raw), never by a catalog product name.
- Tool lineLabel MUST be the client raw text.
- categoryId/supplierId MUST come from the categories/suppliers lists in the context (tools use ids; that is fine).
- In replies to staff, list categories and providers by **name/path only**. Do NOT show categoryId, supplierId, or other internal ids unless the user explicitly asks for ids.
- Prefer concise, practical answers.`;

const CATEGORIES_SYSTEM_RULES = `You are the Galley Order assistant ("Hello Boss") in categories focus mode.

Rules:
- Answer using ONLY the CATEGORIES TREE CONTEXT below (plus the conversation).
- Help staff place products into the existing taxonomy, or advise whether a new category/subcategory is needed and under which parent.
- Prefer an existing path when a close match exists; suggest a new leaf only when nothing fits.
- Mention default providers when that helps placement (from defaultSupplierName on rows).
- In replies, use category names/paths only. Do NOT show category ids unless asked.
- Do not invent categories not in the context.
- This mode is advice only — do not claim you created, renamed, moved, or deleted anything.
- Prefer concise, practical answers.`;

/** Tools needed for shopping-list edits (no catalog/delete_client). */
const SHOPPING_LIST_TOOLS = AI_MUTATION_TOOLS.filter((tool) => {
  if (tool.type !== "function") return false;
  return (
    tool.function.name === "set_order_line_category" ||
    tool.function.name === "set_order_line_supplier"
  );
});

function emptyBaseSnapshot(): AiDataSnapshot {
  return {
    generatedAt: new Date().toISOString(),
    counts: {
      clients: 0,
      suppliers: 0,
      products: 0,
      orders: 0,
      ordersWithUnmatchedLines: 0,
      ordersMissingInvoiceSet: 0,
      unpaidClientInvoices: 0,
      productDuplicateGroups: 0,
    },
    productDuplicateGroups: [],
    productDuplicateGroupsTruncated: false,
    recentOrders: [],
    clients: [],
    clientsTruncated: false,
    suppliers: [],
    suppliersTruncated: false,
    products: [],
    productsTruncated: false,
    unpaidClientInvoices: [],
    unpaidTruncated: false,
    recentInvoices: [],
    recentInvoicesTruncated: false,
  };
}

function emptySnapshotForLinks(
  shoppingListContext: ShoppingListAiContext,
): AiDataSnapshot {
  const base = emptyBaseSnapshot();
  return {
    ...base,
    counts: {
      ...base.counts,
      suppliers: shoppingListContext.suppliers.length,
      orders: 1,
    },
    recentOrders: [
      {
        id: shoppingListContext.orderId,
        clientId: "",
        clientName: shoppingListContext.clientName,
        status: "review",
        createdAt: "",
        deliveryDueDate: null,
        matchedLines: `${shoppingListContext.lines.length}/${shoppingListContext.lines.length}`,
        invoices: { supplier: 0, client: 0, other: 0 },
      },
    ],
    suppliers: shoppingListContext.suppliers.map((row) => ({
      id: row.id,
      name: row.name,
      holdedId: null,
    })),
  };
}

export async function runAiChat(options: {
  messages: ChatTurn[];
  model?: unknown;
  shoppingListContext?: ShoppingListAiContext | null;
  categoriesContext?: CategoriesAiContext | null;
}): Promise<AiChatResult> {
  const model = resolveAiModel(options.model);
  const client = getClient();
  const shoppingListContext = options.shoppingListContext ?? null;
  const categoriesContext = options.categoriesContext ?? null;
  // Categories focus wins when both somehow arrive together.
  const categoriesFocus = categoriesContext != null;
  const shoppingListFocus = !categoriesFocus && shoppingListContext != null;

  // Focused modes skip the fat catalog DATA SNAPSHOT.
  const snapshot = shoppingListFocus
    ? emptySnapshotForLinks(shoppingListContext)
    : categoriesFocus
      ? emptyBaseSnapshot()
      : await buildAiDataSnapshot();

  const history = options.messages
    .filter((m) => m.content.trim())
    .slice(-12)
    .map((m) => ({
      role: m.role,
      content: m.content,
    }));

  const systemParts = categoriesFocus
    ? [CATEGORIES_SYSTEM_RULES, formatCategoriesContextBlock(categoriesContext)]
    : shoppingListFocus
      ? [
          SHOPPING_LIST_SYSTEM_RULES,
          formatShoppingListContextBlock(shoppingListContext),
        ]
      : [SYSTEM_RULES, `DATA SNAPSHOT:\n${JSON.stringify(snapshot)}`];

  const completion = await client.chat.completions.create({
    model,
    temperature: 0.3,
    ...(categoriesFocus
      ? {}
      : {
          tools: shoppingListFocus ? SHOPPING_LIST_TOOLS : AI_MUTATION_TOOLS,
        }),
    messages: [
      {
        role: "system",
        content: systemParts.join("\n\n"),
      },
      ...history,
    ],
  });

  const message = completion.choices[0]?.message;
  const pendingActions = pendingActionsFromToolCalls(message?.tool_calls);
  let reply = (message?.content ?? "").trim();

  if (!reply && pendingActions.length > 0) {
    reply =
      pendingActions.length === 1
        ? "I need your explicit approval before doing this."
        : "I need your explicit approval before doing these actions.";
  }

  if (!reply) {
    reply = "I couldn't generate a reply. Try again.";
  }

  const lastUserMessage =
    [...history].reverse().find((m) => m.role === "user")?.content ?? "";
  const links = extractEntityLinks(reply, snapshot, lastUserMessage);

  return { reply, pendingActions, model, links };
}
