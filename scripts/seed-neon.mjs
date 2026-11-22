/**
 * Seed Neon from local data/*.json (idempotent: truncates public tables first).
 *
 * Usage:
 *   pnpm db:seed
 *   node --env-file=.env scripts/seed-neon.mjs
 */

import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { neon } from "@neondatabase/serverless";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "..", "data");
const BATCH_SIZE = 200;

function requireDatabaseUrl() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    console.error(
      "DATABASE_URL is not set. Run with: node --env-file=.env scripts/seed-neon.mjs",
    );
    process.exit(1);
  }
  return url;
}

async function readJson(name) {
  const raw = await fs.readFile(path.join(DATA_DIR, `${name}.json`), "utf8");
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error(`${name}.json is not an array`);
  }
  return parsed;
}

function chunk(rows, size) {
  const out = [];
  for (let i = 0; i < rows.length; i += size) {
    out.push(rows.slice(i, i + size));
  }
  return out;
}

async function main() {
  const sql = neon(requireDatabaseUrl());

  const [clients, providers, products, productProviders, priceHistory, orders] =
    await Promise.all([
      readJson("clients"),
      readJson("providers"),
      readJson("products"),
      readJson("product-providers"),
      readJson("product-providers-price-history"),
      readJson("orders"),
    ]);

  const providerById = new Map(providers.map((row) => [row.id, row]));
  for (const row of productProviders) {
    if (!providerById.has(row.providerId)) {
      providerById.set(row.providerId, {
        id: row.providerId,
        name: row.providerName?.trim() || row.providerId,
        email: null,
        phone: null,
        holdedId: row.providerId,
      });
    }
  }
  for (const row of priceHistory) {
    if (!providerById.has(row.providerId)) {
      providerById.set(row.providerId, {
        id: row.providerId,
        name: row.providerId,
        email: null,
        phone: null,
        holdedId: row.providerId,
      });
    }
  }
  const providersToInsert = [...providerById.values()];

  const productIds = new Set(products.map((row) => row.id));
  const providerIds = new Set(providersToInsert.map((row) => row.id));
  const clientIds = new Set(clients.map((row) => row.id));

  const productProvidersOk = productProviders.filter(
    (row) => productIds.has(row.productId) && providerIds.has(row.providerId),
  );
  const priceHistoryOk = priceHistory.filter(
    (row) => productIds.has(row.productId) && providerIds.has(row.providerId),
  );
  const ordersOk = orders.filter((row) => clientIds.has(row.clientId));

  console.log("Clearing tables…");
  await sql`TRUNCATE TABLE
    orders,
    product_provider_price_history,
    product_providers,
    products,
    providers,
    clients
    RESTART IDENTITY CASCADE`;

  console.log(`Inserting clients (${clients.length})…`);
  for (const batch of chunk(clients, BATCH_SIZE)) {
    await sql`
      INSERT INTO clients (id, name, email, phone, city, holded_id)
      SELECT * FROM jsonb_to_recordset(${JSON.stringify(
        batch.map((row) => ({
          id: row.id,
          name: row.name,
          email: row.email,
          phone: row.phone,
          city: row.city ?? null,
          holded_id: row.holdedId,
        })),
      )}::jsonb) AS x(
        id text,
        name text,
        email text,
        phone text,
        city text,
        holded_id text
      )
    `;
  }

  console.log(`Inserting providers (${providersToInsert.length})…`);
  for (const batch of chunk(providersToInsert, BATCH_SIZE)) {
    await sql`
      INSERT INTO providers (id, name, email, phone, holded_id)
      SELECT * FROM jsonb_to_recordset(${JSON.stringify(
        batch.map((row) => ({
          id: row.id,
          name: row.name,
          email: row.email,
          phone: row.phone,
          holded_id: row.holdedId,
        })),
      )}::jsonb) AS x(
        id text,
        name text,
        email text,
        phone text,
        holded_id text
      )
    `;
  }

  console.log(`Inserting products (${products.length}, no cost)…`);
  for (const batch of chunk(products, BATCH_SIZE)) {
    await sql`
      INSERT INTO products (id, name, description, holded_id)
      SELECT * FROM jsonb_to_recordset(${JSON.stringify(
        batch.map((row) => ({
          id: row.id,
          name: row.name,
          description: row.description,
          holded_id: row.holdedId,
        })),
      )}::jsonb) AS x(
        id text,
        name text,
        description text,
        holded_id text
      )
    `;
  }

  console.log(
    `Inserting product_providers (${productProvidersOk.length}/${productProviders.length})…`,
  );
  for (const batch of chunk(productProvidersOk, BATCH_SIZE)) {
    await sql`
      INSERT INTO product_providers (
        product_id,
        provider_id,
        provider_name,
        purchase_price,
        last_updated_at
      )
      SELECT * FROM jsonb_to_recordset(${JSON.stringify(
        batch.map((row) => ({
          product_id: row.productId,
          provider_id: row.providerId,
          provider_name: row.providerName,
          purchase_price: row.purchasePrice,
          last_updated_at: row.lastUpdatedAt,
        })),
      )}::jsonb) AS x(
        product_id text,
        provider_id text,
        provider_name text,
        purchase_price text,
        last_updated_at timestamptz
      )
    `;
  }

  console.log(
    `Inserting price history (${priceHistoryOk.length}/${priceHistory.length})…`,
  );
  for (const batch of chunk(priceHistoryOk, BATCH_SIZE)) {
    await sql`
      INSERT INTO product_provider_price_history (
        id,
        product_id,
        provider_id,
        price,
        previous_price,
        changed_at
      )
      SELECT * FROM jsonb_to_recordset(${JSON.stringify(
        batch.map((row) => ({
          id: row.id,
          product_id: row.productId,
          provider_id: row.providerId,
          price: row.price,
          previous_price: row.previousPrice,
          changed_at: row.changedAt,
        })),
      )}::jsonb) AS x(
        id text,
        product_id text,
        provider_id text,
        price text,
        previous_price text,
        changed_at timestamptz
      )
    `;
  }

  console.log(`Inserting orders (${ordersOk.length}/${orders.length})…`);
  for (const batch of chunk(ordersOk, BATCH_SIZE)) {
    await sql`
      INSERT INTO orders (id, client_id, created_at, raw_message, status, lines)
      SELECT * FROM jsonb_to_recordset(${JSON.stringify(
        batch.map((row) => ({
          id: row.id,
          client_id: row.clientId,
          created_at: row.createdAt,
          raw_message: row.rawMessage,
          status: row.status,
          lines: row.lines,
        })),
      )}::jsonb) AS x(
        id text,
        client_id text,
        created_at timestamptz,
        raw_message text,
        status text,
        lines jsonb
      )
    `;
  }

  const counts = await sql`
    SELECT
      (SELECT count(*)::int FROM clients) AS clients,
      (SELECT count(*)::int FROM providers) AS providers,
      (SELECT count(*)::int FROM products) AS products,
      (SELECT count(*)::int FROM product_providers) AS product_providers,
      (SELECT count(*)::int FROM product_provider_price_history) AS price_history,
      (SELECT count(*)::int FROM orders) AS orders
  `;

  console.log("Done.", counts[0]);
  const stubProviders = providersToInsert.length - providers.length;
  if (stubProviders > 0) {
    console.log(
      `Note: inserted ${stubProviders} stub providers referenced by product prices but missing from providers.json.`,
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
