/**
 * One-shot: rename history.price → purchase_price, add selling_price,
 * drop previous_price, backfill history from product_providers, then
 * drop purchase_price/last_updated_at from product_providers.
 *
 * Usage: node --env-file=.env scripts/migrate-price-history.mjs
 *        USE_TESTING_DB=1 node --env-file=.env scripts/migrate-price-history.mjs
 */
import { neon } from "@neondatabase/serverless";

function resolveUrl() {
  const useTesting =
    process.env.USE_TESTING_DB === "1" || process.env.USE_TESTING_DB === "true";
  const url = (
    useTesting ? process.env.DATABASE_TESTING_URL : process.env.DATABASE_URL
  )?.trim();
  if (!url) {
    throw new Error(
      useTesting
        ? "DATABASE_TESTING_URL is missing"
        : "DATABASE_URL is missing",
    );
  }
  return url;
}

const sql = neon(resolveUrl());

async function columnExists(table, column) {
  const rows = await sql`
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = ${table}
      AND column_name = ${column}
    LIMIT 1
  `;
  return rows.length > 0;
}

async function main() {
  if (
    (await columnExists("product_provider_price_history", "price")) &&
    !(await columnExists("product_provider_price_history", "purchase_price"))
  ) {
    await sql`ALTER TABLE product_provider_price_history RENAME COLUMN price TO purchase_price`;
    console.log("renamed price → purchase_price");
  }

  if (
    !(await columnExists("product_provider_price_history", "selling_price"))
  ) {
    await sql`ALTER TABLE product_provider_price_history ADD COLUMN selling_price text`;
    console.log("added selling_price");
  }

  if (await columnExists("product_provider_price_history", "previous_price")) {
    await sql`ALTER TABLE product_provider_price_history DROP COLUMN previous_price`;
    console.log("dropped previous_price");
  }

  if (await columnExists("product_providers", "purchase_price")) {
    const inserted = await sql`
      INSERT INTO product_provider_price_history (
        id, product_id, provider_id, purchase_price, selling_price, changed_at
      )
      SELECT
        'pph_mig_' || pp.product_id || '_' || pp.provider_id,
        pp.product_id,
        pp.provider_id,
        pp.purchase_price,
        NULL,
        COALESCE(pp.last_updated_at, NOW())
      FROM product_providers pp
      WHERE NOT EXISTS (
        SELECT 1
        FROM product_provider_price_history h
        WHERE h.product_id = pp.product_id
          AND h.provider_id = pp.provider_id
      )
      ON CONFLICT (id) DO NOTHING
      RETURNING id
    `;
    console.log(
      `backfilled ${inserted.length} history rows from product_providers`,
    );

    await sql`ALTER TABLE product_providers DROP COLUMN purchase_price`;
    console.log("dropped product_providers.purchase_price");
  }

  if (await columnExists("product_providers", "last_updated_at")) {
    await sql`ALTER TABLE product_providers DROP COLUMN last_updated_at`;
    console.log("dropped product_providers.last_updated_at");
  }

  console.log("migrate-price-history done");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
