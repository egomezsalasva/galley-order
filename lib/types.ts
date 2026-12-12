export type Client = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  city: string | null;
  website: string | null;
  /** Billing street — Holded `bill_address.address`. */
  address: string | null;
  /** Holded `bill_address.postalCode`. */
  postalCode: string | null;
  /** Holded `bill_address.province`. */
  province: string | null;
  /** Holded `bill_address.country` (English name). */
  country: string | null;
  /** Holded `bill_address.countryCode` (ISO alpha-2). */
  countryCode: string | null;
  holdedId: string | null;
  /** Holded `is_person` — true = person, false = company. */
  isPerson: boolean | null;
  /** Trade name — Holded `trade_name` (companies). */
  tradeName: string | null;
  /** NIF/CIF — Holded `code`. */
  taxId: string | null;
  /** Holded `vat_number`. */
  vatNumber: string | null;
  /** Cuenta cliente — Holded `client_record`. */
  clientAccount: string | null;
  iban: string | null;
  swift: string | null;
  /** Holded `defaults.language`. */
  language: string | null;
  /** Holded `defaults.currency`. */
  currency: string | null;
  /** Holded `defaults.payment_method` (payment method id). */
  paymentMethod: string | null;
  /** Holded `defaults.due_days`. */
  dueDays: number | null;
};

export type Supplier = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  city: string | null;
  website: string | null;
  /** Billing street — Holded `bill_address.address`. */
  address: string | null;
  /** Holded `bill_address.postalCode`. */
  postalCode: string | null;
  /** Holded `bill_address.province`. */
  province: string | null;
  /** Holded `bill_address.country` (English name). */
  country: string | null;
  /** Holded `bill_address.countryCode` (ISO alpha-2). */
  countryCode: string | null;
  holdedId: string | null;
  /** Holded `is_person` — true = person, false = company. */
  isPerson: boolean | null;
  /** Trade name — Holded `trade_name` (companies). */
  tradeName: string | null;
  /** NIF/CIF — Holded `code`. */
  taxId: string | null;
  /** Holded `vat_number`. */
  vatNumber: string | null;
  /** Cuenta proveedor — Holded `supplier_record`. */
  supplierAccount: string | null;
  iban: string | null;
  swift: string | null;
  /** Holded `defaults.language`. */
  language: string | null;
  /** Holded `defaults.currency`. */
  currency: string | null;
  /** Holded `defaults.payment_method` (payment method id). */
  paymentMethod: string | null;
  /** Holded `defaults.due_days`. */
  dueDays: number | null;
};

/** Catalog product (pricing lives in product-suppliers + history). */
export type Product = {
  id: string;
  name: string;
  description: string | null;
  holdedId: string | null;
};

/** Nested product category (one product → one category, later). */
export type ProductCategory = {
  id: string;
  name: string;
  parentId: string | null;
  defaultSupplierId: string | null;
  sortOrder: number;
};

export type ProductCategoryTreeNode = ProductCategory & {
  children: ProductCategoryTreeNode[];
};

/** Product↔supplier link (prices live in history). */
export type ProductSupplierLink = {
  productId: string;
  supplierId: string;
  supplierName: string | null;
};

/** Link plus current prices derived from latest history row. */
export type ProductSupplier = ProductSupplierLink & {
  purchasePrice: string;
  sellingPrice: string | null;
  lastUpdatedAt: string;
};

/** Append-only price snapshot for a product+supplier. */
export type ProductSupplierPriceHistory = {
  id: string;
  productId: string;
  supplierId: string;
  purchasePrice: string;
  sellingPrice: string | null;
  changedAt: string;
  /** Set when recorded from an order; null = manual. */
  orderId: string | null;
};

/** pending = still has unmatched lines; review = every line matched. */
export type IncomingOrderStatus = "pending" | "review";

export type IncomingOrderLine = {
  raw: string;
  quantity: number | null;
  query: string;
  productId: string | null;
  productName: string | null;
  matched: boolean;
  /** Best-matching catalog category (from LLM / fuzzy). */
  categoryId: string | null;
  categoryName: string | null;
  /** When true, auto category re-attach must not overwrite categoryId/Name. */
  categoryLocked?: boolean;
  /** Selected purchase supplier (null until chosen when multiple). */
  supplierId: string | null;
  supplierName: string | null;
  /** Purchase price snapshot (last-buy ref until recorded for this order). */
  purchasePrice: string | null;
  /** Selling price snapshot after record purchase; null until recorded. */
  sellingPrice: string | null;
  /** ISO timestamp when actual purchase was recorded for this order line. */
  purchaseRecordedAt: string | null;
};

/** Per-supplier send wizard outcome on an order. */
export type ProviderSendRecord = {
  status: "sent" | "skipped";
  /** ISO timestamp when last marked. */
  at: string;
};

export type IncomingOrder = {
  id: string;
  clientId: string;
  createdAt: string;
  rawMessage: string;
  status: IncomingOrderStatus;
  lines: IncomingOrderLine[];
  /** Attention / contact person for delivery. */
  att: string | null;
  deliveryLocation: string | null;
  /** ISO date YYYY-MM-DD. */
  deliveryDueDate: string | null;
  /** Local time HH:MM (optional companion to deliveryDueDate). */
  deliveryDueTime: string | null;
  department: string | null;
  /** Who the order is for. */
  crewOrGuests: "crew" | "guests" | null;
  /** Client / internal reference. */
  reference: string | null;
  /** Provider email wizard: supplierId → last send/skip. */
  providerSends: Record<string, ProviderSendRecord>;
};

export type OrderInvoiceKind = "supplier" | "client" | "other";

export type OrderInvoice = {
  id: string;
  orderId: string;
  kind: OrderInvoiceKind;
  originalName: string;
  storedPath: string;
  /** Google Drive file id; null for legacy local uploads. */
  driveFileId: string | null;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  /** ISO timestamp when marked paid (client invoices). */
  paidAt: string | null;
};
