import { revalidatePath } from "next/cache";
import {
  setOrderLineCategory,
  setOrderLineSupplierByArgs,
} from "@/app/(app)/orders/actions";
import { isPendingAction } from "@/lib/ai-action-tools";
import { requireSessionApi } from "@/lib/auth/session";
import { clientById, removeClientById } from "@/lib/clients-store";
import { deleteContactById } from "@/lib/holded";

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

  const decision = record.decision;
  if (decision !== "accept" && decision !== "decline") {
    return Response.json(
      { error: "decision must be accept or decline" },
      { status: 400 },
    );
  }

  if (!isPendingAction(record.action)) {
    return Response.json({ error: "Invalid action payload" }, { status: 400 });
  }

  const action = record.action;

  if (decision === "decline") {
    return Response.json({
      ok: true,
      status: "declined",
      message: `Cancelled: ${action.summary}`,
    });
  }

  try {
    if (action.tool === "delete_client") {
      const { clientId, legalName } = action.args;
      const client = await clientById(clientId);
      if (!client) {
        return Response.json(
          { error: `Client not found: ${clientId}` },
          { status: 404 },
        );
      }

      const holdedId = (
        action.args.holdedId ??
        client.holdedId ??
        client.id
      ).trim();

      if (holdedId) {
        await deleteContactById(holdedId);
      }
      await removeClientById(clientId);

      revalidatePath("/clients");
      revalidatePath(`/clients/${clientId}`);
      revalidatePath("/");
      revalidatePath("/orders");

      return Response.json({
        ok: true,
        status: "executed",
        message: holdedId
          ? `Deleted “${legalName || client.name}” from Galley Order and Holded.`
          : `Deleted “${legalName || client.name}” from Galley Order.`,
      });
    }

    if (action.tool === "set_order_line_category") {
      const { orderId, lineIndex, categoryId, categoryName, lineLabel } =
        action.args;
      await setOrderLineCategory({ orderId, lineIndex, categoryId });
      return Response.json({
        ok: true,
        status: "executed",
        message: `Set category of “${lineLabel}” to “${categoryName}” on ${orderId}.`,
      });
    }

    if (action.tool === "set_order_line_supplier") {
      const { orderId, lineIndex, supplierId, supplierName, lineLabel } =
        action.args;
      await setOrderLineSupplierByArgs({ orderId, lineIndex, supplierId });
      return Response.json({
        ok: true,
        status: "executed",
        message: `Set provider of “${lineLabel}” to “${supplierName}” on ${orderId}.`,
      });
    }

    return Response.json({ error: "Unknown tool" }, { status: 400 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to execute action";
    return Response.json({ error: message }, { status: 500 });
  }
}
