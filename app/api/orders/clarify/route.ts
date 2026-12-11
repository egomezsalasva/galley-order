import { requireSessionApi } from "@/lib/auth/session";
import {
  chatClarificationMessage,
  type ClarifyChatTurn,
} from "@/lib/openai-clarify";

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

  const rawMessage =
    typeof record.rawMessage === "string" ? record.rawMessage : "";
  const clientName =
    typeof record.clientName === "string" ? record.clientName : null;
  const orderId = typeof record.orderId === "string" ? record.orderId : null;
  const productHints = Array.isArray(record.productHints)
    ? record.productHints
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 20)
    : [];

  const rawMessages = Array.isArray(record.messages) ? record.messages : null;
  if (!rawMessages) {
    return Response.json(
      { error: "messages array is required" },
      { status: 400 },
    );
  }

  const messages: ClarifyChatTurn[] = [];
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

  try {
    const message = await chatClarificationMessage({
      rawMessage,
      clientName,
      orderId,
      productHints,
      model: record.model,
      messages,
    });
    return Response.json({ message });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to draft clarification message";
    const status = message.includes("OPENAI_API_KEY") ? 503 : 500;
    return Response.json({ error: message }, { status });
  }
}
