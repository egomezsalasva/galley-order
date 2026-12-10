import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { Badge, EmptyState, Mono, PageHeader } from "@/components/ui";
import { clientById } from "@/lib/clients-store";
import { getContactById, type HoldedContact } from "@/lib/holded";
import { ClientDetailAccordions } from "../ClientDetailAccordions";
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

function formatTypes(type: HoldedContact["type"]): string[] {
  if (!type) return [];
  return (Array.isArray(type) ? type : [type])
    .map((t) => String(t).trim())
    .filter(Boolean);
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

  const { contact, error } = await loadHoldedContact(client.holdedId);

  const tradeName = asText(contact?.trade_name) ?? asText(contact?.tradeName);
  const holdedName = asText(contact?.name);
  const holdedId = asText(contact?.id) ?? client.holdedId ?? client.id;
  const clientRecord =
    contact?.client_record && typeof contact.client_record === "object"
      ? (contact.client_record as { num?: unknown; name?: unknown })
      : null;
  const clientAccount = asText(clientRecord?.num);
  const types = contact ? formatTypes(contact.type) : [];
  const billLines = contact ? addressLines(contact.bill_address) : [];
  const tags = Array.isArray(contact?.tags)
    ? contact.tags.map((t) => String(t)).filter(Boolean)
    : [];
  const addHref = holdedId ? holdedContactUrl(holdedId) : null;

  return (
    <div className={styles.detailPage}>
      <Link href="/clients" className={styles.backLink}>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M15 18l-6-6 6-6" />
        </svg>
        Back to clients
      </Link>

      <div className={styles.heroCard}>
        <div className={styles.heroMain}>
          <PageHeader title={client.name} />
          {tradeName && tradeName !== client.name ? (
            <p className={styles.heroTradeName}>{tradeName}</p>
          ) : null}
          <div className={styles.heroMeta}>
            {types.map((type) => (
              <Badge key={type} tone="neutral">
                {type}
              </Badge>
            ))}
            {typeof contact?.is_person === "boolean" ? (
              <Badge tone="neutral">
                {contact.is_person ? "Person" : "Company"}
              </Badge>
            ) : null}
            {tags.map((tag) => (
              <Badge key={tag} tone="neutral">
                {tag}
              </Badge>
            ))}
          </div>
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

      <ClientDetailAccordions
        identity={
          <>
            {error ? <EmptyState>{error}</EmptyState> : null}
            <dl className={styles.fieldGrid}>
              <Field
                label="Name (legal)"
                value={holdedName ?? client.name}
                addHref={addHref}
              />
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
          </>
        }
        billing={<AddressBlock lines={billLines} addHref={addHref} />}
      />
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
