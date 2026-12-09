import { Suspense } from "react";
import { connection } from "next/server";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { getAllInvoicesWithContext } from "@/lib/order-invoices-store";
import { InvoicesView } from "./InvoicesView";

async function InvoicesContent() {
  await connection();
  const invoices = await getAllInvoicesWithContext();
  const countLabel =
    invoices.length === 1 ? "1 invoice" : `${invoices.length} invoices`;

  return (
    <>
      <PageHeader
        title="Invoices"
        actions={<Badge tone="neutral">{countLabel}</Badge>}
      />
      <InvoicesView invoices={invoices} />
    </>
  );
}

export default function InvoicesPage() {
  return (
    <Suspense fallback={<EmptyState>Loading invoices…</EmptyState>}>
      <InvoicesContent />
    </Suspense>
  );
}
