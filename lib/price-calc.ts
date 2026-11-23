import { DEFAULT_MARGIN_PERCENT } from "./pricing-defaults";

export { DEFAULT_MARGIN_PERCENT };

export function parseAmount(value: string): number | null {
  const amount = Number(value.trim().replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(amount) ? amount : null;
}

/** Store amounts like Holded (comma decimals). */
export function formatStoredAmount(amount: number): string {
  return amount.toFixed(2).replace(".", ",");
}

export function sellingFromMargin(
  purchase: number,
  marginPercent: number,
): number {
  return purchase * (1 + marginPercent / 100);
}

export function marginPercentFromPrices(
  purchase: number,
  selling: number,
): number | null {
  if (purchase === 0) return null;
  return ((selling - purchase) / purchase) * 100;
}

export function formatMarginInput(percent: number): string {
  if (!Number.isFinite(percent)) return "";
  const rounded = Math.round(percent * 10) / 10;
  return String(rounded).replace(".", ",");
}
