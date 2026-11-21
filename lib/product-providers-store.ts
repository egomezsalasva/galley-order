import { promises as fs } from "fs";
import path from "path";
import type { ProductProvider } from "./types";

const DATA_PATH = path.join(process.cwd(), "data", "product-providers.json");

export async function getProductProviders(): Promise<ProductProvider[]> {
  try {
    const raw = await fs.readFile(DATA_PATH, "utf8");
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as ProductProvider[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

export async function saveProductProviders(
  rows: ProductProvider[],
): Promise<void> {
  await fs.writeFile(DATA_PATH, `${JSON.stringify(rows, null, 2)}\n`, "utf8");
}

export async function getProductProvidersForProduct(
  productId: string,
): Promise<ProductProvider[]> {
  const rows = await getProductProviders();
  return rows
    .filter((row) => row.productId === productId)
    .sort((a, b) => a.providerName?.localeCompare(b.providerName ?? "") ?? 0);
}
