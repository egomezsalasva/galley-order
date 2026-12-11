import OpenAI from "openai";
import { resolveAiModel } from "./ai-models";

export type ClarifyChatTurn = {
  role: "user" | "assistant";
  content: string;
};

function getClient(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "OPENAI_API_KEY is not set. Add it to the environment to use clarification drafting.",
    );
  }
  return new OpenAI({ apiKey });
}

function buildSystemPrompt(input: {
  rawMessage: string;
  clientName?: string | null;
  orderId?: string | null;
  productHints?: string[];
}): string {
  const clientLabel = input.clientName?.trim() || "(unknown)";
  const orderLabel = input.orderId?.trim() || "(unknown)";
  const rawMessage = input.rawMessage.trim() || "(empty)";
  const hints =
    input.productHints && input.productHints.length > 0
      ? input.productHints.map((h) => `- ${h}`).join("\n")
      : "- (none flagged)";

  return `You help Galley Order staff draft clarification messages for yacht clients (email, chat, or similar).

ORDER CONTEXT (fixed):
- Order id: ${orderLabel}
- Client name: ${clientLabel}
- Original client message:
"""
${rawMessage}
"""

PRODUCT HINTS (unclear / incomplete lines from catalog check):
${hints}

How to talk with staff:
- Staff messages are instructions (what to ask, tone tweaks, language, shorter/longer, add/remove questions).
- Prefer covering the PRODUCT HINTS when staff asks to draft or says something generic like “ask the unclear ones”.
- Reply with the FULL ready-to-send client message every time — not meta commentary, not “sure, here’s a draft”.
- The reply must be copy-paste ready.

Message style:
- Polite Spanish by default (unless staff asks for another language).
- Brief greeting; use the client name when natural.
- Clear friendly questions (bullets or short numbered list when several).
- Do not invent products, quantities, or options beyond the original message, staff instructions, and product hints.
- Keep it concise and easy to reply to.
- When staff asks for a revision, rewrite the whole message incorporating their feedback (do not only describe the change).`;
}

export async function chatClarificationMessage(input: {
  rawMessage: string;
  clientName?: string | null;
  orderId?: string | null;
  productHints?: string[];
  model?: unknown;
  messages: ClarifyChatTurn[];
}): Promise<string> {
  const history = input.messages
    .filter((m) => m.content.trim())
    .slice(-20)
    .map((m) => ({
      role: m.role,
      content: m.content.trim(),
    }));

  if (history.length === 0 || history[history.length - 1]?.role !== "user") {
    throw new Error("Last message must be a non-empty user message.");
  }

  const model = resolveAiModel(input.model);
  const client = getClient();
  const completion = await client.chat.completions.create({
    model,
    temperature: 0.45,
    messages: [
      {
        role: "system",
        content: buildSystemPrompt({
          rawMessage: input.rawMessage,
          clientName: input.clientName,
          orderId: input.orderId,
          productHints: input.productHints,
        }),
      },
      ...history,
    ],
  });

  const text = completion.choices[0]?.message?.content?.trim() ?? "";
  if (!text) {
    throw new Error("Model returned an empty clarification message.");
  }
  return text;
}
