import { requireSessionApi } from "@/lib/auth/session";
import { parseCategoriesContext } from "@/lib/categories-ai";
import { runAiChat, type ChatTurn } from "@/lib/openai-chat";
import { parseShoppingListContext } from "@/lib/shopping-list-ai";

export async function POST(request: Request) {
  const unauthorized = await requireSessionApi();
  if (unauthorized) return unauthorized;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const record =
    body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  if (!record) {
    return Response.json({ error: "Invalid body" }, { status: 400 });
  }

  const rawMessages = Array.isArray(record.messages) ? record.messages : null;
  if (!rawMessages) {
    return Response.json(
      { error: "messages array is required" },
      { status: 400 },
    );
  }

  const messages: ChatTurn[] = [];
  for (const item of rawMessages) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const role = row.role;
    const content = row.content;
    if (
      (role === "user" || role === "assistant") &&
      typeof content === "string" &&
      content.trim()
    ) {
      messages.push({ role, content: content.trim() });
    }
  }

  if (messages.length === 0 || messages[messages.length - 1]?.role !== "user") {
    return Response.json(
      { error: "Last message must be a non-empty user message" },
      { status: 400 },
    );
  }

  const shoppingListContext = parseShoppingListContext(
    record.shoppingListContext,
  );
  const categoriesContext = parseCategoriesContext(record.categoriesContext);

  try {
    const result = await runAiChat({
      messages,
      model: record.model,
      shoppingListContext,
      categoriesContext,
    });
    return Response.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to run assistant";
    const status = message.includes("OPENAI_API_KEY") ? 503 : 500;
    return Response.json({ error: message }, { status });
  }
}
