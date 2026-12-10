import { notFound } from "next/navigation";
import { requireSessionApi } from "@/lib/auth/session";
import { readInvoicePdf } from "@/lib/invoice-storage";
import { getInvoiceById } from "@/lib/order-invoices-store";

type RouteContext = {
  params: Promise<{ orderId: string; invoiceId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const unauthorized = await requireSessionApi();
  if (unauthorized) return unauthorized;

  const { orderId, invoiceId } = await context.params;
  const invoice = await getInvoiceById(invoiceId);
  if (!invoice || invoice.orderId !== orderId) notFound();

  let bytes: Buffer;
  try {
    bytes = await readInvoicePdf({
      storedPath: invoice.storedPath,
      driveFileId: invoice.driveFileId,
    });
  } catch {
    notFound();
  }

  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": invoice.mimeType || "application/pdf",
      "Content-Disposition": `inline; filename="${invoice.originalName.replace(/"/g, "")}"`,
      "Cache-Control": "private, max-age=0, must-revalidate",
    },
  });
}
