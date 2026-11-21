import { promises as fs } from "fs";
import path from "path";
import type { ProductProviderPriceHistory } from "./types";

const DATA_PATH = path.join(
  process.cwd(),
  "data",
  "product-providers-price-history.json",
);

export async function getProductProviderPriceHistory(): Promise<
  ProductProviderPriceHistory[]
> {
  try {
    const raw = await fs.readFile(DATA_PATH, "utf8");
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as ProductProviderPriceHistory[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

export async function saveProductProviderPriceHistory(
  rows: ProductProviderPriceHistory[],
): Promise<void> {
  await fs.writeFile(DATA_PATH, `${JSON.stringify(rows, null, 2)}\n`, "utf8");
}

export async function getPriceHistoryForProduct(
  productId: string,
): Promise<ProductProviderPriceHistory[]> {
  const rows = await getProductProviderPriceHistory();
  return rows
    .filter((row) => row.productId === productId)
    .sort((a, b) => b.changedAt.localeCompare(a.changedAt));
}
