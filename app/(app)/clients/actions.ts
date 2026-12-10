"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { clientById, removeClientById, saveClients } from "@/lib/clients-store";
import {
  contactsToClients,
  deleteContactById,
  listContacts,
} from "@/lib/holded";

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
  const client = await clientById(id);
  if (!client) {
    redirect("/clients");
  }

  const holdedId = (client.holdedId ?? client.id).trim();
  if (holdedId) {
    await deleteContactById(holdedId);
  }

  await removeClientById(id);
  revalidatePath("/clients");
  revalidatePath(`/clients/${id}`);
  revalidatePath("/");
  revalidatePath("/orders");
  redirect("/clients");
}
