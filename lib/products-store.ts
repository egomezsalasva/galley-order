import { asc, eq, sql } from "drizzle-orm";
import { getDb } from "./db";
import { products } from "./db/schema";
import type { Product } from "./types";

const BATCH = 200;

export async function getProducts(): Promise<Product[]> {
  const db = getDb();
  return db.select().from(products).orderBy(asc(products.name));
}

export async function getProductById(id: string): Promise<Product | undefined> {
  const db = getDb();
  const rows = await db
    .select()
    .from(products)
    .where(eq(products.id, id))
    .limit(1);
  return rows[0];
}

export async function saveProducts(rows: Product[]): Promise<void> {
  const db = getDb();
  const ids = rows.map((row) => row.id);

  if (ids.length === 0) {
    await db.delete(products);
    return;
  }

  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    await db
      .insert(products)
      .values(batch)
      .onConflictDoUpdate({
        target: products.id,
        set: {
          name: sql`excluded.name`,
          description: sql`excluded.description`,
          holdedId: sql`excluded.holded_id`,
        },
      });
  }

  // Cascade removes product_providers + price history for dropped catalog ids.
  await db.execute(sql`
    DELETE FROM products
    WHERE id NOT IN (${sql.join(
      ids.map((id) => sql`${id}`),
      sql`, `,
    )})
  `);
}

export async function removeProductById(id: string): Promise<void> {
  const db = getDb();
  await db.delete(products).where(eq(products.id, id));
}

export function newLocalProductId(): string {
  return `prod_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function addProduct(product: Product): Promise<Product> {
  const db = getDb();
  await db.insert(products).values(product);
  return product;
}
