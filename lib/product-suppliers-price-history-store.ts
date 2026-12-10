import { desc, eq } from "drizzle-orm";
import { getDb } from "./db";
import { productSupplierPriceHistory } from "./db/schema";
import type { ProductSupplierPriceHistory } from "./types";

const BATCH = 200;

export async function getProductSupplierPriceHistory(): Promise<
  ProductSupplierPriceHistory[]
> {
  const db = getDb();
  return db.select().from(productSupplierPriceHistory);
}

export async function saveProductSupplierPriceHistory(
  rows: ProductSupplierPriceHistory[],
): Promise<void> {
  const db = getDb();
  await db.delete(productSupplierPriceHistory);

  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    await db.insert(productSupplierPriceHistory).values(batch);
  }
}

export async function appendProductSupplierPriceHistory(
  row: ProductSupplierPriceHistory,
): Promise<void> {
  const db = getDb();
  await db.insert(productSupplierPriceHistory).values(row);
}

export async function getPriceHistoryForProduct(
  productId: string,
): Promise<ProductSupplierPriceHistory[]> {
  const db = getDb();
  return db
    .select()
    .from(productSupplierPriceHistory)
    .where(eq(productSupplierPriceHistory.productId, productId))
    .orderBy(desc(productSupplierPriceHistory.changedAt));
}
