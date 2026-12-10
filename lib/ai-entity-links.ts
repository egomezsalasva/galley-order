import type { AiDataSnapshot } from "./ai-data-context";

export type AiEntityLink = {
  kind: "order" | "client" | "invoice";
  id: string;
  label: string;
  href: string;
};

const ORDER_ID_RE = /\bGO-\d{4}-\d{4}\b/g;
const INVOICE_ID_RE = /\binv_[a-z0-9]+_[a-z0-9]+\b/gi;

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

/** Extract navigable entity pills from an assistant reply + snapshot. */
export function extractEntityLinks(
  reply: string,
  snapshot: AiDataSnapshot,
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

  return [...byKey.values()];
}
