"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth/session";
import { contactsToClients, listContacts } from "@/lib/holded";
import { removeClientById, saveClients } from "@/lib/clients-store";

export async function dumpClientsFromHolded(): Promise<void> {
  await requireSession();
  const contacts = await listContacts();
  const clients = contactsToClients(contacts);
  await saveClients(clients);
  console.log(`[holded] dumped ${clients.length} clients → neon`);
  revalidatePath("/clients");
  revalidatePath("/");
  revalidatePath("/orders");
}

export async function removeClient(id: string): Promise<void> {
  await requireSession();
  await removeClientById(id);
  revalidatePath("/clients");
  revalidatePath("/");
  revalidatePath("/orders");
}
