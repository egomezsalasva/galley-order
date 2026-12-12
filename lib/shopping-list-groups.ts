import type { IncomingOrderLine } from "./types";

export const NO_PROVIDER_KEY = "__none__";

export type SupplierLineGroup = {
  key: string;
  label: string;
  lines: IncomingOrderLine[];
};

/** Prefer the client message entry over any catalog product match. */
export function shoppingListLineLabel(line: IncomingOrderLine): string {
  return line.raw?.trim() || line.query?.trim() || "Untitled item";
}

/** Title-case supplier labels (e.g. "lácteos del sur" → "Lácteos Del Sur"). */
export function capitalizeSupplierLabel(label: string): string {
  return label
    .trim()
    .toLocaleLowerCase("es")
    .replace(/(^|[\s/-])(\S)/g, (_, sep: string, ch: string) => {
      return `${sep}${ch.toLocaleUpperCase("es")}`;
    });
}

export function groupLinesBySupplier(
  lines: IncomingOrderLine[],
): SupplierLineGroup[] {
  const groups = new Map<string, SupplierLineGroup>();

  for (const line of lines) {
    const key = line.supplierId ?? NO_PROVIDER_KEY;
    const label =
      key === NO_PROVIDER_KEY
        ? "No supplier selected"
        : line.supplierName?.trim() || line.supplierId || key;
    const existing = groups.get(key);
    if (existing) {
      existing.lines.push(line);
    } else {
      groups.set(key, { key, label, lines: [line] });
    }
  }

  return [...groups.values()].sort((a, b) => {
    if (a.key === NO_PROVIDER_KEY) return 1;
    if (b.key === NO_PROVIDER_KEY) return -1;
    return a.label.localeCompare(b.label, "es");
  });
}

/** Providers with at least one assigned line (excludes unassigned). */
export function groupAssignedProviderLines(
  lines: IncomingOrderLine[],
): SupplierLineGroup[] {
  return groupLinesBySupplier(lines).filter(
    (group) => group.key !== NO_PROVIDER_KEY,
  );
}
