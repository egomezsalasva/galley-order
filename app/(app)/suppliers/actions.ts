"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth/session";
import { contactsToSuppliers, listContacts } from "@/lib/holded";
import { removeSupplierById, saveSuppliers } from "@/lib/suppliers-store";

export async function dumpSuppliersFromHolded(): Promise<void> {
  await requireSession();
  const contacts = await listContacts();
  const suppliers = contactsToSuppliers(contacts);
  await saveSuppliers(suppliers);
  console.log(`[holded] dumped ${suppliers.length} suppliers → neon`);
  revalidatePath("/suppliers");
  revalidatePath("/");
}

export async function removeSupplier(id: string): Promise<void> {
  await requireSession();
  await removeSupplierById(id);
  revalidatePath("/suppliers");
  revalidatePath("/");
}
