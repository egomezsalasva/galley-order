export type Client = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  city: string | null;
  holdedId: string | null;
};

export type Provider = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  holdedId: string | null;
};

/** Catalog product (pricing lives in product-providers + history). */
export type Product = {
  id: string;
  name: string;
  description: string | null;
  holdedId: string | null;
};

/** Product↔provider link (prices live in history). */
export type ProductProviderLink = {
  productId: string;
  providerId: string;
  providerName: string | null;
};

/** Link plus current prices derived from latest history row. */
export type ProductProvider = ProductProviderLink & {
  purchasePrice: string;
  sellingPrice: string | null;
  lastUpdatedAt: string;
};

/** Append-only price snapshot for a product+provider. */
export type ProductProviderPriceHistory = {
  id: string;
  productId: string;
  providerId: string;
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
  /** Selected purchase provider (null until chosen when multiple). */
  providerId: string | null;
  providerName: string | null;
  /** Purchase price snapshot (last-buy ref until recorded for this order). */
  purchasePrice: string | null;
  /** Selling price snapshot after record purchase; null until recorded. */
  sellingPrice: string | null;
  /** ISO timestamp when actual purchase was recorded for this order line. */
  purchaseRecordedAt: string | null;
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
};

export type OrderInvoiceKind = "provider" | "client" | "other";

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
