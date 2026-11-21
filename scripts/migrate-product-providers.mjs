/**
 * One-time: split legacy products.json supplier/purchasePrice into
 * product-providers + product-providers-price-history, slim catalog.
 *
 * Usage: node scripts/migrate-product-providers.mjs
 */

import { readFileSync, writeFileSync, existsSync } from "fs";
import path from "path";

const root = process.cwd();
const productsPath = path.join(root, "data", "products.json");
const providersPath = path.join(root, "data", "product-providers.json");
const historyPath = path.join(
  root,
  "data",
  "product-providers-price-history.json",
);

function pricesEqual(a, b) {
  return (
    String(a).trim().replace(/\s/g, "").replace(",", ".") ===
    String(b).trim().replace(/\s/g, "").replace(",", ".")
  );
}

function newHistoryId() {
  return `pph_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function upsert(providers, history, input, at) {
  const idx = providers.findIndex(
    (r) => r.productId === input.productId && r.providerId === input.providerId,
  );
  if (idx === -1) {
    providers.push({
      productId: input.productId,
      providerId: input.providerId,
      providerName: input.providerName,
      purchasePrice: input.purchasePrice,
      lastUpdatedAt: at,
    });
    history.push({
      id: newHistoryId(),
      productId: input.productId,
      providerId: input.providerId,
      price: input.purchasePrice,
      previousPrice: null,
      changedAt: at,
    });
    return;
  }
  const existing = providers[idx];
  if (pricesEqual(existing.purchasePrice, input.purchasePrice)) {
    if (input.providerName && input.providerName !== existing.providerName) {
      providers[idx] = { ...existing, providerName: input.providerName };
    }
    return;
  }
  providers[idx] = {
    ...existing,
    providerName: input.providerName ?? existing.providerName,
    purchasePrice: input.purchasePrice,
    lastUpdatedAt: at,
  };
  history.push({
    id: newHistoryId(),
    productId: input.productId,
    providerId: input.providerId,
    price: input.purchasePrice,
    previousPrice: existing.purchasePrice,
    changedAt: at,
  });
}

const products = JSON.parse(readFileSync(productsPath, "utf8"));
const alreadyMigrated = existsSync(providersPath)
  ? JSON.parse(readFileSync(providersPath, "utf8"))
  : [];

if (Array.isArray(alreadyMigrated) && alreadyMigrated.length > 0) {
  console.log(
    `Skip: ${providersPath} already has ${alreadyMigrated.length} rows.`,
  );
  process.exit(0);
}

const at = new Date().toISOString();
const providers = [];
const history = [];
let linked = 0;

for (const p of products) {
  const supplierId = p.supplierId?.trim?.() || null;
  const purchasePrice = p.purchasePrice?.trim?.() || null;
  if (supplierId && purchasePrice) {
    upsert(
      providers,
      history,
      {
        productId: p.id,
        providerId: supplierId,
        providerName: p.supplierName ?? null,
        purchasePrice,
      },
      at,
    );
    linked += 1;
  }
}

const catalog = products.map((p) => ({
  id: p.id,
  name: p.name,
  description: p.description ?? null,
  cost: p.cost ?? null,
  holdedId: p.holdedId ?? p.id,
}));

writeFileSync(productsPath, `${JSON.stringify(catalog, null, 2)}\n`);
writeFileSync(providersPath, `${JSON.stringify(providers, null, 2)}\n`);
writeFileSync(historyPath, `${JSON.stringify(history, null, 2)}\n`);

console.log(
  `Migrated ${catalog.length} products; ${linked} with supplier → ${providers.length} product-providers, ${history.length} history rows.`,
);
