import OpenAI from "openai";
import {
  AI_MUTATION_TOOLS,
  pendingActionsFromToolCalls,
  type PendingAction,
} from "./ai-action-tools";
import { buildAiDataSnapshot } from "./ai-data-context";
import { extractEntityLinks, type AiEntityLink } from "./ai-entity-links";
import { resolveAiModel, type AiModelId } from "./ai-models";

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
- Answer using ONLY the DATA SNAPSHOT JSON below (plus the conversation).
- If something is not in the snapshot, say you don't have that data.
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

export async function runAiChat(options: {
  messages: ChatTurn[];
  model?: unknown;
}): Promise<AiChatResult> {
  const model = resolveAiModel(options.model);
  const snapshot = await buildAiDataSnapshot();
  const client = getClient();

  const history = options.messages
    .filter((m) => m.content.trim())
    .slice(-12)
    .map((m) => ({
      role: m.role,
      content: m.content,
    }));

  const completion = await client.chat.completions.create({
    model,
    temperature: 0.3,
    tools: AI_MUTATION_TOOLS,
    messages: [
      {
        role: "system",
        content: `${SYSTEM_RULES}\n\nDATA SNAPSHOT:\n${JSON.stringify(snapshot)}`,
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
