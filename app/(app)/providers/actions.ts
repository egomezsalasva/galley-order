"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth/session";
import { contactsToProviders, listContacts } from "@/lib/holded";
import { removeProviderById, saveProviders } from "@/lib/providers-store";

export async function dumpProvidersFromHolded(): Promise<void> {
  await requireSession();
  const contacts = await listContacts();
  const providers = contactsToProviders(contacts);
  await saveProviders(providers);
  console.log(`[holded] dumped ${providers.length} suppliers → neon`);
  revalidatePath("/providers");
  revalidatePath("/");
}

export async function removeProvider(id: string): Promise<void> {
  await requireSession();
  await removeProviderById(id);
  revalidatePath("/providers");
  revalidatePath("/");
}
