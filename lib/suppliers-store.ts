import { asc, eq, sql } from "drizzle-orm";
import { getDb } from "./db";
import { suppliers } from "./db/schema";
import type { Supplier } from "./types";

const BATCH = 200;

export async function getSuppliers(): Promise<Supplier[]> {
  const db = getDb();
  return db.select().from(suppliers).orderBy(asc(suppliers.name));
}

export async function saveSuppliers(rows: Supplier[]): Promise<void> {
  const db = getDb();
  const ids = rows.map((row) => row.id);

  if (ids.length === 0) {
    await db.execute(sql`
      DELETE FROM suppliers
      WHERE NOT EXISTS (
        SELECT 1 FROM product_suppliers
        WHERE product_suppliers.supplier_id = suppliers.id
      )
      AND NOT EXISTS (
        SELECT 1 FROM product_supplier_price_history
        WHERE product_supplier_price_history.supplier_id = suppliers.id
      )
    `);
    return;
  }

  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    await db
      .insert(suppliers)
      .values(batch)
      .onConflictDoUpdate({
        target: suppliers.id,
        set: {
          name: sql`excluded.name`,
          email: sql`excluded.email`,
          phone: sql`excluded.phone`,
          holdedId: sql`excluded.holded_id`,
        },
      });
  }

  // Keep suppliers still linked to product prices (e.g. stubs from seed).
  await db.execute(sql`
    DELETE FROM suppliers
    WHERE id NOT IN (${sql.join(
      ids.map((id) => sql`${id}`),
      sql`, `,
    )})
    AND NOT EXISTS (
      SELECT 1 FROM product_suppliers
      WHERE product_suppliers.supplier_id = suppliers.id
    )
    AND NOT EXISTS (
      SELECT 1 FROM product_supplier_price_history
      WHERE product_supplier_price_history.supplier_id = suppliers.id
    )
  `);
}

export async function removeSupplierById(id: string): Promise<void> {
  const db = getDb();
  await db.delete(suppliers).where(eq(suppliers.id, id));
}

export function newLocalSupplierId(): string {
  return `supp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function addSupplier(supplier: Supplier): Promise<Supplier> {
  const db = getDb();
  await db.insert(suppliers).values(supplier);
  return supplier;
}
