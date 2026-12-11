import type { Client, Product, Supplier } from "./types";

const BASE_URL = "https://api.holded.com/api/v2";
const CONTACTS_PAGE_SIZE = 100;
const PRODUCTS_PAGE_SIZE = 200;

export type HoldedContact = {
  id: string;
  name?: string;
  email?: string | null;
  phone?: string | null;
  mobile?: string | null;
  trade_name?: string | null;
  tradeName?: string | null;
  type?: string[] | string | null;
  [key: string]: unknown;
};

export type HoldedProduct = {
  id: string;
  name?: string;
  description?: string | null;
  sku?: string | null;
  stock?: string | number | null;
  has_stock?: boolean;
  kind?: string;
  price?: string | null;
  cost?: string | null;
  purchase_price?: string | null;
  supplier_id?: string | null;
  archived?: boolean;
  [key: string]: unknown;
};

type CursorPage<T> = {
  items: T[];
  cursor: string | null;
  hasMore: boolean;
};

function getApiKey(): string {
  const key = process.env.HOLDED_API_KEY;
  if (!key) {
    throw new Error("HOLDED_API_KEY is not set");
  }
  return key;
}

function parseCursorPage<T>(payload: unknown, label: string): CursorPage<T> {
  if (Array.isArray(payload)) {
    return { items: payload as T[], cursor: null, hasMore: false };
  }

  if (payload && typeof payload === "object") {
    const obj = payload as {
      data?: unknown;
      items?: unknown;
      cursor?: unknown;
      next_cursor?: unknown;
      has_more?: unknown;
    };
    const list = obj.items ?? obj.data;
    const items = Array.isArray(list) ? (list as T[]) : [];
    const cursor =
      typeof obj.cursor === "string"
        ? obj.cursor
        : typeof obj.next_cursor === "string"
          ? obj.next_cursor
          : null;
    const hasMore =
      typeof obj.has_more === "boolean" ? obj.has_more : Boolean(cursor);

    return { items, cursor, hasMore };
  }

  console.log(`[holded] unexpected ${label} shape`, payload);
  return { items: [], cursor: null, hasMore: false };
}

