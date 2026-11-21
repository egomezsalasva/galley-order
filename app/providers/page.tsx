import { Suspense } from "react";
import { connection } from "next/server";
import {
  Badge,
  Button,
  DataTable,
  EmptyState,
  Mono,
  Muted,
  PageHeader,
} from "@/components/ui";
import { getProviders } from "@/lib/providers-store";
import { dumpProvidersFromHolded, removeProvider } from "./actions";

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
        actions={
          <>
            <Badge tone="neutral">{countLabel}</Badge>
            <form action={dumpProvidersFromHolded}>
              <Button>Dump from Holded</Button>
            </form>
          </>
        }
      />

      {providers.length === 0 ? (
        <EmptyState>
          No local providers yet. Use “Dump from Holded” to import suppliers.
        </EmptyState>
      ) : (
        <DataTable>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Phone</th>
              <th>Holded ID</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {providers.map((provider) => (
              <tr key={provider.id}>
                <td>{provider.name}</td>
                <td>{provider.email ? provider.email : <Muted>—</Muted>}</td>
                <td>{provider.phone ? provider.phone : <Muted>—</Muted>}</td>
                <td>
                  {provider.holdedId ? (
                    <Mono>{provider.holdedId}</Mono>
                  ) : (
                    <Muted>—</Muted>
                  )}
                </td>
                <td>
                  <form action={removeProvider.bind(null, provider.id)}>
                    <Button variant="danger">Remove</Button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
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
