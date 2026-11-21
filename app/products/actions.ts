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

export async function dumpProductsFromHolded(): Promise<void> {
  const [holdedProducts, contacts] = await Promise.all([
    listProducts(),
    listContacts(),
  ]);
  const supplierNames = contactNamesById(contacts);
  const catalog = holdedProductsToProducts(holdedProducts);

  let providers = await getProductProviders();
  let history = await getProductProviderPriceHistory();
  let priceChanges = 0;

  for (const holded of holdedProducts) {
    const supplier = holdedProductSupplier(holded, supplierNames);
    if (!supplier) continue;
    const result = upsertProductProviderPrice(providers, history, {
      productId: holded.id,
      providerId: supplier.providerId,
      providerName: supplier.providerName,
      purchasePrice: supplier.purchasePrice,
    });
    providers = result.providers;
    history = result.history;
    if (result.changed) priceChanges += 1;
  }

  await saveProducts(catalog);
  await saveProductProviders(providers);
  await saveProductProviderPriceHistory(history);

  console.log(
    `[holded] dumped ${catalog.length} products; ${providers.length} product-providers; ${priceChanges} price upserts/changes`,
  );
  revalidatePath("/products");
  revalidatePath("/");
}

export async function removeProduct(id: string): Promise<void> {
  await removeProductById(id);

  const providers = await getProductProviders();
  await saveProductProviders(providers.filter((row) => row.productId !== id));

  const history = await getProductProviderPriceHistory();
  await saveProductProviderPriceHistory(
    history.filter((row) => row.productId !== id),
  );

  revalidatePath("/products");
  revalidatePath("/");
}
