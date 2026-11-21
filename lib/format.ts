/** Formats Holded-style price strings (e.g. "24,52" / "24.52") as EUR. */
export function formatEuroPrice(value: string): string {
  const normalized = value.trim().replace(/\s/g, "").replace(",", ".");
  const amount = Number(normalized);
  if (!Number.isFinite(amount)) return value;
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
  }).format(amount);
}
