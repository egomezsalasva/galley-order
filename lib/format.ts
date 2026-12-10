import { parseAmount } from "./price-calc";

/**
 * Spanish company suffixes kept in capitals after title-casing.
 * Use lookaround instead of \b so trailing dots in "SL." stay in the match.
 */
const COMPANY_SUFFIX =
  /(?<=^|[\s,/(.-])(s\.?\s*l(?:\.\s*u)?\.?|s\.?\s*a(?:\.\s*u)?\.?|s\.?\s*l\.?\s*l\.?)(?=$|[\s,)/.-])/gi;

/** Display-only title case for client names (does not change stored values). */
export function displayClientName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return name;
  const titled = trimmed
    .toLocaleLowerCase("es")
    .replace(/(^|[\s/-])\S/g, (ch) => ch.toLocaleUpperCase("es"));
  return titled.replace(COMPANY_SUFFIX, (suffix) =>
    suffix.toLocaleUpperCase("es"),
  );
}

const INITIALS_SKIP =
  /^(s\.?l\.?u?\.?|s\.?a\.?u?\.?|sl|sa|slu|sau|de|del|la|las|los|y|&)$/i;

/** 1–2 letter initials from a client name for avatars. */
export function clientInitials(name: string | null | undefined): string {
  const parts = (name ?? "")
    .trim()
    .split(/[\s/-]+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  const meaningful = parts.filter((part) => !INITIALS_SKIP.test(part));
  const words = meaningful.length > 0 ? meaningful : parts;
  if (words.length === 1) {
    return words[0]!.slice(0, 2).toLocaleUpperCase("es");
  }
  return `${words[0]![0] ?? ""}${words[1]![0] ?? ""}`.toLocaleUpperCase("es");
}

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
