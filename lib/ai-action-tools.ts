import type OpenAI from "openai";

export type PendingActionSeverity = "delete" | "edit";

export type PendingAction = {
  id: string;
  tool: "delete_client";
  args: {
    clientId: string;
    legalName: string;
    holdedId: string | null;
  };
  summary: string;
  /** True when Holded will be mutated. */
  affectsHolded: boolean;
  severity: PendingActionSeverity;
};

export const AI_MUTATION_TOOLS: OpenAI.Chat.Completions.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "delete_client",
      description:
        "Propose deleting a client. This permanently removes the contact from Holded (if linked) AND from local Galley Order data. Never claim it was done — only propose. Requires user Accept in the UI.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          clientId: {
            type: "string",
            description: "Local client id from the data snapshot",
          },
          legalName: {
            type: "string",
            description: "Legal / display name for confirmation",
          },
          holdedId: {
            type: ["string", "null"],
            description: "Holded contact id if known, else null",
          },
        },
        required: ["clientId", "legalName", "holdedId"],
      },
    },
  },
];

function newActionId(): string {
  return `act_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function pendingActionsFromToolCalls(
  toolCalls:
    | OpenAI.Chat.Completions.ChatCompletionMessageToolCall[]
    | undefined,
): PendingAction[] {
  if (!toolCalls?.length) return [];

  const actions: PendingAction[] = [];

  for (const call of toolCalls) {
    if (call.type !== "function") continue;
    if (call.function.name !== "delete_client") continue;

    let parsed: {
      clientId?: unknown;
      legalName?: unknown;
      holdedId?: unknown;
    };
    try {
      parsed = JSON.parse(call.function.arguments || "{}") as typeof parsed;
    } catch {
      continue;
    }

    const clientId =
      typeof parsed.clientId === "string" ? parsed.clientId.trim() : "";
    const legalName =
      typeof parsed.legalName === "string" ? parsed.legalName.trim() : "";
    if (!clientId || !legalName) continue;

    const holdedId =
      typeof parsed.holdedId === "string" && parsed.holdedId.trim()
        ? parsed.holdedId.trim()
        : null;

    actions.push({
      id: newActionId(),
      tool: "delete_client",
      args: { clientId, legalName, holdedId },
      summary: holdedId
        ? `Permanently delete client “${legalName}” (local id ${clientId}) and its Holded contact (${holdedId}).`
        : `Permanently delete client “${legalName}” (local id ${clientId}). If a Holded id is linked on the record, Holded will be deleted too.`,
      affectsHolded: true,
      severity: "delete",
    });
  }

  return actions;
}

export function isPendingAction(value: unknown): value is PendingAction {
  if (!value || typeof value !== "object") return false;
  const action = value as PendingAction;
  return (
    action.tool === "delete_client" &&
    typeof action.id === "string" &&
    typeof action.summary === "string" &&
    typeof action.affectsHolded === "boolean" &&
    action.severity === "delete" &&
    action.args != null &&
    typeof action.args.clientId === "string" &&
    typeof action.args.legalName === "string"
  );
}
