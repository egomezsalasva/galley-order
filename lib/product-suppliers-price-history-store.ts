import { desc, eq, isNotNull } from "drizzle-orm";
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

/**
 * For each product, the supplier most often used on recorded order purchases
 * (rows with orderId). Ties break toward the most recent purchase.
 */
export async function getPreferredSupplierIdsByPurchaseHistory(): Promise<
  Map<string, string>
> {
  const db = getDb();
  const rows = await db
    .select({
      productId: productSupplierPriceHistory.productId,
      supplierId: productSupplierPriceHistory.supplierId,
      changedAt: productSupplierPriceHistory.changedAt,
    })
    .from(productSupplierPriceHistory)
    .where(isNotNull(productSupplierPriceHistory.orderId));

  const stats = new Map<
    string,
    Map<string, { count: number; latest: string }>
  >();

  for (const row of rows) {
    const bySupplier = stats.get(row.productId) ?? new Map();
    const current = bySupplier.get(row.supplierId) ?? {
      count: 0,
      latest: row.changedAt,
    };
    current.count += 1;
    if (row.changedAt > current.latest) current.latest = row.changedAt;
    bySupplier.set(row.supplierId, current);
    stats.set(row.productId, bySupplier);
  }

  const preferred = new Map<string, string>();
  for (const [productId, bySupplier] of stats) {
    let bestId: string | null = null;
    let bestCount = -1;
    let bestLatest = "";
    for (const [supplierId, info] of bySupplier) {
      if (
        info.count > bestCount ||
        (info.count === bestCount && info.latest > bestLatest)
      ) {
        bestId = supplierId;
        bestCount = info.count;
        bestLatest = info.latest;
      }
    }
    if (bestId) preferred.set(productId, bestId);
  }

  return preferred;
}
