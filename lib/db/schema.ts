import {
  date,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import type { IncomingOrderLine, OrderInvoiceKind } from "@/lib/types";

export const clients = pgTable("clients", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email"),
  phone: text("phone"),
  city: text("city"),
  holdedId: text("holded_id"),
});

export const suppliers = pgTable("suppliers", {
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
