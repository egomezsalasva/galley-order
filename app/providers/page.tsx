import { Suspense } from "react";
import { connection } from "next/server";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { getProviders } from "@/lib/providers-store";
import { ProvidersTable } from "./ProvidersTable";

async function ProvidersContent() {
  await connection();
  const providers = await getProviders();
  const countLabel =
    providers.length === 1 ? "1 provider" : `${providers.length} providers`;

  return (
    <>
      <PageHeader
        title="Providers"
        description={`Local dump of Holded suppliers · ${countLabel}. Remove only deletes locally — Holded is unchanged.`}
        actions={<Badge tone="neutral">{countLabel}</Badge>}
      />

      {providers.length === 0 ? (
        <EmptyState>No local providers yet.</EmptyState>
      ) : (
        <ProvidersTable rows={providers} />
      )}
    </>
  );
}

export default function ProvidersPage() {
  return (
    <Suspense fallback={<EmptyState>Loading local providers…</EmptyState>}>
      <ProvidersContent />
    </Suspense>
  );
}
