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
  cost: string | null;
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

export type OrderStatus = "draft" | "confirmed" | "fulfilled" | "cancelled";

/** Legacy mock order shape (overview demo). */
export type Order = {
  id: string;
  reference: string;
  clientId: string;
  status: OrderStatus;
  orderedAt: string;
  totalCents: number;
};

export type OrderItem = {
  id: string;
  orderId: string;
  productId: string;
  quantity: number;
  unitPriceCents: number;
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
};
