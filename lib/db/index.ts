import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

function requireDatabaseUrl(): string {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error(
      "DATABASE_URL is missing. Add your Neon connection string to .env",
    );
  }
  return url;
}

type AppDb = ReturnType<typeof drizzle<typeof schema>>;

let cached: AppDb | null = null;

export function getDb(): AppDb {
  if (cached) return cached;
  cached = drizzle({ client: neon(requireDatabaseUrl()), schema });
  return cached;
}

export type Db = AppDb;