async function holdedFetch(path: string, searchParams?: URLSearchParams) {
  const url = new URL(`${BASE_URL}${path}`);
  if (searchParams) {
    for (const [key, value] of searchParams.entries()) {
      url.searchParams.set(key, value);
    }
  }

  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${getApiKey()}`,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new Error(`Holded ${path} timed out after 30s`);
    }
    throw error instanceof Error ? error : new Error(`Holded ${path} failed`);
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      `Holded ${path} failed (${response.status})${
        detail ? `: ${detail}` : ""
      }`,
    );
  }

  return response.json();
}

async function holdedGet(path: string, limit: number, cursor: string | null) {
  const params = new URLSearchParams();
  params.set("limit", String(limit));
  if (cursor) params.set("cursor", cursor);
  return holdedFetch(path, params);
}

async function listAllPages<T>(
  path: string,
  label: string,
  limit: number,
): Promise<T[]> {
  const all: T[] = [];
  let cursor: string | null = null;
  let page = 0;

  do {
    const payload = await holdedGet(path, limit, cursor);
    const result = parseCursorPage<T>(payload, label);
    all.push(...result.items);
    page += 1;
    console.log(
      `[holded] ${label} page ${page}: ${result.items.length} (total ${all.length})`,
    );

    if (!result.hasMore || !result.cursor || result.items.length === 0) {
      break;
    }
    cursor = result.cursor;
  } while (true);

  return all;
}

/** Fetches every contact page until Holded reports no more. */
export async function listContacts(
  limit = CONTACTS_PAGE_SIZE,
): Promise<HoldedContact[]> {
  return listAllPages<HoldedContact>("/contacts", "contacts", limit);
}

/** Full contact profile (includes trade_name, addresses, persons, etc.). */
export async function getContactById(
  contactId: string,
): Promise<HoldedContact> {
  const id = contactId.trim();
  if (!id) throw new Error("Contact id is required");
  const payload = await holdedFetch(`/contacts/${encodeURIComponent(id)}`);
  if (!payload || typeof payload !== "object") {
    throw new Error(`Holded contact ${id} returned unexpected shape`);
  }
  return payload as HoldedContact;
}

export type CreateHoldedBillAddress = {
  address?: string | null;
  city?: string | null;
  postalCode?: string | null;
  province?: string | null;
  country?: string | null;
  countryCode?: string | null;
};

export type CreateHoldedDefaults = {
  language?: string | null;
  currency?: string | null;
  paymentMethod?: string | null;
  dueDays?: number | null;
};

export type CreateHoldedContactInput = {
  name: string;
  /** Holded contact `type` — defaults to `client`. */
  type?: "client" | "supplier";
  /** true = person, false = company (Holded `is_person`). */
  isPerson?: boolean;
  tradeName?: string | null;
  taxId?: string | null;
  vatNumber?: string | null;
  clientAccount?: string | null;
  /** Holded `supplier_record` (chart of accounts number). */
  supplierAccount?: string | null;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
  iban?: string | null;
  swift?: string | null;
  billAddress?: CreateHoldedBillAddress | null;
  defaults?: CreateHoldedDefaults | null;
};

export type HoldedPaymentMethod = {
  id: string;
  name: string;
  type?: string;
  status?: string;
  isDefault?: boolean;
  dueDays?: number | null;
};

const PAYMENT_METHODS_PAGE_SIZE = 100;

/** Lists payment methods configured in Holded (for contact defaults). */
export async function listPaymentMethods(
  limit = PAYMENT_METHODS_PAGE_SIZE,
): Promise<HoldedPaymentMethod[]> {
  const rows = await listAllPages<HoldedPaymentMethod>(
    "/payment-methods",
    "payment-methods",
    limit,
  );
  return rows
    .filter((row) => Boolean(asNullableString(row.id)))
    .map((row) => ({
      id: String(row.id).trim(),
      name: asNullableString(row.name) || "Untitled",
      type: asNullableString(row.type) ?? undefined,
      status: asNullableString(row.status) ?? undefined,
      isDefault: Boolean(row.isDefault),
      dueDays:
        typeof row.dueDays === "number" && Number.isFinite(row.dueDays)
          ? row.dueDays
          : null,
    }));
}

/**
 * Creates a contact in Holded (client or supplier).
 * Local↔Holded field map (only place that renames):
 * isPerson→is_person, tradeName→trade_name, taxId→code, vatNumber→vat_number,
 * clientAccount→client_record, supplierAccount→supplier_record,
 * iban→iban, swift→swift,
 * billAddress→bill_address (address, city, postal_code, province, country, country_code),
 * defaults→defaults (language, currency, payment_method, due_days).
 */
export async function createContact(
  input: CreateHoldedContactInput,
): Promise<{ id: string }> {
  const name = input.name.trim();
  if (!name) throw new Error("Contact name is required");

  const isPerson = Boolean(input.isPerson);
  const contactType = input.type === "supplier" ? "supplier" : "client";
  const body: Record<string, unknown> = {
    name,
    type: contactType,
    is_person: isPerson,
  };

  const tradeName = asNullableString(input.tradeName);
  if (tradeName) body.trade_name = tradeName;

  const taxId = asNullableString(input.taxId);
  if (taxId) body.code = taxId;

  const vatNumber = asNullableString(input.vatNumber);
  if (vatNumber) body.vat_number = vatNumber;

  const email = asNullableString(input.email);
  if (email) body.email = email;

  const phone = asNullableString(input.phone);
  if (phone) body.phone = phone;

  const website = asNullableString(input.website);
  if (website && website !== "https://" && website !== "http://") {
    body.website = website;
  }

  const iban = asNullableString(input.iban);
  if (iban) body.iban = iban;

  const swift = asNullableString(input.swift);
  if (swift) body.swift = swift;

  const clientAccount = asNullableString(input.clientAccount);
  if (clientAccount) {
    const asNumber = Number(clientAccount);
    body.client_record = Number.isFinite(asNumber) ? asNumber : clientAccount;
  }

  const supplierAccount = asNullableString(input.supplierAccount);
  if (supplierAccount) {
    const asNumber = Number(supplierAccount);
    body.supplier_record = Number.isFinite(asNumber)
      ? asNumber
      : supplierAccount;
  }

  const bill = input.billAddress;
  if (bill) {
    const billAddress: Record<string, string> = {};
    const address = asNullableString(bill.address);
    if (address) billAddress.address = address;
    const city = asNullableString(bill.city);
    if (city) billAddress.city = city;
    const postalCode = asNullableString(bill.postalCode);
    if (postalCode) billAddress.postal_code = postalCode;
    const province = asNullableString(bill.province);
    if (province) billAddress.province = province;
    const country = asNullableString(bill.country);
    if (country) billAddress.country = country;
    const countryCode = asNullableString(bill.countryCode);
    if (countryCode) billAddress.country_code = countryCode;
    if (Object.keys(billAddress).length > 0) {
      body.bill_address = billAddress;
    }
  }

  const defaultsInput = input.defaults;
  if (defaultsInput) {
    const defaults: Record<string, unknown> = {};
    const language = asNullableString(defaultsInput.language);
    if (language) defaults.language = language;
    const currency = asNullableString(defaultsInput.currency);
    if (currency) defaults.currency = currency;
    const paymentMethod = asNullableString(defaultsInput.paymentMethod);
    if (paymentMethod) defaults.payment_method = paymentMethod;
    if (
      typeof defaultsInput.dueDays === "number" &&
      Number.isFinite(defaultsInput.dueDays)
    ) {
      defaults.due_days = Math.trunc(defaultsInput.dueDays);
    }
    if (Object.keys(defaults).length > 0) {
      body.defaults = defaults;
    }
  }

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}/contacts`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${getApiKey()}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new Error("Holded create contact timed out after 30s");
    }
    throw error instanceof Error
      ? error
      : new Error("Holded create contact failed");
  }

  const detail = await response.text().catch(() => "");
  if (!response.ok) {
    throw new Error(
      `Holded create contact failed (${response.status})${
        detail ? `: ${detail}` : ""
      }`,
    );
  }

  let payload: unknown = null;
  if (detail.trim()) {
    try {
      payload = JSON.parse(detail) as unknown;
    } catch {
      payload = null;
    }
  }

  const id =
    payload && typeof payload === "object" && "id" in payload
      ? asNullableString((payload as { id?: unknown }).id)
      : null;
  if (!id) {
    throw new Error("Holded create contact returned no id");
  }
  return { id };
}

