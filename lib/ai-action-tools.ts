import type OpenAI from "openai";

export type PendingActionSeverity = "delete" | "edit";

export type DeleteClientPendingAction = {
  id: string;
  tool: "delete_client";
  args: {
    clientId: string;
    legalName: string;
    holdedId: string | null;
  };
  summary: string;
  affectsHolded: boolean;
  severity: "delete";
};

export type SetOrderLineCategoryPendingAction = {
  id: string;
  tool: "set_order_line_category";
  args: {
    orderId: string;
    lineIndex: number;
    categoryId: string;
    categoryName: string;
    lineLabel: string;
  };
  summary: string;
  affectsHolded: boolean;
  severity: "edit";
};

export type SetOrderLineSupplierPendingAction = {
  id: string;
  tool: "set_order_line_supplier";
  args: {
    orderId: string;
    lineIndex: number;
    supplierId: string;
    supplierName: string;
    lineLabel: string;
  };
  summary: string;
  affectsHolded: boolean;
  severity: "edit";
};

export type PendingAction =
  | DeleteClientPendingAction
  | SetOrderLineCategoryPendingAction
  | SetOrderLineSupplierPendingAction;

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
  {
    type: "function",
    function: {
      name: "set_order_line_category",
      description:
        "Propose changing the shopping-list category for one order line. Only use when ORDER SHOPPING LIST CONTEXT is present. Never claim it was done — only propose. Requires user Accept.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          orderId: { type: "string" },
          lineIndex: {
            type: "integer",
            description: "0-based index from shopping list context lines",
          },
          categoryId: {
            type: "string",
            description: "Category id from shopping list context categories",
          },
          categoryName: {
            type: "string",
            description: "Display name of the category",
          },
          lineLabel: {
            type: "string",
            description:
              "Client message entry for this line (the line's raw text, not a catalog product name)",
          },
        },
        required: [
          "orderId",
          "lineIndex",
          "categoryId",
          "categoryName",
          "lineLabel",
        ],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "set_order_line_supplier",
      description:
        "Propose changing the shopping-list provider/supplier for one order line. Only use when ORDER SHOPPING LIST CONTEXT is present. Never claim it was done — only propose. Requires user Accept.",
      parameters: {
        type: "object",
        additionalProperties: false,
        properties: {
          orderId: { type: "string" },
          lineIndex: {
            type: "integer",
            description: "0-based index from shopping list context lines",
          },
          supplierId: {
            type: "string",
            description: "Supplier id from shopping list context suppliers",
          },
          supplierName: {
            type: "string",
            description: "Display name of the supplier",
          },
          lineLabel: {
            type: "string",
            description:
              "Client message entry for this line (the line's raw text, not a catalog product name)",
          },
        },
        required: [
          "orderId",
          "lineIndex",
          "supplierId",
          "supplierName",
          "lineLabel",
        ],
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

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(call.function.arguments || "{}") as Record<
        string,
        unknown
      >;
    } catch {
      continue;
    }

    if (call.function.name === "delete_client") {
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
      continue;
    }

    if (call.function.name === "set_order_line_category") {
      const orderId =
        typeof parsed.orderId === "string" ? parsed.orderId.trim() : "";
      const lineIndex = Number(parsed.lineIndex);
      const categoryId =
        typeof parsed.categoryId === "string" ? parsed.categoryId.trim() : "";
      const categoryName =
        typeof parsed.categoryName === "string"
          ? parsed.categoryName.trim()
          : "";
      const lineLabel =
        typeof parsed.lineLabel === "string"
          ? parsed.lineLabel.trim()
          : `line ${lineIndex}`;
      if (
        !orderId ||
        !Number.isInteger(lineIndex) ||
        lineIndex < 0 ||
        !categoryId ||
        !categoryName
      ) {
        continue;
      }
      actions.push({
        id: newActionId(),
        tool: "set_order_line_category",
        args: { orderId, lineIndex, categoryId, categoryName, lineLabel },
        summary: `Set category of “${lineLabel}” to “${categoryName}” on ${orderId}.`,
        affectsHolded: false,
        severity: "edit",
      });
      continue;
    }

    if (call.function.name === "set_order_line_supplier") {
      const orderId =
        typeof parsed.orderId === "string" ? parsed.orderId.trim() : "";
      const lineIndex = Number(parsed.lineIndex);
      const supplierId =
        typeof parsed.supplierId === "string" ? parsed.supplierId.trim() : "";
      const supplierName =
        typeof parsed.supplierName === "string"
          ? parsed.supplierName.trim()
          : "";
      const lineLabel =
        typeof parsed.lineLabel === "string"
          ? parsed.lineLabel.trim()
          : `line ${lineIndex}`;
      if (
        !orderId ||
        !Number.isInteger(lineIndex) ||
        lineIndex < 0 ||
        !supplierId ||
        !supplierName
      ) {
        continue;
      }
      actions.push({
        id: newActionId(),
        tool: "set_order_line_supplier",
        args: { orderId, lineIndex, supplierId, supplierName, lineLabel },
        summary: `Set provider of “${lineLabel}” to “${supplierName}” on ${orderId}.`,
        affectsHolded: false,
        severity: "edit",
      });
    }
  }

  return actions;
}

export function isPendingAction(value: unknown): value is PendingAction {
  if (!value || typeof value !== "object") return false;
  const action = value as PendingAction;
  if (
    typeof action.id !== "string" ||
    typeof action.summary !== "string" ||
    typeof action.affectsHolded !== "boolean"
  ) {
    return false;
  }

  if (action.tool === "delete_client") {
    return (
      action.severity === "delete" &&
      action.args != null &&
      typeof action.args.clientId === "string" &&
      typeof action.args.legalName === "string"
    );
  }

  if (action.tool === "set_order_line_category") {
    return (
      action.severity === "edit" &&
      action.args != null &&
      typeof action.args.orderId === "string" &&
      Number.isInteger(action.args.lineIndex) &&
      typeof action.args.categoryId === "string" &&
      typeof action.args.categoryName === "string"
    );
  }

  if (action.tool === "set_order_line_supplier") {
    return (
      action.severity === "edit" &&
      action.args != null &&
      typeof action.args.orderId === "string" &&
      Number.isInteger(action.args.lineIndex) &&
      typeof action.args.supplierId === "string" &&
      typeof action.args.supplierName === "string"
    );
  }

  return false;
}
