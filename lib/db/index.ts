import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";
import { resolveDatabaseUrl } from "./url";

type AppDb = ReturnType<typeof drizzle<typeof schema>>;

let cached: AppDb | null = null;
let cachedUrl: string | null = null;

export function getDb(): AppDb {
  const url = resolveDatabaseUrl();
  if (cached && cachedUrl === url) return cached;
  cached = drizzle({ client: neon(url), schema });
  cachedUrl = url;
  return cached;
}

export type Db = AppDb;
export { isUsingTestingDatabase, resolveDatabaseUrl } from "./url";
