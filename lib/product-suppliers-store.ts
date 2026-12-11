import { asc, eq } from "drizzle-orm";
import { getDb } from "./db";
import { productSuppliers, suppliers } from "./db/schema";
import { enrichSuppliersWithPrices } from "./product-pricing";
import {
  getPriceHistoryForProduct,
  getProductSupplierPriceHistory,
} from "./product-suppliers-price-history-store";
import type { ProductSupplier, ProductSupplierLink } from "./types";

const BATCH = 200;

async function getProductSupplierLinks(): Promise<ProductSupplierLink[]> {
  const db = getDb();
  return db.select().from(productSuppliers);
}

export async function getProductSuppliers(): Promise<ProductSupplier[]> {
  const [links, history] = await Promise.all([
    getProductSupplierLinks(),
    getProductSupplierPriceHistory(),
  ]);
  return enrichSuppliersWithPrices(links, history);
}

export async function saveProductSuppliers(
  rows: ProductSupplierLink[],
): Promise<void> {
  const db = getDb();

  // Ensure FK targets exist (Holded suppliers may not be in suppliers dump).
  const byId = new Map<string, string | null>();
  for (const row of rows) {
    if (!byId.has(row.supplierId)) {
      byId.set(row.supplierId, row.supplierName);
    }
  }
  const missing = [...byId.entries()];
  for (let i = 0; i < missing.length; i += BATCH) {
    const batch = missing.slice(i, i + BATCH).map(([id, name]) => ({
      id,
      name: name?.trim() || id,
      email: null,
      phone: null,
      city: null,
      website: null,
      address: null,
      postalCode: null,
      province: null,
      country: null,
      countryCode: null,
      holdedId: id,
      isPerson: null,
      tradeName: null,
      taxId: null,
      vatNumber: null,
      supplierAccount: null,
      iban: null,
      swift: null,
      language: null,
      currency: null,
      paymentMethod: null,
      dueDays: null,
    }));
    await db.insert(suppliers).values(batch).onConflictDoNothing();
  }

  await db.delete(productSuppliers);
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH).map((row) => ({
      productId: row.productId,
      supplierId: row.supplierId,
      supplierName: row.supplierName,
    }));
    await db.insert(productSuppliers).values(batch);
  }
}

/** Insert a single product↔supplier link (does not replace other links). */
export async function addProductSupplierLink(
  link: ProductSupplierLink,
): Promise<void> {
  const db = getDb();
  await db
    .insert(suppliers)
    .values({
      id: link.supplierId,
      name: link.supplierName?.trim() || link.supplierId,
      email: null,
      phone: null,
      city: null,
      website: null,
      address: null,
      postalCode: null,
      province: null,
      country: null,
      countryCode: null,
      holdedId: null,
      isPerson: null,
      tradeName: null,
      taxId: null,
      vatNumber: null,
      supplierAccount: null,
      iban: null,
      swift: null,
      language: null,
      currency: null,
      paymentMethod: null,
      dueDays: null,
    })
    .onConflictDoNothing();
  await db
    .insert(productSuppliers)
    .values({
      productId: link.productId,
      supplierId: link.supplierId,
      supplierName: link.supplierName,
    })
    .onConflictDoNothing();
}

export async function getProductSuppliersForProduct(
  productId: string,
): Promise<ProductSupplier[]> {
  const db = getDb();
  const [links, history] = await Promise.all([
    db
      .select()
      .from(productSuppliers)
      .where(eq(productSuppliers.productId, productId))
      .orderBy(asc(productSuppliers.supplierName)),
    getPriceHistoryForProduct(productId),
  ]);
  return enrichSuppliersWithPrices(links, history).sort((a, b) =>
    (a.supplierName ?? a.supplierId).localeCompare(
      b.supplierName ?? b.supplierId,
      "es",
    ),
  );
}
