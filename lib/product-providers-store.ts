import { asc, eq } from "drizzle-orm";
import { getDb } from "./db";
import { productProviders, providers } from "./db/schema";
import type { ProductProvider } from "./types";

const BATCH = 200;

export async function getProductProviders(): Promise<ProductProvider[]> {
  const db = getDb();
  return db.select().from(productProviders);
}

export async function saveProductProviders(
  rows: ProductProvider[],
): Promise<void> {
  const db = getDb();

  // Ensure FK targets exist (Holded suppliers may not be in providers dump).
  const byId = new Map<string, string | null>();
  for (const row of rows) {
    if (!byId.has(row.providerId)) {
      byId.set(row.providerId, row.providerName);
    }
  }
  const missing = [...byId.entries()];
  for (let i = 0; i < missing.length; i += BATCH) {
    const batch = missing.slice(i, i + BATCH).map(([id, name]) => ({
      id,
      name: name?.trim() || id,
      email: null,
      phone: null,
      holdedId: id,
    }));
    await db.insert(providers).values(batch).onConflictDoNothing();
  }

  await db.delete(productProviders);
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    await db.insert(productProviders).values(batch);
  }
}

export async function getProductProvidersForProduct(
  productId: string,
): Promise<ProductProvider[]> {
  const db = getDb();
  return db
    .select()
    .from(productProviders)
    .where(eq(productProviders.productId, productId))
    .orderBy(asc(productProviders.providerName));
}
