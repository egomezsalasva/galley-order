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

export function getDb() {
  return drizzle({ client: neon(requireDatabaseUrl()), schema });
}

export type Db = ReturnType<typeof getDb>;
