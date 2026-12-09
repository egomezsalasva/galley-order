import { notFound } from "next/navigation";
import { requireSessionApi } from "@/lib/auth/session";
import { clientById } from "@/lib/clients-store";
import { applyDefaultProviders } from "@/lib/order-line-providers";
import { getOrderById } from "@/lib/orders-store";
import { getProductProviders } from "@/lib/product-providers-store";
import {
  buildShoppingListPdf,
  shoppingListFilename,
} from "@/lib/shopping-list-pdf";

type RouteContext = {
  params: Promise<{ orderId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const unauthorized = await requireSessionApi();
  if (unauthorized) return unauthorized;

  try {
    const { orderId } = await context.params;
    const order = await getOrderById(orderId);
    if (!order) notFound();

    const [client, productProviders] = await Promise.all([
      clientById(order.clientId),
      getProductProviders(),
    ]);
    const lines = applyDefaultProviders(order.lines, productProviders);
    const clientName = client?.name?.trim() || "Unknown client";
    const bytes = await buildShoppingListPdf({
      order: { ...order, lines },
      clientName,
    });

    const filename = `${shoppingListFilename(clientName, order.id)}.pdf`;
    const disposition = `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`;

    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": disposition,
        "Cache-Control": "private, max-age=0, must-revalidate",
      },
    });
  } catch (error) {
    console.error("[shopping-list]", error);
    const message =
      error instanceof Error ? error.message : "Failed to build shopping list";
    return Response.json({ error: message }, { status: 500 });
  }
}
