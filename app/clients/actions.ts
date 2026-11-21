"use server";

import { revalidatePath } from "next/cache";
import { contactsToClients, listContacts } from "@/lib/holded";
import { removeClientById, saveClients } from "@/lib/clients-store";

export async function dumpClientsFromHolded(): Promise<void> {
  const contacts = await listContacts();
  const clients = contactsToClients(contacts);
  await saveClients(clients);
  console.log(`[holded] dumped ${clients.length} clients → data/clients.json`);
  revalidatePath("/clients");
  revalidatePath("/");
  revalidatePath("/orders");
}

export async function removeClient(id: string): Promise<void> {
  await removeClientById(id);
  revalidatePath("/clients");
  revalidatePath("/");
  revalidatePath("/orders");
}
