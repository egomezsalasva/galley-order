import { promises as fs } from "fs";
import path from "path";
import type { Provider } from "./types";

const DATA_PATH = path.join(process.cwd(), "data", "providers.json");

export async function getProviders(): Promise<Provider[]> {
  const raw = await fs.readFile(DATA_PATH, "utf8");
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed as Provider[];
}

export async function saveProviders(providers: Provider[]): Promise<void> {
  await fs.writeFile(
    DATA_PATH,
    `${JSON.stringify(providers, null, 2)}\n`,
    "utf8",
  );
}

export async function removeProviderById(id: string): Promise<void> {
  const providers = await getProviders();
  await saveProviders(providers.filter((p) => p.id !== id));
}
