import { desc, eq } from "drizzle-orm";
import { getDb } from "./db";
import { productProviderPriceHistory } from "./db/schema";
import type { ProductProviderPriceHistory } from "./types";

const BATCH = 200;

export async function getProductProviderPriceHistory(): Promise<
  ProductProviderPriceHistory[]
> {
  const db = getDb();
  return db.select().from(productProviderPriceHistory);
}

export async function saveProductProviderPriceHistory(
  rows: ProductProviderPriceHistory[],
): Promise<void> {
  const db = getDb();
  await db.delete(productProviderPriceHistory);

  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    await db.insert(productProviderPriceHistory).values(batch);
  }
}

export async function getPriceHistoryForProduct(
  productId: string,
): Promise<ProductProviderPriceHistory[]> {
  const db = getDb();
  return db
    .select()
    .from(productProviderPriceHistory)
    .where(eq(productProviderPriceHistory.productId, productId))
    .orderBy(desc(productProviderPriceHistory.changedAt));
}

export async function removePriceHistoryForProduct(
  productId: string,
): Promise<void> {
  const db = getDb();
  await db
    .delete(productProviderPriceHistory)
    .where(eq(productProviderPriceHistory.productId, productId));
}
