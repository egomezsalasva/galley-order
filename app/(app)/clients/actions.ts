"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import {
  clientById,
  insertClient,
  removeClientById,
  saveClients,
} from "@/lib/clients-store";
import {
  contactToClient,
  contactsToClients,
  createContact,
  deleteContactById,
  getContactById,
  listContacts,
  listPaymentMethods,
  type HoldedPaymentMethod,
} from "@/lib/holded";
import {
  DEFAULT_HOLDED_COUNTRY,
  findHoldedCountry,
} from "@/lib/holded-countries";

function formText(formData: FormData, key: string): string | null {
  const raw = formData.get(key);
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function formInt(formData: FormData, key: string): number | null {
  const raw = formText(formData, key);
  if (!raw) return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return null;
  return Math.trunc(parsed);
}

export async function getPaymentMethods(): Promise<
  { ok: true; methods: HoldedPaymentMethod[] } | { ok: false; error: string }
> {
  await requireSession();
  try {
    const methods = await listPaymentMethods();
    return { ok: true, methods };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load payment methods";
    return {
      ok: false,
      error: /403|Forbidden|payment/i.test(message)
        ? "Holded API key needs payment-methods read to load payment methods."
        : message,
    };
  }
}

export async function dumpClientsFromHolded(): Promise<
  { ok: true; synced: number; removed: number } | { ok: false; error: string }
> {
  await requireSession();
  try {
    const contacts = await listContacts();
    const clients = contactsToClients(contacts);
    const { removed } = await saveClients(clients);
    console.log(
      `[holded] dumped ${clients.length} clients → neon (removed ${removed})`,
    );
    revalidatePath("/clients");
    revalidatePath("/");
    revalidatePath("/orders");
    return { ok: true, synced: clients.length, removed };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to sync clients from Holded";
    return {
      ok: false,
      error: /contacts:contacts\.read|403|Forbidden/i.test(message)
        ? "Holded API key needs contacts:contacts.read (and write) to sync."
        : message,
    };
  }
}

/**
 * Create in Holded first; only insert locally after success.
 * On Holded failure, nothing is written to Neon.
 */
export async function createClient(
  formData: FormData,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  await requireSession();

  const name = formText(formData, "name");
  if (!name) {
    return { ok: false, error: "Name is required." };
  }

  const isPerson = formText(formData, "isPerson") === "true";

  const address = formText(formData, "address");
  const city = formText(formData, "city");
  const postalCode = formText(formData, "postalCode");
  const province = formText(formData, "province");
  const countryValue = formText(formData, "country") ?? DEFAULT_HOLDED_COUNTRY;
  const countryOption = findHoldedCountry(countryValue);
  const country = countryOption?.name ?? null;
  const countryCode = countryOption?.code ?? null;

  const language = formText(formData, "language");
  const currency = formText(formData, "currency");
  const paymentMethod = formText(formData, "paymentMethod");
  const dueDays = formInt(formData, "dueDays");

  const payload = {
    name,
    isPerson,
    tradeName: formText(formData, "tradeName"),
    taxId: formText(formData, "taxId"),
    vatNumber: formText(formData, "vatNumber"),
    clientAccount: formText(formData, "clientAccount"),
    email: formText(formData, "email"),
    phone: formText(formData, "phone"),
    website: formText(formData, "website"),
    iban: formText(formData, "iban"),
    swift: formText(formData, "swift"),
    billAddress: {
      address,
      city,
      postalCode,
      province,
      country,
      countryCode,
    },
    defaults: {
      language,
      currency,
      paymentMethod,
      dueDays,
    },
  };

  let holdedId: string;
  try {
    const created = await createContact(payload);
    holdedId = created.id;
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to create Holded contact";
    return { ok: false, error: message };
  }

  let client;
  try {
    const contact = await getContactById(holdedId);
    client = contactToClient(contact);
  } catch (error) {
    // Holded created the contact; hydrate from the form so we still persist.
    const message =
      error instanceof Error ? error.message : "Failed to fetch Holded contact";
    console.error(`[holded] get after create failed: ${message}`);
    client = {
      id: holdedId,
      name,
      email: payload.email,
      phone: payload.phone,
      city,
      website: payload.website,
      address,
      postalCode,
      province,
      country,
      countryCode,
      holdedId,
      isPerson: payload.isPerson,
      tradeName: payload.tradeName,
      taxId: payload.taxId,
      vatNumber: payload.vatNumber,
      clientAccount: payload.clientAccount,
      iban: payload.iban,
      swift: payload.swift,
      language,
      currency,
      paymentMethod,
      dueDays,
    };
  }

  try {
    await insertClient(client);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save local client";
    return {
      ok: false,
      error: `${message} (Holded contact ${holdedId} was created — dump clients to sync.)`,
    };
  }

  revalidatePath("/clients");
  revalidatePath(`/clients/${client.id}`);
  revalidatePath("/");
  revalidatePath("/orders");
  return { ok: true, id: client.id };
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
