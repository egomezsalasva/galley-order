import {
  date,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import type { IncomingOrderLine } from "@/lib/types";

export const clients = pgTable("clients", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email"),
  phone: text("phone"),
  city: text("city"),
  holdedId: text("holded_id"),
});

export const providers = pgTable("providers", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email"),
  phone: text("phone"),
  holdedId: text("holded_id"),
});

export const products = pgTable("products", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  holdedId: text("holded_id"),
});

export const productProviders = pgTable(
  "product_providers",
  {
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    providerId: text("provider_id")
      .notNull()
      .references(() => providers.id, { onDelete: "cascade" }),
    providerName: text("provider_name"),
    purchasePrice: text("purchase_price").notNull(),
    lastUpdatedAt: timestamp("last_updated_at", {
      withTimezone: true,
      mode: "string",
    }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.productId, table.providerId] })],
);

export const productProviderPriceHistory = pgTable(
  "product_provider_price_history",
  {
    id: text("id").primaryKey(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    providerId: text("provider_id")
      .notNull()
      .references(() => providers.id, { onDelete: "cascade" }),
    price: text("price").notNull(),
    previousPrice: text("previous_price"),
    changedAt: timestamp("changed_at", {
      withTimezone: true,
      mode: "string",
    }).notNull(),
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
  department: text("department"),
});
