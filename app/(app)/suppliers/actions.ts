"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import {
  contactToSupplier,
  contactsToSuppliers,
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
import {
  insertSupplier,
  removeSupplierById,
  saveSuppliers,
  supplierById,
} from "@/lib/suppliers-store";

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

export async function dumpSuppliersFromHolded(): Promise<
  { ok: true; synced: number; removed: number } | { ok: false; error: string }
> {
  await requireSession();
  try {
    const contacts = await listContacts();
    const suppliers = contactsToSuppliers(contacts);
    const { removed } = await saveSuppliers(suppliers);
    console.log(
      `[holded] dumped ${suppliers.length} suppliers → neon (removed ${removed})`,
    );
    revalidatePath("/suppliers");
    revalidatePath("/");
    return { ok: true, synced: suppliers.length, removed };
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to sync suppliers from Holded";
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
export async function createSupplier(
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
    type: "supplier" as const,
    isPerson,
    tradeName: formText(formData, "tradeName"),
    taxId: formText(formData, "taxId"),
    vatNumber: formText(formData, "vatNumber"),
    supplierAccount: formText(formData, "supplierAccount"),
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

  let supplier;
  try {
    const contact = await getContactById(holdedId);
    supplier = contactToSupplier(contact);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch Holded contact";
    console.error(`[holded] get after create failed: ${message}`);
    supplier = {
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
      supplierAccount: payload.supplierAccount,
      iban: payload.iban,
      swift: payload.swift,
      language,
      currency,
      paymentMethod,
      dueDays,
    };
  }

  try {
    await insertSupplier(supplier);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save local supplier";
    return {
      ok: false,
      error: `${message} (Holded contact ${holdedId} was created — dump suppliers to sync.)`,
    };
  }

  revalidatePath("/suppliers");
  revalidatePath(`/suppliers/${supplier.id}`);
  revalidatePath("/");
  return { ok: true, id: supplier.id };
}

export async function removeSupplier(id: string): Promise<void> {
  await requireSession();
  const supplier = await supplierById(id);
  if (!supplier) {
    redirect("/suppliers");
  }

  const holdedId = (supplier.holdedId ?? supplier.id).trim();
  if (holdedId && !holdedId.startsWith("supp_")) {
    await deleteContactById(holdedId);
  }

  await removeSupplierById(id);
  revalidatePath("/suppliers");
  revalidatePath(`/suppliers/${id}`);
  revalidatePath("/");
  redirect("/suppliers");
}
