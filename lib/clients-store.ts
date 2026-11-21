import { promises as fs } from "fs";
import path from "path";
import type { Client } from "./types";

const DATA_PATH = path.join(process.cwd(), "data", "clients.json");

export async function getClients(): Promise<Client[]> {
  const raw = await fs.readFile(DATA_PATH, "utf8");
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed as Client[];
}

export async function saveClients(clients: Client[]): Promise<void> {
  await fs.writeFile(
    DATA_PATH,
    `${JSON.stringify(clients, null, 2)}\n`,
    "utf8",
  );
}

export async function removeClientById(id: string): Promise<void> {
  const clients = await getClients();
  await saveClients(clients.filter((c) => c.id !== id));
}

export async function clientById(id: string): Promise<Client | undefined> {
  const clients = await getClients();
  return clients.find((c) => c.id === id);
}
