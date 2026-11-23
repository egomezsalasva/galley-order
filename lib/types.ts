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

/** Current purchase price for a product at a given provider. */
export type ProductProvider = {
  productId: string;
  providerId: string;
  providerName: string | null;
  purchasePrice: string;
  lastUpdatedAt: string;
};

/** Append-only price change for a product+provider. */
export type ProductProviderPriceHistory = {
  id: string;
  productId: string;
  providerId: string;
  price: string;
  previousPrice: string | null;
  changedAt: string;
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
  /** Purchase price snapshot at selection time. */
  purchasePrice: string | null;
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
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
};
