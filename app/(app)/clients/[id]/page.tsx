import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { BackLink } from "@/components/BackLink";
import { BreadcrumbLeaf } from "@/components/breadcrumb-context";
import {
  Badge,
  DataTable,
  EmptyState,
  Mono,
  PageHeader,
} from "@/components/ui";
import { clientById } from "@/lib/clients-store";
import { displayClientName } from "@/lib/format";
import { getContactById, type HoldedContact } from "@/lib/holded";
import { orderInvoiceProgress } from "@/lib/order-invoice-progress";
import { getInvoiceKindCountsByOrderId } from "@/lib/order-invoices-store";
import { statusTone } from "@/lib/order-status";
import { getOrdersByClientId } from "@/lib/orders-store";
import { CollapsiblePanel } from "../CollapsiblePanel";
import { DeleteClientSection } from "../DeleteClientSection";
import styles from "../clients.module.css";

type PageProps = {
  params: Promise<{ id: string }>;
};

function asText(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return null;
}

function addressLines(value: unknown): string[] {
  if (!value || typeof value !== "object") return [];
  const addr = value as Record<string, unknown>;
  return [
    asText(addr.address),
    [asText(addr.postal_code), asText(addr.city)].filter(Boolean).join(" "),
    [asText(addr.province), asText(addr.country)].filter(Boolean).join(", "),
    asText(addr.info) ?? asText(addr.notes),
  ].filter((line): line is string => Boolean(line && line.trim()));
}

function AddControl({ label, href }: { label: string; href?: string | null }) {
  if (href) {
    return (
      <a
        className={styles.addButton}
        href={href}
        target="_blank"
        rel="noreferrer"
        aria-label={`Add ${label}`}
      >
        Add
      </a>
    );
  }
  return (
    <button
      type="button"
      className={styles.addButton}
      aria-label={`Add ${label}`}
    >
      Add
    </button>
  );
}

function Field({
  label,
  value,
  mono,
  href,
  addHref,
}: {
  label: string;
  value: string | null | undefined;
  mono?: boolean;
  href?: string | null;
  addHref?: string | null;
}) {
  const text = value?.trim() ? value.trim() : null;
  let content: ReactNode = <AddControl label={label} href={addHref} />;
  if (text) {
    const body = mono ? <Mono>{text}</Mono> : text;
    content =
      href != null && href.length > 0 ? (
        <a
          className={styles.holdedIdLink}
          href={href}
          target="_blank"
          rel="noreferrer"
          title="Open in Holded"
        >
          {body}
        </a>
      ) : (
        body
      );
  }
  return (
    <div className={styles.field}>
      <dt className={styles.fieldLabel}>{label}</dt>
      <dd className={styles.fieldValue}>{content}</dd>
    </div>
  );
}

