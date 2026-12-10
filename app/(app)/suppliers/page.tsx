import { Suspense } from "react";
import { connection } from "next/server";
import { EmptyState } from "@/components/ui";
import { getSuppliers } from "@/lib/suppliers-store";
import { SuppliersTable } from "./SuppliersTable";

async function SuppliersContent() {
  await connection();
  const suppliers = await getSuppliers();
  const countLabel =
    suppliers.length === 1 ? "1 supplier" : `${suppliers.length} suppliers`;

  if (suppliers.length === 0) {
    return <EmptyState>No local suppliers yet.</EmptyState>;
  }

  return <SuppliersTable rows={suppliers} countLabel={countLabel} />;
}

export default function SuppliersPage() {
  return (
    <Suspense fallback={<EmptyState>Loading local suppliers…</EmptyState>}>
      <SuppliersContent />
    </Suspense>
  );
}
