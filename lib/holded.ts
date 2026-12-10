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

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${getApiKey()}`,
      Accept: "application/json",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Holded ${path} failed (${response.status})`);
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

function contactDisplayName(contact: HoldedContact): string {
  return contact.name || contact.trade_name || contact.tradeName || "Untitled";
}

function contactPhone(contact: HoldedContact): string | null {
  return contact.phone || contact.mobile || null;
}

function contactCity(contact: HoldedContact): string | null {
  const bill = contact.bill_address;
  if (bill && typeof bill === "object" && "city" in bill) {
    const city = (bill as { city?: unknown }).city;
    return typeof city === "string" && city.length > 0 ? city : null;
  }
  return null;
}

export function contactToSupplier(contact: HoldedContact): Supplier {
  return {
    id: contact.id,
    name: contactDisplayName(contact),
    email: contact.email ?? null,
    phone: contactPhone(contact),
    holdedId: contact.id,
  };
}

export function contactsToSuppliers(contacts: HoldedContact[]): Supplier[] {
  return contacts
    .filter((c) => contactHasType(c, "supplier"))
    .map(contactToSupplier);
}

export function contactToClient(contact: HoldedContact): Client {
  return {
    id: contact.id,
    // Local name = Holded legal name (not trade_name / nombre comercial).
    name: asNullableString(contact.name) || "Untitled",
    email: contact.email ?? null,
    phone: contactPhone(contact),
    city: contactCity(contact),
    holdedId: contact.id,
  };
}

export function contactsToClients(contacts: HoldedContact[]): Client[] {
  return contacts
    .filter((c) => contactHasType(c, "client"))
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