/** Permanently deletes a contact in Holded. 404 is treated as already gone. */
export async function deleteContactById(contactId: string): Promise<void> {
  const id = contactId.trim();
  if (!id) throw new Error("Contact id is required");

  const response = await fetch(
    `${BASE_URL}/contacts/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${getApiKey()}`,
        Accept: "application/json",
      },
      cache: "no-store",
    },
  );

  if (response.ok || response.status === 204 || response.status === 404) {
    return;
  }

  const detail = await response.text().catch(() => "");
  throw new Error(
    `Holded delete contact failed (${response.status})${
      detail ? `: ${detail}` : ""
    }`,
  );
}

/** Fetches every product page (includes stock fields when inventory is enabled). */
export async function listProducts(
  limit = PRODUCTS_PAGE_SIZE,
): Promise<HoldedProduct[]> {
  return listAllPages<HoldedProduct>("/products", "products", limit);
}

function contactHasType(contact: HoldedContact, wanted: string): boolean {
  const type = contact.type;
  if (!type) return false;
  const types = (Array.isArray(type) ? type : [type]).map((t) =>
    String(t).toLowerCase(),
  );
  return types.includes(wanted.toLowerCase());
}

/** Holded list includes archived contacts; treat them as gone for local sync. */
function contactIsArchived(contact: HoldedContact): boolean {
  if (contact.archived === true) return true;
  if (contact.is_archived === true) return true;
  if (typeof contact.status === "string") {
    return contact.status.toLowerCase() === "archived";
  }
  return false;
}

function contactDisplayName(contact: HoldedContact): string {
  return contact.name || contact.trade_name || contact.tradeName || "Untitled";
}

