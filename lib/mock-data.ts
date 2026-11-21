import type { Client, Order, OrderItem, Product, Provider } from "./types";

export const clients: Client[] = [
  {
    id: "cli_1",
    name: "Bar Canela",
    email: "pedidos@barcanela.es",
    city: "Palma",
    holdedContactId: "h_c_1001",
  },
  {
    id: "cli_2",
    name: "Hotel Marés",
    email: "compras@hotelmares.com",
    city: "Sóller",
    holdedContactId: "h_c_1002",
  },
  {
    id: "cli_3",
    name: "Celler Vermell",
    email: null,
    city: "Binissalem",
    holdedContactId: null,
  },
  {
    id: "cli_4",
    name: "Fonda Nura",
    email: "hola@fondanura.cat",
    city: "Manacor",
    holdedContactId: "h_c_1004",
  },
];

export const providers: Provider[] = [
  {
    id: "prv_1",
    name: "Molí d'Oli Serra",
    email: "ventas@moliserra.es",
    category: "Oils",
    holdedContactId: "h_p_2001",
  },
  {
    id: "prv_2",
    name: "Fruita Tramuntana",
    email: "info@fruitatramuntana.com",
    category: "Produce",
    holdedContactId: "h_p_2002",
  },
  {
    id: "prv_3",
    name: "Peixateria Port",
    email: null,
    category: "Seafood",
    holdedContactId: null,
  },
];

export const products: Product[] = [
  {
    id: "prd_1",
    sku: "OIL-EVO-5L",
    name: "Extra virgin olive oil 5L",
    unit: "bottle",
    holdedProductId: "h_pr_3001",
  },
  {
    id: "prd_2",
    sku: "TOM-CHER-KG",
    name: "Cherry tomatoes",
    unit: "kg",
    holdedProductId: "h_pr_3002",
  },
  {
    id: "prd_3",
    sku: "FISH-SEA-KG",
    name: "Sea bass",
    unit: "kg",
    holdedProductId: null,
  },
  {
    id: "prd_4",
    sku: "ALM-RAW-KG",
    name: "Raw almonds",
    unit: "kg",
    holdedProductId: "h_pr_3004",
  },
  {
    id: "prd_5",
    sku: "WINE-NEG-BT",
    name: "Negre binissalem bottle",
    unit: "bottle",
    holdedProductId: "h_pr_3005",
  },
];

export const orders: Order[] = [
  {
    id: "ord_1",
    reference: "GO-2026-0041",
    clientId: "cli_1",
    status: "confirmed",
    orderedAt: "2026-03-18",
    totalCents: 18600,
  },
  {
    id: "ord_2",
    reference: "GO-2026-0042",
    clientId: "cli_2",
    status: "fulfilled",
    orderedAt: "2026-03-17",
    totalCents: 45250,
  },
  {
    id: "ord_3",
    reference: "GO-2026-0043",
    clientId: "cli_4",
    status: "draft",
    orderedAt: "2026-03-19",
    totalCents: 9800,
  },
  {
    id: "ord_4",
    reference: "GO-2026-0040",
    clientId: "cli_3",
    status: "cancelled",
    orderedAt: "2026-03-15",
    totalCents: 12400,
  },
  {
    id: "ord_5",
    reference: "GO-2026-0039",
    clientId: "cli_1",
    status: "fulfilled",
    orderedAt: "2026-03-12",
    totalCents: 22100,
  },
];

export const orderItems: OrderItem[] = [
  {
    id: "oi_1",
    orderId: "ord_1",
    productId: "prd_1",
    quantity: 4,
    unitPriceCents: 2800,
  },
  {
    id: "oi_2",
    orderId: "ord_1",
    productId: "prd_2",
    quantity: 6,
    unitPriceCents: 450,
  },
  {
    id: "oi_3",
    orderId: "ord_2",
    productId: "prd_3",
    quantity: 12,
    unitPriceCents: 1850,
  },
  {
    id: "oi_4",
    orderId: "ord_2",
    productId: "prd_5",
    quantity: 24,
    unitPriceCents: 950,
  },
  {
    id: "oi_5",
    orderId: "ord_3",
    productId: "prd_4",
    quantity: 5,
    unitPriceCents: 1960,
  },
];

export function clientById(id: string): Client | undefined {
  return clients.find((c) => c.id === id);
}

export function productById(id: string): Product | undefined {
  return products.find((p) => p.id === id);
}

export function formatMoney(cents: number): string {
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
  }).format(cents / 100);
}
