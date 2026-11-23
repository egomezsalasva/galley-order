import { parseAmount } from "./price-calc";

/** Formats Holded-style price strings (e.g. "24,52" / "24.52") as EUR. */
export function formatEuroPrice(value: string): string {
  const amount = parseAmount(value);
  if (amount == null) return value;
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
  }).format(amount);
}

export type PriceMargin = {
  /** EUR change · % of purchase (detail views). */
  label: string;
  /** Margin % of purchase only. */
  percentLabel: string;
  tone: "ok" | "danger" | "neutral";
};

/** Selling − purchase as EUR and % of purchase. Null if selling missing. */
export function priceMargin(
  purchasePrice: string,
  sellingPrice: string | null | undefined,
): PriceMargin | null {
  if (!sellingPrice) return null;
  const purchase = parseAmount(purchasePrice);
  const selling = parseAmount(sellingPrice);
  if (purchase == null || selling == null) return null;

  const margin = selling - purchase;
  const euro = new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
    signDisplay: "exceptZero",
  }).format(margin);

  const tone: PriceMargin["tone"] =
    margin > 0 ? "ok" : margin < 0 ? "danger" : "neutral";

  if (purchase === 0) {
    return { label: euro, percentLabel: "—", tone };
  }

  const pct = (margin / purchase) * 100;
  const percentLabel = new Intl.NumberFormat("es-ES", {
    style: "percent",
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
  }).format(pct / 100);

  return { label: `${euro} · ${percentLabel}`, percentLabel, tone };
}
