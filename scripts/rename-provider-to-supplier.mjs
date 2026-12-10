/**
 * One-shot: rename provider → supplier tables/columns and migrate JSON/kinds.
 * Safe to re-run (skips steps when already renamed).
 *
 *   node --env-file=.env scripts/rename-provider-to-supplier.mjs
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

async function tableExists(sql, name) {
  const rows = await sql`
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = ${name}
    LIMIT 1
  `;
  return rows.length > 0;
}

async function columnExists(sql, table, column) {
  const rows = await sql`
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = ${table}
      AND column_name = ${column}
    LIMIT 1
  `;
  return rows.length > 0;
}

const sql = neon(resolveUrl());

console.log("[migrate] provider → supplier");

if (await tableExists(sql, "providers")) {
  if (await tableExists(sql, "suppliers")) {
    throw new Error("Both providers and suppliers exist — resolve manually");
  }
  await sql`ALTER TABLE providers RENAME TO suppliers`;
  console.log("[migrate] renamed table providers → suppliers");
} else {
  console.log("[migrate] suppliers table already present");
}

if (await tableExists(sql, "product_providers")) {
  if (await tableExists(sql, "product_suppliers")) {
    throw new Error(
      "Both product_providers and product_suppliers exist — resolve manually",
    );
  }
  await sql`ALTER TABLE product_providers RENAME TO product_suppliers`;
  console.log("[migrate] renamed table product_providers → product_suppliers");
} else {
  console.log("[migrate] product_suppliers table already present");
}

if (await columnExists(sql, "product_suppliers", "provider_id")) {
  await sql`ALTER TABLE product_suppliers RENAME COLUMN provider_id TO supplier_id`;
  console.log("[migrate] product_suppliers.provider_id → supplier_id");
}
if (await columnExists(sql, "product_suppliers", "provider_name")) {
  await sql`ALTER TABLE product_suppliers RENAME COLUMN provider_name TO supplier_name`;
  console.log("[migrate] product_suppliers.provider_name → supplier_name");
}

if (await tableExists(sql, "product_provider_price_history")) {
  if (await tableExists(sql, "product_supplier_price_history")) {
    throw new Error(
      "Both product_provider_price_history and product_supplier_price_history exist — resolve manually",
    );
  }
  await sql`ALTER TABLE product_provider_price_history RENAME TO product_supplier_price_history`;
  console.log(
    "[migrate] renamed table product_provider_price_history → product_supplier_price_history",
  );
} else {
  console.log("[migrate] product_supplier_price_history already present");
}

if (await columnExists(sql, "product_supplier_price_history", "provider_id")) {
  await sql`ALTER TABLE product_supplier_price_history RENAME COLUMN provider_id TO supplier_id`;
  console.log(
    "[migrate] product_supplier_price_history.provider_id → supplier_id",
  );
}

const kindResult = await sql`
  UPDATE order_invoices
  SET kind = 'supplier'
  WHERE kind = 'provider'
  RETURNING id
`;
console.log(`[migrate] order_invoices kind: ${kindResult.length} row(s)`);

const orderResult = await sql`
  UPDATE orders
  SET lines = (
    SELECT COALESCE(jsonb_agg(
      CASE
        WHEN elem ? 'providerId' THEN
          (elem - 'providerId' - 'providerName')
          || jsonb_build_object(
            'supplierId', elem->'providerId',
            'supplierName', elem->'providerName'
          )
        ELSE elem
      END
    ), '[]'::jsonb)
    FROM jsonb_array_elements(COALESCE(lines, '[]'::jsonb)) AS elem
  )
  WHERE lines::text LIKE '%providerId%'
  RETURNING id
`;
console.log(`[migrate] orders.lines jsonb: ${orderResult.length} row(s)`);

console.log("[migrate] done");
