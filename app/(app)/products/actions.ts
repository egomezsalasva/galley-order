"use server";

import { revalidatePath } from "next/cache";
import {
  contactNamesById,
  holdedProductSupplier,
  holdedProductsToProducts,
  listContacts,
  listProducts,
} from "@/lib/holded";
import { formatStoredAmount, parseAmount } from "@/lib/price-calc";
import { upsertProductProviderPrice } from "@/lib/product-pricing";
import {
  appendProductProviderPriceHistory,
  getPriceHistoryForProduct,
  getProductProviderPriceHistory,
  saveProductProviderPriceHistory,
} from "@/lib/product-providers-price-history-store";
import {
  addProductProviderLink,
  getProductProviders,
  getProductProvidersForProduct,
  saveProductProviders,
} from "@/lib/product-providers-store";
import { mergeDuplicateProducts } from "@/lib/merge-duplicate-products";
import { getOrderById, updateOrder } from "@/lib/orders-store";
import {
  getProductById,
  removeProductById,
  saveProducts,
} from "@/lib/products-store";
import { getProviders } from "@/lib/providers-store";
import { requireSession } from "@/lib/auth/session";
import type { ProductProviderLink } from "@/lib/types";

export async function dumpProductsFromHolded(): Promise<void> {
  await requireSession();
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
  await requireSession();
  // product_providers + price history cascade on product delete
  await removeProductById(id);
  revalidatePath("/products");
  revalidatePath("/");
}

/** Local Neon only — merges extras into keeper; does not write to Holded. */
export async function resolveProductDuplicates(
  keeperId: string,
  extraIds: string[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireSession();
  const keeper = String(keeperId ?? "").trim();
  const extras = [...new Set(extraIds.map((id) => String(id).trim()))].filter(
    (id) => id && id !== keeper,
  );
  if (!keeper) return { ok: false, error: "Keeper product is required" };
  if (extras.length === 0) {
    return { ok: false, error: "Select at least one duplicate to remove" };
  }

  const existing = await getProductById(keeper);
  if (!existing) return { ok: false, error: "Keeper product no longer exists" };

  await mergeDuplicateProducts(keeper, extras);
  revalidatePath("/products");
  revalidatePath("/");
  for (const id of [keeper, ...extras]) {
    revalidatePath(`/products/${id}`);
  }
  return { ok: true };
}

export async function updateProductProviderPrice(
  formData: FormData,
): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireSession();
  const productId = String(formData.get("productId") ?? "").trim();
  const providerId = String(formData.get("providerId") ?? "").trim();
  const purchaseRaw = String(formData.get("purchasePrice") ?? "").trim();
  const sellingRaw = String(formData.get("sellingPrice") ?? "").trim();
  const orderId = String(formData.get("orderId") ?? "").trim();
  const lineIndexRaw = String(formData.get("lineIndex") ?? "").trim();

  if (!productId) return { ok: false, error: "Product is required" };
  if (!providerId) return { ok: false, error: "Provider is required" };

  const purchaseAmount = parseAmount(purchaseRaw);
  const sellingAmount = parseAmount(sellingRaw);
  if (purchaseAmount == null || purchaseAmount < 0) {
    return { ok: false, error: "Enter a valid purchase price" };
  }
  if (sellingAmount == null || sellingAmount < 0) {
    return { ok: false, error: "Enter a valid selling price" };
  }

  const [providers, history, catalogProviders] = await Promise.all([
    getProductProvidersForProduct(productId),
    getPriceHistoryForProduct(productId),
    getProviders(),
  ]);
  let current = providers.find((row) => row.providerId === providerId);
  let providerName = current?.providerName ?? null;

  if (!current) {
    const catalogRow = catalogProviders.find((row) => row.id === providerId);
    if (!catalogRow) {
      return { ok: false, error: "Provider not found" };
    }
    providerName = catalogRow.name;
    await addProductProviderLink({
      productId,
      providerId,
      providerName,
    });
  }

  const purchasePrice = formatStoredAmount(purchaseAmount);
  const sellingPrice = formatStoredAmount(sellingAmount);

  const links: ProductProviderLink[] = providers.map(
    ({ productId: pid, providerId: prid, providerName: pname }) => ({
      productId: pid,
      providerId: prid,
      providerName: pname,
    }),
  );

  const result = upsertProductProviderPrice(links, history, {
    productId,
    providerId,
    providerName,
    purchasePrice,
    sellingPrice,
    orderId: orderId || null,
  });

  if (result.changed) {
    const added = result.history[result.history.length - 1];
    if (added) await appendProductProviderPriceHistory(added);
  }

  if (orderId && lineIndexRaw !== "") {
    const lineIndex = Number(lineIndexRaw);
    if (!Number.isInteger(lineIndex) || lineIndex < 0) {
      return { ok: false, error: "Invalid order line" };
    }
    const order = await getOrderById(orderId);
    if (!order) return { ok: false, error: "Order not found" };
    const line = order.lines[lineIndex];
    if (!line?.matched || line.productId !== productId) {
      return { ok: false, error: "Order line does not match this product" };
    }
    const nextLines = order.lines.map((row, index) =>
      index === lineIndex
        ? {
            ...row,
            providerId,
            providerName,
            purchasePrice,
            sellingPrice,
            purchaseRecordedAt: new Date().toISOString(),
          }
        : row,
    );
    await updateOrder({ ...order, lines: nextLines });
    revalidatePath(`/orders/${orderId}`);
    revalidatePath("/orders");
  }

  revalidatePath(`/products/${productId}`);
  revalidatePath("/products");
  revalidatePath("/");
  return { ok: true };
}
