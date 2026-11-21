import { promises as fs } from "fs";
import path from "path";
import type { Product } from "./types";

const DATA_PATH = path.join(process.cwd(), "data", "products.json");

export async function getProducts(): Promise<Product[]> {
  const raw = await fs.readFile(DATA_PATH, "utf8");
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed as Product[];
}

export async function saveProducts(products: Product[]): Promise<void> {
  await fs.writeFile(
    DATA_PATH,
    `${JSON.stringify(products, null, 2)}\n`,
    "utf8",
  );
}

export async function getProductById(id: string): Promise<Product | undefined> {
  const products = await getProducts();
  return products.find((p) => p.id === id);
}

export async function removeProductById(id: string): Promise<void> {
  const products = await getProducts();
  await saveProducts(products.filter((p) => p.id !== id));
}

export function newLocalProductId(): string {
  return `prod_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function addProduct(product: Product): Promise<Product> {
  const products = await getProducts();
  products.unshift(product);
  await saveProducts(products);
  return product;
}
