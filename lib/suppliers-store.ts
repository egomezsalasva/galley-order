import { asc, eq, sql } from "drizzle-orm";
import { getDb } from "./db";
import { suppliers } from "./db/schema";
import type { Supplier } from "./types";

const BATCH = 200;

export async function getSuppliers(): Promise<Supplier[]> {
  const db = getDb();
  return db.select().from(suppliers).orderBy(asc(suppliers.name));
}

export async function supplierById(id: string): Promise<Supplier | undefined> {
  const db = getDb();
  const rows = await db
    .select()
    .from(suppliers)
    .where(eq(suppliers.id, id))
    .limit(1);
  return rows[0];
}

export async function insertSupplier(row: Supplier): Promise<void> {
  const db = getDb();
  await db.insert(suppliers).values(row);
}

export async function saveSuppliers(
  rows: Supplier[],
): Promise<{ removed: number }> {
  const db = getDb();
  const ids = [
    ...new Set(rows.map((row) => row.id.trim()).filter((id) => id.length > 0)),
  ];

  const before = await db.select({ id: suppliers.id }).from(suppliers);
  const beforeIds = new Set(before.map((row) => row.id));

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
  } else {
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
            city: sql`excluded.city`,
            website: sql`excluded.website`,
            address: sql`excluded.address`,
            postalCode: sql`excluded.postal_code`,
            province: sql`excluded.province`,
            country: sql`excluded.country`,
            countryCode: sql`excluded.country_code`,
            holdedId: sql`excluded.holded_id`,
            isPerson: sql`excluded.is_person`,
            tradeName: sql`excluded.trade_name`,
            taxId: sql`excluded.tax_id`,
            vatNumber: sql`excluded.vat_number`,
            supplierAccount: sql`excluded.supplier_account`,
            iban: sql`excluded.iban`,
            swift: sql`excluded.swift`,
            language: sql`excluded.language`,
            currency: sql`excluded.currency`,
            paymentMethod: sql`excluded.payment_method`,
            dueDays: sql`excluded.due_days`,
          },
        });
    }

    const idList = sql.join(
      ids.map((id) => sql`${id}`),
      sql`, `,
    );

    // Drop locals not present in Holded (by id or holded_id).
    // Keep rows still linked to product prices (e.g. stubs from seed).
    await db.execute(sql`
      DELETE FROM suppliers
      WHERE id NOT IN (${idList})
        AND (holded_id IS NULL OR holded_id NOT IN (${idList}))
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

  const after = await db.select({ id: suppliers.id }).from(suppliers);
  const afterIds = new Set(after.map((row) => row.id));
  let removed = 0;
  for (const id of beforeIds) {
    if (!afterIds.has(id)) removed += 1;
  }
  return { removed };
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
