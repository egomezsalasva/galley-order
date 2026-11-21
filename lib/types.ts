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

export type Product = {
  id: string;
  name: string;
  description: string | null;
  purchasePrice: string | null;
  cost: string | null;
  supplierId: string | null;
  supplierName: string | null;
  holdedId: string | null;
};

export type OrderStatus = "draft" | "confirmed" | "fulfilled" | "cancelled";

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