function contactPhone(contact: HoldedContact): string | null {
  return contact.phone || contact.mobile || null;
}

type HoldedBillAddress = {
  address?: unknown;
  city?: unknown;
  postalCode?: unknown;
  postal_code?: unknown;
  province?: unknown;
  country?: unknown;
  countryCode?: unknown;
  country_code?: unknown;
};

function contactBillAddress(contact: HoldedContact): HoldedBillAddress | null {
  const bill = contact.bill_address;
  if (!bill || typeof bill !== "object") return null;
  return bill as HoldedBillAddress;
}

function contactCity(contact: HoldedContact): string | null {
  return asNullableString(contactBillAddress(contact)?.city);
}

function contactAddressField(contact: HoldedContact): string | null {
  return asNullableString(contactBillAddress(contact)?.address);
}

function contactPostalCode(contact: HoldedContact): string | null {
  const bill = contactBillAddress(contact);
  return (
    asNullableString(bill?.postalCode) ?? asNullableString(bill?.postal_code)
  );
}

function contactProvince(contact: HoldedContact): string | null {
  return asNullableString(contactBillAddress(contact)?.province);
}

function contactCountry(contact: HoldedContact): string | null {
  return asNullableString(contactBillAddress(contact)?.country);
}

function contactCountryCode(contact: HoldedContact): string | null {
  const bill = contactBillAddress(contact);
  return (
    asNullableString(bill?.countryCode) ?? asNullableString(bill?.country_code)
  );
}

/** Holded client_record / supplier_record may be a number or `{ num }`. */
function contactAccountRecord(record: unknown): string | null {
  if (record == null) return null;
  if (typeof record === "number" || typeof record === "string") {
    return asNullableString(record);
  }
  if (typeof record === "object" && "num" in record) {
    return asNullableString((record as { num?: unknown }).num);
  }
  return null;
}

/** Holded client_record may be a number or `{ num }`. */
function contactClientAccount(contact: HoldedContact): string | null {
  return contactAccountRecord(contact.client_record);
}

function contactSupplierAccount(contact: HoldedContact): string | null {
  return contactAccountRecord(contact.supplier_record);
}

/**
 * Map Holded supplier contact → local Supplier.
 * Same field rename table as contactToClient, plus supplier_record→supplierAccount.
 */
export function contactToSupplier(contact: HoldedContact): Supplier {
  return {
    id: contact.id,
    // Local name = Holded legal name (not trade_name / nombre comercial).
    name: asNullableString(contact.name) || "Untitled",
    email: asNullableString(contact.email),
    phone: contactPhone(contact),
    city: contactCity(contact),
    website: asNullableString(contact.website),
    address: contactAddressField(contact),
    postalCode: contactPostalCode(contact),
    province: contactProvince(contact),
    country: contactCountry(contact),
    countryCode: contactCountryCode(contact),
    holdedId: contact.id,
    isPerson: contactIsPerson(contact),
    tradeName:
      asNullableString(contact.trade_name) ??
      asNullableString(contact.tradeName),
    taxId: asNullableString(contact.code),
    vatNumber: asNullableString(contact.vat_number),
    supplierAccount: contactSupplierAccount(contact),
    iban: asNullableString(contact.iban),
    swift: asNullableString(contact.swift),
    language: contactLanguage(contact),
    currency: contactCurrency(contact),
    paymentMethod: contactPaymentMethod(contact),
    dueDays: contactDueDays(contact),
  };
}

export function contactsToSuppliers(contacts: HoldedContact[]): Supplier[] {
  return contacts
    .filter(
      (c) =>
        contactHasType(c, "supplier") && !contactIsArchived(c) && Boolean(c.id),
    )
    .map(contactToSupplier);
}

function contactIsPerson(contact: HoldedContact): boolean | null {
  if (typeof contact.is_person === "boolean") return contact.is_person;
  if (typeof contact.isperson === "boolean") return contact.isperson;
  return null;
}

type HoldedDefaults = {
  language?: unknown;
  currency?: unknown;
  payment_method?: unknown;
  paymentMethod?: unknown;
  due_days?: unknown;
  dueDays?: unknown;
};

