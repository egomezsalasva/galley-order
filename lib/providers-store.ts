import { asc, eq, sql } from "drizzle-orm";
import { getDb } from "./db";
import { providers } from "./db/schema";
import type { Provider } from "./types";

const BATCH = 200;

export async function getProviders(): Promise<Provider[]> {
  const db = getDb();
  return db.select().from(providers).orderBy(asc(providers.name));
}

export async function saveProviders(rows: Provider[]): Promise<void> {
  const db = getDb();
  const ids = rows.map((row) => row.id);

  if (ids.length === 0) {
    await db.execute(sql`
      DELETE FROM providers
      WHERE NOT EXISTS (
        SELECT 1 FROM product_providers
        WHERE product_providers.provider_id = providers.id
      )
      AND NOT EXISTS (
        SELECT 1 FROM product_provider_price_history
        WHERE product_provider_price_history.provider_id = providers.id
      )
    `);
    return;
  }

  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    await db
      .insert(providers)
      .values(batch)
      .onConflictDoUpdate({
        target: providers.id,
        set: {
          name: sql`excluded.name`,
          email: sql`excluded.email`,
          phone: sql`excluded.phone`,
          holdedId: sql`excluded.holded_id`,
        },
      });
  }

  // Keep providers still linked to product prices (e.g. stubs from seed).
  await db.execute(sql`
    DELETE FROM providers
    WHERE id NOT IN (${sql.join(
      ids.map((id) => sql`${id}`),
      sql`, `,
    )})
    AND NOT EXISTS (
      SELECT 1 FROM product_providers
      WHERE product_providers.provider_id = providers.id
    )
    AND NOT EXISTS (
      SELECT 1 FROM product_provider_price_history
      WHERE product_provider_price_history.provider_id = providers.id
    )
  `);
}

export async function removeProviderById(id: string): Promise<void> {
  const db = getDb();
  await db.delete(providers).where(eq(providers.id, id));
}

export function newLocalProviderId(): string {
  return `prov_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function addProvider(provider: Provider): Promise<Provider> {
  const db = getDb();
  await db.insert(providers).values(provider);
  return provider;
}
