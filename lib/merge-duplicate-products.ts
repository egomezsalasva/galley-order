import { inArray } from "drizzle-orm";
import { getDb } from "./db";
import { productSupplierPriceHistory, productSuppliers } from "./db/schema";
import { getOrders, updateOrder } from "./orders-store";
import { newHistoryId } from "./product-pricing";
import { removeProductById } from "./products-store";

/**
 * Merge extras into keeper in the local Neon DB only (no Holded writes):
 * copy missing supplier links + price history, remap order lines, delete extras.
 */
export async function mergeDuplicateProducts(
  keeperId: string,
  extraIds: string[],
): Promise<void> {
  const uniqueExtras = [...new Set(extraIds)].filter((id) => id !== keeperId);
  if (uniqueExtras.length === 0) return;

  const db = getDb();

  const links = await db
    .select()
    .from(productSuppliers)
    .where(inArray(productSuppliers.productId, uniqueExtras));

  if (links.length > 0) {
    await db
      .insert(productSuppliers)
      .values(
        links.map((row) => ({
          productId: keeperId,
          supplierId: row.supplierId,
          supplierName: row.supplierName,
        })),
      )
      .onConflictDoNothing();
  }

  const history = await db
    .select()
    .from(productSupplierPriceHistory)
    .where(inArray(productSupplierPriceHistory.productId, uniqueExtras));

  if (history.length > 0) {
    await db.insert(productSupplierPriceHistory).values(
      history.map((row) => ({
        id: newHistoryId(),
        productId: keeperId,
        supplierId: row.supplierId,
        purchasePrice: row.purchasePrice,
        sellingPrice: row.sellingPrice,
        changedAt: row.changedAt,
        orderId: row.orderId ?? null,
      })),
    );
  }

  const extraSet = new Set(uniqueExtras);
  const orders = await getOrders();
  for (const order of orders) {
    let changed = false;
    const nextLines = order.lines.map((line) => {
      if (line.productId && extraSet.has(line.productId)) {
        changed = true;
        return { ...line, productId: keeperId };
      }
      return line;
    });
    if (changed) {
      await updateOrder({ ...order, lines: nextLines });
    }
  }

  for (const id of uniqueExtras) {
    await removeProductById(id);
  }
}