function contactDefaults(contact: HoldedContact): HoldedDefaults | null {
  const defaults = contact.defaults;
  if (!defaults || typeof defaults !== "object") return null;
  return defaults as HoldedDefaults;
}

function contactLanguage(contact: HoldedContact): string | null {
  return asNullableString(contactDefaults(contact)?.language);
}

function contactCurrency(contact: HoldedContact): string | null {
  return asNullableString(contactDefaults(contact)?.currency);
}

function contactPaymentMethod(contact: HoldedContact): string | null {
  const defaults = contactDefaults(contact);
  return (
    asNullableString(defaults?.payment_method) ??
    asNullableString(defaults?.paymentMethod)
  );
}

function contactDueDays(contact: HoldedContact): number | null {
  const defaults = contactDefaults(contact);
  const raw = defaults?.due_days ?? defaults?.dueDays;
  if (typeof raw === "number" && Number.isFinite(raw)) return Math.trunc(raw);
  if (typeof raw === "string" && raw.trim()) {
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
  }
  return null;
}

/**
 * Map Holded contact → local Client.
 * Field rename table (only here + createContact):
 * is_person→isPerson, trade_name→tradeName, code→taxId, vat_number→vatNumber,
 * client_record→clientAccount, iban→iban, swift→swift,
 * bill_address.{address,city,postalCode,province,country,countryCode}
 * → address, city, postalCode, province, country, countryCode,
 * defaults.{language,currency,payment_method,due_days}
 * → language, currency, paymentMethod, dueDays.
 */
export function contactToClient(contact: HoldedContact): Client {
  return {
    id: contact.id,
    // Local name = Holded legal name (not trade_name / nombre comercial).
    name: asNullableString(contact.name) || "Untitled",
    email: asNullableString(contact.email),
    phone: contactPhone(contact),
    city: contactCity(contact),
    website: asNullableString(contact.website),
    address: contactAddressField(contact),
    postalCode: contactPostalCode(contact),
    province: contactProvince(contact),
    country: contactCountry(contact),
    countryCode: contactCountryCode(contact),
    holdedId: contact.id,
    isPerson: contactIsPerson(contact),
    tradeName:
      asNullableString(contact.trade_name) ??
      asNullableString(contact.tradeName),
    taxId: asNullableString(contact.code),
    vatNumber: asNullableString(contact.vat_number),
    clientAccount: contactClientAccount(contact),
    iban: asNullableString(contact.iban),
    swift: asNullableString(contact.swift),
    language: contactLanguage(contact),
    currency: contactCurrency(contact),
    paymentMethod: contactPaymentMethod(contact),
    dueDays: contactDueDays(contact),
  };
}

export function contactsToClients(contacts: HoldedContact[]): Client[] {
  return contacts
    .filter(
      (c) =>
        contactHasType(c, "client") && !contactIsArchived(c) && Boolean(c.id),
    )
    .map(contactToClient);
}

function asNullableString(value: unknown): string | null {
  if (value == null) return null;
  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

export function holdedProductToProduct(product: HoldedProduct): Product {
  return {
    id: product.id,
    name: product.name?.trim() || "Untitled",
    description: asNullableString(product.description),
    holdedId: product.id,
  };
}

export function holdedProductsToProducts(products: HoldedProduct[]): Product[] {
  return products.map(holdedProductToProduct);
}

export function holdedProductSupplier(
  product: HoldedProduct,
  supplierNamesById?: Map<string, string>,
): {
  supplierId: string;
  supplierName: string | null;
  purchasePrice: string;
  sellingPrice: string | null;
} | null {
  const supplierId = asNullableString(product.supplier_id);
  const purchasePrice = asNullableString(product.purchase_price);
  if (!supplierId || !purchasePrice) return null;
  return {
    supplierId,
    supplierName: supplierNamesById?.get(supplierId) ?? null,
    purchasePrice,
    sellingPrice: asNullableString(product.price),
  };
}

export function contactNamesById(
  contacts: HoldedContact[],
): Map<string, string> {
  const map = new Map<string, string>();
  for (const contact of contacts) {
    if (!contact.id) continue;
    map.set(contact.id, contactDisplayName(contact));
  }
  return map;
}
