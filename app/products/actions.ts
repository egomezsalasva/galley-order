"use server";

import { revalidatePath } from "next/cache";
import {
  contactNamesById,
  holdedProductSupplier,
  holdedProductsToProducts,
  listContacts,
  listProducts,
} from "@/lib/holded";
import { upsertProductProviderPrice } from "@/lib/product-pricing";
import {
  getProductProviderPriceHistory,
  saveProductProviderPriceHistory,
} from "@/lib/product-providers-price-history-store";
import {
  getProductProviders,
  saveProductProviders,
} from "@/lib/product-providers-store";
import { removeProductById, saveProducts } from "@/lib/products-store";
import type { ProductProviderLink } from "@/lib/types";

export async function dumpProductsFromHolded(): Promise<void> {
  const [holdedProducts, contacts] = await Promise.all([
    listProducts(),
    listContacts(),
  ]);
  const supplierNames = contactNamesById(contacts);
  const catalog = holdedProductsToProducts(holdedProducts);

  const existing = await getProductProviders();
  let links: ProductProviderLink[] = existing.map(
    ({ productId, providerId, providerName }) => ({
      productId,
      providerId,
      providerName,
    }),
  );
  let history = await getProductProviderPriceHistory();
  let priceChanges = 0;

  for (const holded of holdedProducts) {
    const supplier = holdedProductSupplier(holded, supplierNames);
    if (!supplier) continue;
    const result = upsertProductProviderPrice(links, history, {
      productId: holded.id,
      providerId: supplier.providerId,
      providerName: supplier.providerName,
      purchasePrice: supplier.purchasePrice,
      sellingPrice: supplier.sellingPrice,
    });
    links = result.links;
    history = result.history;
    if (result.changed) priceChanges += 1;
  }

  await saveProducts(catalog);
  await saveProductProviders(links);
  await saveProductProviderPriceHistory(history);

  console.log(
    `[holded] dumped ${catalog.length} products; ${links.length} product-providers; ${priceChanges} price upserts/changes`,
  );
  revalidatePath("/products");
  revalidatePath("/");
}

export async function removeProduct(id: string): Promise<void> {
  // product_providers + price history cascade on product delete
  await removeProductById(id);
  revalidatePath("/products");
  revalidatePath("/");
}
