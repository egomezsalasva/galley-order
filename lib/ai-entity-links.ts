import type { AiDataSnapshot } from "./ai-data-context";

export type AiEntityLink = {
  kind: "order" | "client" | "invoice" | "product" | "supplier" | "filter";
  id: string;
  label: string;
  href: string;
};

const ORDER_ID_RE = /\bGO-\d{4}-\d{4}\b/g;
const INVOICE_ID_RE = /\binv_[a-z0-9]+_[a-z0-9]+\b/gi;
const FILTER_COLLAPSE_AT = 10;

const FILTERABLE_KINDS = ["client", "product", "supplier"] as const;
type FilterableKind = (typeof FILTERABLE_KINDS)[number];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** True when `needle` appears as a whole-ish phrase in `haystack`. */
function phraseMentioned(haystack: string, needle: string): boolean {
  const trimmed = needle.trim();
  if (trimmed.length < 3) return false;
  const escaped = escapeRegExp(trimmed);
  const re = new RegExp(
    `(^|[^\\p{L}\\p{N}])${escaped}([^\\p{L}\\p{N}]|$)`,
    "iu",
  );
  return re.test(haystack);
}

function filterPath(kind: FilterableKind): string {
  if (kind === "client") return "/clients";
  if (kind === "product") return "/products";
  return "/suppliers";
}

function filterPlural(kind: FilterableKind): string {
  if (kind === "client") return "clients";
  if (kind === "product") return "products";
  return "suppliers";
}

export type ProductsListTab = "order" | "all" | "stock";

/** Prefer All products; only order/stock when the user asked for that list. */
export function resolveProductsListTab(userMessage: string): ProductsListTab {
  const text = userMessage.toLowerCase();
  if (
    /\bstock\s+products?\b/.test(text) ||
    /\bproducts?\s+in\s+stock\b/.test(text)
  ) {
    return "stock";
  }
  if (
    /\border\s+products?\b/.test(text) ||
    /\bproducts?\s+from\s+orders?\b/.test(text) ||
    /\bproducts?\s+in\s+orders?\b/.test(text)
  ) {
    return "order";
  }
  return "all";
}

function collapseOverflow(
  links: AiEntityLink[],
  userMessage: string,
): AiEntityLink[] {
  const result: AiEntityLink[] = [];
  const byKind = new Map<string, AiEntityLink[]>();

  for (const link of links) {
    const bucket = byKind.get(link.kind) ?? [];
    bucket.push(link);
    byKind.set(link.kind, bucket);
  }

  const emitOrder: Array<AiEntityLink["kind"]> = [
    "order",
    "client",
    "product",
    "supplier",
    "invoice",
    "filter",
  ];

  for (const kind of emitOrder) {
    const group = byKind.get(kind) ?? [];
    if (group.length === 0) continue;

    if (
      (FILTERABLE_KINDS as readonly string[]).includes(kind) &&
      group.length > FILTER_COLLAPSE_AT
    ) {
      const filterable = kind as FilterableKind;
      const ids = group.map((link) => link.id).filter(Boolean);
      const path = filterPath(filterable);
      const params = new URLSearchParams();
      if (ids.length) params.set("ids", ids.join(","));
      if (filterable === "product") {
        params.set("tab", resolveProductsListTab(userMessage));
      }
      const qs = params.toString();
      result.push({
        kind: "filter",
        id: `${filterable}:${ids.length}`,
        label: `View ${group.length} ${filterPlural(filterable)}`,
        href: qs ? `${path}?${qs}` : path,
      });
      continue;
    }

    result.push(...group);
  }

  return result;
}

/** Extract navigable entity pills from an assistant reply + snapshot. */
export function extractEntityLinks(
  reply: string,
  snapshot: AiDataSnapshot,
  userMessage = "",
): AiEntityLink[] {
  const text = reply.trim();
  if (!text) return [];

  const byKey = new Map<string, AiEntityLink>();

  function add(link: AiEntityLink) {
    byKey.set(`${link.kind}:${link.id}`, link);
  }

  for (const orderId of text.match(ORDER_ID_RE) ?? []) {
    add({
      kind: "order",
      id: orderId,
      label: `Open ${orderId}`,
      href: `/orders/${orderId}`,
    });
  }

  const clientsByLength = [...snapshot.clients].sort(
    (a, b) => b.name.trim().length - a.name.trim().length,
  );
  for (const client of clientsByLength) {
    const nameHit = phraseMentioned(text, client.name);
    const idHit =
      text.includes(client.id) ||
      (client.holdedId != null &&
        client.holdedId.length > 0 &&
        text.includes(client.holdedId));
    if (!nameHit && !idHit) continue;
    add({
      kind: "client",
      id: client.id,
      label: client.name.trim() || "Client",
      href: `/clients/${client.id}`,
    });
  }

  const productsByLength = [...snapshot.products].sort(
    (a, b) => b.name.trim().length - a.name.trim().length,
  );
  for (const product of productsByLength) {
    const nameHit = phraseMentioned(text, product.name);
    const idHit =
      text.includes(product.id) ||
      (product.holdedId != null &&
        product.holdedId.length > 0 &&
        text.includes(product.holdedId));
    if (!nameHit && !idHit) continue;
    add({
      kind: "product",
      id: product.id,
      label: product.name.trim() || "Product",
      href: `/products/${product.id}`,
    });
  }

  const suppliersByLength = [...snapshot.suppliers].sort(
    (a, b) => b.name.trim().length - a.name.trim().length,
  );
  for (const supplier of suppliersByLength) {
    const nameHit = phraseMentioned(text, supplier.name);
    const idHit =
      text.includes(supplier.id) ||
      (supplier.holdedId != null &&
        supplier.holdedId.length > 0 &&
        text.includes(supplier.holdedId));
    if (!nameHit && !idHit) continue;
    const label = supplier.name.trim() || "Supplier";
    // No supplier detail page — open the list filtered to this id.
    add({
      kind: "supplier",
      id: supplier.id,
      label,
      href: `/suppliers?ids=${encodeURIComponent(supplier.id)}`,
    });
  }

  const invoicePool = [
    ...snapshot.recentInvoices,
    ...snapshot.unpaidClientInvoices,
  ];
  const invoicesById = new Map(invoicePool.map((inv) => [inv.id, inv]));

  for (const rawId of text.match(INVOICE_ID_RE) ?? []) {
    const inv = invoicesById.get(rawId);
    if (!inv) continue;
    const file = inv.originalName.trim();
    add({
      kind: "invoice",
      id: inv.id,
      label: file ? `Invoice · ${file}` : `Invoice · ${inv.orderId}`,
      href: `/orders/${inv.orderId}`,
    });
  }

  const filesByLength = [...invoicePool]
    .filter((inv) => inv.originalName.trim().length >= 4)
    .sort(
      (a, b) => b.originalName.trim().length - a.originalName.trim().length,
    );

  for (const inv of filesByLength) {
    if (!phraseMentioned(text, inv.originalName)) continue;
    const file = inv.originalName.trim();
    add({
      kind: "invoice",
      id: inv.id,
      label: `Invoice · ${file}`,
      href: `/orders/${inv.orderId}`,
    });
  }

  return collapseOverflow([...byKey.values()], userMessage);
}
