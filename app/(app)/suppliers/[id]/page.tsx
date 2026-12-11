import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { BackLink } from "@/components/BackLink";
import { BreadcrumbLeaf } from "@/components/breadcrumb-context";
import { EmptyState, Mono, PageHeader } from "@/components/ui";
import { displayClientName } from "@/lib/format";
import { getContactById, type HoldedContact } from "@/lib/holded";
import { supplierById } from "@/lib/suppliers-store";
import { CollapsiblePanel } from "../CollapsiblePanel";
import { DeleteSupplierSection } from "../DeleteSupplierSection";
import styles from "../suppliers.module.css";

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
    return { contact: null, error: "No Holded ID on this supplier." };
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

async function SupplierDetail({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const supplier = await supplierById(id);
  if (!supplier) notFound();

  const { contact, error } = await loadHoldedContact(supplier.holdedId);

  const tradeName = asText(contact?.trade_name) ?? asText(contact?.tradeName);
  const holdedName = asText(contact?.name);
  const legalName = holdedName ?? supplier.name;
  const holdedId = asText(contact?.id) ?? supplier.holdedId ?? supplier.id;
  const supplierRecord =
    contact?.supplier_record && typeof contact.supplier_record === "object"
      ? (contact.supplier_record as { num?: unknown; name?: unknown })
      : null;
  const supplierAccount =
    asText(supplierRecord?.num) ??
    (typeof contact?.supplier_record === "number" ||
    typeof contact?.supplier_record === "string"
      ? asText(contact.supplier_record)
      : null) ??
    supplier.supplierAccount;
  const billLines = contact ? addressLines(contact.bill_address) : [];
  const addHref = holdedId ? holdedContactUrl(holdedId) : null;

  return (
    <div className={styles.detailPage}>
      <BreadcrumbLeaf label={supplier.name} />
      <div className={styles.detailToolbar}>
        <BackLink href="/suppliers" label="Back to suppliers" />
        <DeleteSupplierSection supplierId={supplier.id} legalName={legalName} />
      </div>
      <div className={styles.heroCard}>
        <div className={styles.heroMain}>
          <PageHeader title={displayClientName(supplier.name)} />
          {tradeName && tradeName !== supplier.name ? (
            <p className={styles.heroTradeName}>{tradeName}</p>
          ) : null}
        </div>
        <dl className={styles.heroFacts}>
          <Field
            label="Email"
            value={asText(contact?.email) ?? supplier.email}
            addHref={addHref}
          />
          <Field
            label="Phone"
            value={
              asText(contact?.phone) ??
              asText(contact?.mobile) ??
              supplier.phone
            }
            addHref={addHref}
          />
          <Field
            label="Website"
            value={contact ? asText(contact.website) : supplier.website}
            addHref={addHref}
          />
        </dl>
      </div>

      <div className={styles.cardGrid}>
        <CollapsiblePanel title="Identity">
          {error ? <EmptyState>{error}</EmptyState> : null}
          <dl className={styles.fieldGrid}>
            <Field label="Name" value={legalName} addHref={addHref} />
            <Field label="Trade name" value={tradeName} addHref={addHref} />
            <Field
              label="Holded ID"
              value={holdedId}
              mono
              href={holdedId ? holdedContactUrl(holdedId) : null}
              addHref={addHref}
            />
            <Field
              label="Cuenta proveedor"
              value={supplierAccount}
              addHref={addHref}
            />
            <Field
              label="Code / NIF"
              value={contact ? asText(contact.code) : supplier.taxId}
              addHref={addHref}
            />
            <Field
              label="VAT number"
              value={contact ? asText(contact.vat_number) : supplier.vatNumber}
              addHref={addHref}
            />
            <Field
              label="IBAN"
              value={contact ? asText(contact.iban) : supplier.iban}
              mono
              addHref={addHref}
            />
            <Field
              label="SWIFT"
              value={contact ? asText(contact.swift) : supplier.swift}
              mono
              addHref={addHref}
            />
          </dl>
        </CollapsiblePanel>

        <CollapsiblePanel title="Billing address">
          <AddressBlock lines={billLines} addHref={addHref} />
        </CollapsiblePanel>
      </div>
    </div>
  );
}

export default function SupplierDetailPage({ params }: PageProps) {
  return (
    <Suspense fallback={<EmptyState>Loading supplier…</EmptyState>}>
      <SupplierDetail params={params} />
    </Suspense>
  );
}
