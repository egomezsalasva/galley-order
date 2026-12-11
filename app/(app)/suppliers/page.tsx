import { Suspense } from "react";
import { connection } from "next/server";
import { EmptyState } from "@/components/ui";
import { getSuppliers } from "@/lib/suppliers-store";
import { AddSupplierModal } from "./AddSupplierModal";
import { DumpSuppliersButton } from "./DumpSuppliersButton";
import { SuppliersTable } from "./SuppliersTable";

async function SuppliersContent() {
  await connection();
  const suppliers = await getSuppliers();
  const countLabel =
    suppliers.length === 1 ? "1 supplier" : `${suppliers.length} suppliers`;

  return (
    <SuppliersTable
      rows={suppliers}
      countLabel={countLabel}
      headerActions={
        <>
          <DumpSuppliersButton />
          <AddSupplierModal />
        </>
      }
    />
  );
}

export default function SuppliersPage() {
  return (
    <Suspense fallback={<EmptyState>Loading local suppliers…</EmptyState>}>
      <SuppliersContent />
    </Suspense>
  );
}
