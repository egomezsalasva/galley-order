import type { OrderInvoiceWithContext } from "./order-invoices-store";

export type InvoiceGroup = {
  key: string;
  label: string;
  invoices: OrderInvoiceWithContext[];
};

export function madridParts(iso: string): { year: string; month: string } {
  const date = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(Number.isNaN(date.getTime()) ? new Date() : date);
  return {
    year: parts.find((p) => p.type === "year")?.value ?? "0000",
    month: parts.find((p) => p.type === "month")?.value ?? "01",
  };
}

/** Same labels as the Invoices page "By month" folders (es-ES). */
export function monthLabel(year: string, month: string): string {
  const date = new Date(`${year}-${month}-01T12:00:00`);
  const label = date.toLocaleDateString("es-ES", {
    month: "long",
    year: "numeric",
    timeZone: "Europe/Madrid",
  });
  // Capitalize first letter for Drive folder readability.
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function groupInvoicesByMonth(
  invoices: OrderInvoiceWithContext[],
): InvoiceGroup[] {
  const groups = new Map<string, InvoiceGroup>();

  for (const invoice of invoices) {
    const { year, month } = madridParts(invoice.uploadedAt);
    const key = `${year}-${month}`;
    const existing = groups.get(key);
    if (existing) {
      existing.invoices.push(invoice);
    } else {
      groups.set(key, {
        key,
        label: monthLabel(year, month),
        invoices: [invoice],
      });
    }
  }

  return [...groups.values()].sort((a, b) => b.key.localeCompare(a.key));
}

export function groupInvoicesByClient(
  invoices: OrderInvoiceWithContext[],
): InvoiceGroup[] {
  const groups = new Map<string, InvoiceGroup>();

  for (const invoice of invoices) {
    const existing = groups.get(invoice.clientId);
    if (existing) {
      existing.invoices.push(invoice);
    } else {
      groups.set(invoice.clientId, {
        key: invoice.clientId,
        label: invoice.clientName,
        invoices: [invoice],
      });
    }
  }

  return [...groups.values()].sort((a, b) =>
    a.label.localeCompare(b.label, "es"),
  );
}