function holdedContactUrl(contactId: string): string {
  return `https://app.holded.com/contacts/${encodeURIComponent(contactId)}`;
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("es-ES", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function formatDelivery(order: {
  deliveryDueDate: string | null;
  deliveryDueTime: string | null;
  deliveryLocation: string | null;
}): string | null {
  const parts = [
    order.deliveryDueDate,
    order.deliveryDueTime,
    order.deliveryLocation,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : null;
}

function AddressBlock({
  lines,
  addHref,
}: {
  lines: string[];
  addHref?: string | null;
}) {
  if (lines.length === 0) {
    return <AddControl label="billing address" href={addHref} />;
  }
  return (
    <p className={styles.addressBlock}>
      {lines.map((line) => (
        <span key={line}>
          {line}
          <br />
        </span>
      ))}
    </p>
  );
}

async function loadHoldedContact(
  holdedId: string | null,
): Promise<{ contact: HoldedContact | null; error: string | null }> {
  if (!holdedId) {
    return { contact: null, error: "No Holded ID on this client." };
  }
  try {
    const contact = await getContactById(holdedId);
    return { contact, error: null };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load Holded contact";
    return { contact: null, error: message };
  }
}

async function ClientDetail({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const client = await clientById(id);
  if (!client) notFound();

  const [{ contact, error }, clientOrders, invoiceCounts] = await Promise.all([
    loadHoldedContact(client.holdedId),
    getOrdersByClientId(client.id),
    getInvoiceKindCountsByOrderId(),
  ]);

  const tradeName = asText(contact?.trade_name) ?? asText(contact?.tradeName);
  const holdedName = asText(contact?.name);
  const legalName = holdedName ?? client.name;
  const holdedId = asText(contact?.id) ?? client.holdedId ?? client.id;
  const clientRecord =
    contact?.client_record && typeof contact.client_record === "object"
      ? (contact.client_record as { num?: unknown; name?: unknown })
      : null;
  const clientAccount = asText(clientRecord?.num);
  const billLines = contact ? addressLines(contact.bill_address) : [];
  const addHref = holdedId ? holdedContactUrl(holdedId) : null;
  const orderCountLabel =
    clientOrders.length === 1 ? "1 order" : `${clientOrders.length} orders`;

  return (
    <div className={styles.detailPage}>
      <BreadcrumbLeaf label={client.name} />
      <div className={styles.detailToolbar}>
        <BackLink href="/clients" label="Back to clients" />
        <DeleteClientSection clientId={client.id} legalName={legalName} />
      </div>
      <div className={styles.heroCard}>
        <div className={styles.heroMain}>
          <PageHeader title={displayClientName(client.name)} />
          {tradeName && tradeName !== client.name ? (
            <p className={styles.heroTradeName}>{tradeName}</p>
          ) : null}
        </div>
        <dl className={styles.heroFacts}>
          <Field
            label="Email"
            value={asText(contact?.email) ?? client.email}
            addHref={addHref}
          />
          <Field
            label="Phone"
            value={
              asText(contact?.phone) ?? asText(contact?.mobile) ?? client.phone
            }
            addHref={addHref}
          />
          <Field
            label="Website"
            value={contact ? asText(contact.website) : null}
            addHref={addHref}
          />
        </dl>
      </div>

      <div className={styles.cardGrid}>
        <CollapsiblePanel title="Identity">
          {error ? <EmptyState>{error}</EmptyState> : null}
          <dl className={styles.fieldGrid}>
            <Field label="Name (legal)" value={legalName} addHref={addHref} />
            <Field
              label="Nombre comercial"
              value={tradeName}
              addHref={addHref}
            />
            <Field
              label="Holded ID"
              value={holdedId}
              mono
              href={holdedId ? holdedContactUrl(holdedId) : null}
              addHref={addHref}
            />
            <Field
              label="Cuenta cliente"
              value={clientAccount}
              addHref={addHref}
            />
            <Field
              label="Code / NIF"
              value={contact ? asText(contact.code) : null}
              addHref={addHref}
            />
            <Field
              label="VAT number"
              value={contact ? asText(contact.vat_number) : null}
              addHref={addHref}
            />
            <Field
              label="IBAN"
              value={contact ? asText(contact.iban) : null}
              mono
              addHref={addHref}
            />
            <Field
              label="SWIFT"
              value={contact ? asText(contact.swift) : null}
              mono
              addHref={addHref}
            />
          </dl>
        </CollapsiblePanel>

        <CollapsiblePanel title="Billing address">
          <AddressBlock lines={billLines} addHref={addHref} />
        </CollapsiblePanel>
      </div>

      <section className={styles.historySection}>
        <div className={styles.historyHeader}>
          <h2 className={styles.historyTitle}>Order history</h2>
          <Badge tone="neutral">{orderCountLabel}</Badge>
        </div>
        {clientOrders.length === 0 ? (
          <EmptyState>No orders for this client yet.</EmptyState>
        ) : (
          <DataTable>
            <thead>
              <tr>
                <th>Order</th>
                <th>Created</th>
                <th>Delivery</th>
                <th>Matched</th>
                <th>Invoices</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {clientOrders.map((order) => {
                const matched = order.lines.filter(
                  (line) => line.matched,
                ).length;
                const total = order.lines.length;
                const counts = invoiceCounts.get(order.id);
                const progress = orderInvoiceProgress(order.lines, {
                  supplier: counts?.supplier ?? 0,
                  client: counts?.client ?? 0,
                });
                const delivery = formatDelivery(order);
                return (
                  <tr key={order.id}>
                    <td>
                      <Link
                        href={`/orders/${order.id}`}
                        className={styles.orderLink}
                      >
                        <Mono>{order.id}</Mono>
                      </Link>
                    </td>
                    <td>{formatWhen(order.createdAt)}</td>
                    <td>{delivery ?? "—"}</td>
                    <td>
                      <Badge
                        tone={
                          total > 0 && matched >= total
                            ? "ok"
                            : matched > 0
                              ? "warn"
                              : "neutral"
                        }
                      >
                        {matched}/{total}
                      </Badge>
                    </td>
                    <td>
                      <Badge tone={progress.complete ? "ok" : "warn"}>
                        {progress.have}/{progress.needed}
                      </Badge>
                    </td>
                    <td>
                      <Badge tone={statusTone(order.status)}>
                        {order.status}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataTable>
        )}
      </section>
    </div>
  );
}

export default function ClientDetailPage({ params }: PageProps) {
  return (
    <Suspense fallback={<EmptyState>Loading client…</EmptyState>}>
      <ClientDetail params={params} />
    </Suspense>
  );
}
