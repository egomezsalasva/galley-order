import {
  type AnyPgColumn,
  boolean,
  date,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import type {
  IncomingOrderLine,
  OrderInvoiceKind,
  ProviderSendRecord,
} from "@/lib/types";

export const clients = pgTable("clients", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email"),
  phone: text("phone"),
  city: text("city"),
  website: text("website"),
  /** Billing street — Holded `bill_address.address`. */
  address: text("address"),
  /** Holded `bill_address.postalCode`. */
  postalCode: text("postal_code"),
  /** Holded `bill_address.province`. */
  province: text("province"),
  /** Holded `bill_address.country` (English name). */
  country: text("country"),
  /** Holded `bill_address.countryCode` (ISO alpha-2). */
  countryCode: text("country_code"),
  holdedId: text("holded_id"),
  /** Holded `is_person` — true = person, false = company. */
  isPerson: boolean("is_person"),
  /** Trade name — Holded `trade_name` (companies). */
  tradeName: text("trade_name"),
  /** NIF/CIF — Holded `code`. */
  taxId: text("tax_id"),
  /** Holded `vat_number`. */
  vatNumber: text("vat_number"),
  /** Cuenta cliente — Holded `client_record`. */
  clientAccount: text("client_account"),
  iban: text("iban"),
  swift: text("swift"),
  /** Holded `defaults.language`. */
  language: text("language"),
  /** Holded `defaults.currency`. */
  currency: text("currency"),
  /** Holded `defaults.payment_method` (payment method id). */
  paymentMethod: text("payment_method"),
  /** Holded `defaults.due_days`. */
  dueDays: integer("due_days"),
});

export const suppliers = pgTable("suppliers", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email"),
  phone: text("phone"),
  city: text("city"),
  website: text("website"),
  /** Billing street — Holded `bill_address.address`. */
  address: text("address"),
  /** Holded `bill_address.postalCode`. */
  postalCode: text("postal_code"),
  /** Holded `bill_address.province`. */
  province: text("province"),
  /** Holded `bill_address.country` (English name). */
  country: text("country"),
  /** Holded `bill_address.countryCode` (ISO alpha-2). */
  countryCode: text("country_code"),
  holdedId: text("holded_id"),
  /** Holded `is_person` — true = person, false = company. */
  isPerson: boolean("is_person"),
  /** Trade name — Holded `trade_name` (companies). */
  tradeName: text("trade_name"),
  /** NIF/CIF — Holded `code`. */
  taxId: text("tax_id"),
  /** Holded `vat_number`. */
  vatNumber: text("vat_number"),
  /** Cuenta proveedor — Holded `supplier_record`. */
  supplierAccount: text("supplier_account"),
  iban: text("iban"),
  swift: text("swift"),
  /** Holded `defaults.language`. */
  language: text("language"),
  /** Holded `defaults.currency`. */
  currency: text("currency"),
  /** Holded `defaults.payment_method` (payment method id). */
  paymentMethod: text("payment_method"),
  /** Holded `defaults.due_days`. */
  dueDays: integer("due_days"),
});

export const products = pgTable("products", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  holdedId: text("holded_id"),
});

/** Nested product taxonomy (Fruit → Tropical → Mangos). */
export const productCategories = pgTable("product_categories", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  parentId: text("parent_id").references(
    (): AnyPgColumn => productCategories.id,
    {
      onDelete: "restrict",
    },
  ),
  /** Default provider for products in this category (optional). */
  defaultSupplierId: text("default_supplier_id").references(
    () => suppliers.id,
    {
      onDelete: "set null",
    },
  ),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const productSuppliers = pgTable(
  "product_suppliers",
  {
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    supplierId: text("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "cascade" }),
    supplierName: text("supplier_name"),
  },
  (table) => [primaryKey({ columns: [table.productId, table.supplierId] })],
);

export const productSupplierPriceHistory = pgTable(
  "product_supplier_price_history",
  {
    id: text("id").primaryKey(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    supplierId: text("supplier_id")
      .notNull()
      .references(() => suppliers.id, { onDelete: "cascade" }),
    purchasePrice: text("purchase_price").notNull(),
    sellingPrice: text("selling_price"),
    changedAt: timestamp("changed_at", {
      withTimezone: true,
      mode: "string",
    }).notNull(),
    /** Set when recorded from an order; null = manual. */
    orderId: text("order_id"),
  },
);

/** Order lines stay as jsonb for the first Neon cutover. */
export const orders = pgTable("orders", {
  id: text("id").primaryKey(),
  clientId: text("client_id")
    .notNull()
    .references(() => clients.id),
  createdAt: timestamp("created_at", {
    withTimezone: true,
    mode: "string",
  }).notNull(),
  rawMessage: text("raw_message").notNull(),
  status: text("status").notNull().$type<"pending" | "review">(),
  lines: jsonb("lines").$type<IncomingOrderLine[]>().notNull(),
  att: text("att"),
  deliveryLocation: text("delivery_location"),
  deliveryDueDate: date("delivery_due_date", { mode: "string" }),
  deliveryDueTime: text("delivery_due_time"),
  department: text("department"),
  /** Who the order is for: crew or guests. */
  crewOrGuests: text("crew_or_guests").$type<"crew" | "guests">(),
  /** Client / internal reference. */
  reference: text("reference"),
  /** supplierId → last provider-send wizard outcome. */
  providerSends: jsonb("provider_sends")
    .$type<Record<string, ProviderSendRecord>>()
    .notNull()
    .default({}),
});

export const orderInvoices = pgTable("order_invoices", {
  id: text("id").primaryKey(),
  orderId: text("order_id")
    .notNull()
    .references(() => orders.id, { onDelete: "cascade" }),
  kind: text("kind").notNull().$type<OrderInvoiceKind>(),
  originalName: text("original_name").notNull(),
  storedPath: text("stored_path").notNull(),
  /** Google Drive file id when stored in Drive; null = legacy local file. */
  driveFileId: text("drive_file_id"),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  uploadedAt: timestamp("uploaded_at", {
    withTimezone: true,
    mode: "string",
  }).notNull(),
  paidAt: timestamp("paid_at", {
    withTimezone: true,
    mode: "string",
  }),
});
