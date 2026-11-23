function truthyEnv(value: string | undefined): boolean {
  const normalized = value?.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes";
}

export function isUsingTestingDatabase(): boolean {
  return truthyEnv(process.env.USE_TESTING_DB);
}

/** Prefers DATABASE_TESTING_URL when USE_TESTING_DB is set. */
export function resolveDatabaseUrl(): string {
  const useTesting = isUsingTestingDatabase();
  const url = (
    useTesting ? process.env.DATABASE_TESTING_URL : process.env.DATABASE_URL
  )?.trim();

  if (!url) {
    throw new Error(
      useTesting
        ? "DATABASE_TESTING_URL is missing. Add your Neon branch connection string to .env"
        : "DATABASE_URL is missing. Add your Neon connection string to .env",
    );
  }

  return url;
}
