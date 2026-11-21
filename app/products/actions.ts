"use server";

import { revalidatePath } from "next/cache";
import {
  contactNamesById,
  holdedProductsToProducts,
  listContacts,
  listProducts,
} from "@/lib/holded";
import { removeProductById, saveProducts } from "@/lib/products-store";

export async function dumpProductsFromHolded(): Promise<void> {
  const [holdedProducts, contacts] = await Promise.all([
    listProducts(),
    listContacts(),
  ]);
  const supplierNames = contactNamesById(contacts);
  const products = holdedProductsToProducts(holdedProducts, supplierNames);
  await saveProducts(products);

  const named = products.filter((p) => p.supplierId && p.supplierName).length;
  const withSupplier = products.filter((p) => p.supplierId).length;
  console.log(
    `[holded] dumped ${products.length} products → data/products.json (${named}/${withSupplier} suppliers named)`,
  );
  revalidatePath("/products");
  revalidatePath("/");
}

export async function removeProduct(id: string): Promise<void> {
  await removeProductById(id);
  revalidatePath("/products");
  revalidatePath("/");
}
