import { Suspense } from "react";
import { connection } from "next/server";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { getSuppliers } from "@/lib/suppliers-store";
import { SuppliersTable } from "./SuppliersTable";

async function SuppliersContent() {
  await connection();
  const suppliers = await getSuppliers();
  const countLabel =
    suppliers.length === 1 ? "1 supplier" : `${suppliers.length} suppliers`;

  return (
    <>
      <PageHeader
        title="Suppliers"
        actions={<Badge tone="neutral">{countLabel}</Badge>}
      />

      {suppliers.length === 0 ? (
        <EmptyState>No local suppliers yet.</EmptyState>
      ) : (
        <SuppliersTable rows={suppliers} />
      )}
    </>
  );
}

export default function SuppliersPage() {
  return (
    <Suspense fallback={<EmptyState>Loading local suppliers…</EmptyState>}>
      <SuppliersContent />
    </Suspense>
  );
}
