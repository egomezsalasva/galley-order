import { asc, eq } from "drizzle-orm";
import { getDb } from "./db";
import { productProviders, providers } from "./db/schema";
import { enrichProvidersWithPrices } from "./product-pricing";
import {
  getPriceHistoryForProduct,
  getProductProviderPriceHistory,
} from "./product-providers-price-history-store";
import type { ProductProvider, ProductProviderLink } from "./types";

const BATCH = 200;

async function getProductProviderLinks(): Promise<ProductProviderLink[]> {
  const db = getDb();
  return db.select().from(productProviders);
}

export async function getProductProviders(): Promise<ProductProvider[]> {
  const [links, history] = await Promise.all([
    getProductProviderLinks(),
    getProductProviderPriceHistory(),
  ]);
  return enrichProvidersWithPrices(links, history);
}

export async function saveProductProviders(
  rows: ProductProviderLink[],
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
    const batch = rows.slice(i, i + BATCH).map((row) => ({
      productId: row.productId,
      providerId: row.providerId,
      providerName: row.providerName,
    }));
    await db.insert(productProviders).values(batch);
  }
}

/** Insert a single product↔provider link (does not replace other links). */
export async function addProductProviderLink(
  link: ProductProviderLink,
): Promise<void> {
  const db = getDb();
  await db
    .insert(providers)
    .values({
      id: link.providerId,
      name: link.providerName?.trim() || link.providerId,
      email: null,
      phone: null,
      holdedId: null,
    })
    .onConflictDoNothing();
  await db
    .insert(productProviders)
    .values({
      productId: link.productId,
      providerId: link.providerId,
      providerName: link.providerName,
    })
    .onConflictDoNothing();
}

export async function getProductProvidersForProduct(
  productId: string,
): Promise<ProductProvider[]> {
  const db = getDb();
  const [links, history] = await Promise.all([
    db
      .select()
      .from(productProviders)
      .where(eq(productProviders.productId, productId))
      .orderBy(asc(productProviders.providerName)),
    getPriceHistoryForProduct(productId),
  ]);
  return enrichProvidersWithPrices(links, history).sort((a, b) =>
    (a.providerName ?? a.providerId).localeCompare(
      b.providerName ?? b.providerId,
      "es",
    ),
  );
}
