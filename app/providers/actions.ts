"use server";

import { revalidatePath } from "next/cache";
import { contactsToProviders, listContacts } from "@/lib/holded";
import { removeProviderById, saveProviders } from "@/lib/providers-store";

export async function dumpProvidersFromHolded(): Promise<void> {
  const contacts = await listContacts();
  const providers = contactsToProviders(contacts);
  await saveProviders(providers);
  console.log(
    `[holded] dumped ${providers.length} suppliers → data/providers.json`,
  );
  revalidatePath("/providers");
  revalidatePath("/");
}

export async function removeProvider(id: string): Promise<void> {
  await removeProviderById(id);
  revalidatePath("/providers");
  revalidatePath("/");
}
