import OpenAI from "openai";
import {
  AI_MUTATION_TOOLS,
  pendingActionsFromToolCalls,
  type PendingAction,
} from "./ai-action-tools";
import { buildAiDataContext } from "./ai-data-context";
import { resolveAiModel, type AiModelId } from "./ai-models";

export type ChatTurn = {
  role: "user" | "assistant";
  content: string;
};

export type AiChatResult = {
  reply: string;
  pendingActions: PendingAction[];
  model: AiModelId;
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
- For ANY delete or edit that would change data (especially Holded), you MUST call the matching tool to propose the action. Do not claim you already deleted or edited anything.
- Holded deletes are permanent and also remove the local client — always use the delete_client tool when the user asks to delete a client/contact.
- Prefer concise, practical answers. Use ids when helpful.`;

export async function runAiChat(options: {
  messages: ChatTurn[];
  model?: unknown;
}): Promise<AiChatResult> {
  const model = resolveAiModel(options.model);
  const snapshot = await buildAiDataContext();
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
        content: `${SYSTEM_RULES}\n\nDATA SNAPSHOT:\n${snapshot}`,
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

  return { reply, pendingActions, model };
}
