import { asc, eq, sql } from "drizzle-orm";
import { getDb } from "./db";
import { clients } from "./db/schema";
import type { Client } from "./types";

const BATCH = 200;

export async function getClients(): Promise<Client[]> {
  const db = getDb();
  return db.select().from(clients).orderBy(asc(clients.name));
}

export async function clientById(id: string): Promise<Client | undefined> {
  const db = getDb();
  const rows = await db
    .select()
    .from(clients)
    .where(eq(clients.id, id))
    .limit(1);
  return rows[0];
}

export async function saveClients(rows: Client[]): Promise<void> {
  const db = getDb();
  const ids = rows.map((row) => row.id);

  if (ids.length === 0) {
    await db.execute(sql`
      DELETE FROM clients
      WHERE NOT EXISTS (
        SELECT 1 FROM orders WHERE orders.client_id = clients.id
      )
    `);
    return;
  }

  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    await db
      .insert(clients)
      .values(batch)
      .onConflictDoUpdate({
        target: clients.id,
        set: {
          name: sql`excluded.name`,
          email: sql`excluded.email`,
          phone: sql`excluded.phone`,
          city: sql`excluded.city`,
          holdedId: sql`excluded.holded_id`,
        },
      });
  }

  await db.execute(sql`
    DELETE FROM clients
    WHERE id NOT IN (${sql.join(
      ids.map((id) => sql`${id}`),
      sql`, `,
    )})
    AND NOT EXISTS (
      SELECT 1 FROM orders WHERE orders.client_id = clients.id
    )
  `);
}

export async function removeClientById(id: string): Promise<void> {
  const db = getDb();
  await db.delete(clients).where(eq(clients.id, id));
}
