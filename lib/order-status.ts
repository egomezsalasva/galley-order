import type { IncomingOrderLine, IncomingOrderStatus } from "./types";

export function statusFromLines(
  lines: IncomingOrderLine[],
): IncomingOrderStatus {
  const hasUnmatched = lines.some((line) => !line.matched);
  return hasUnmatched ? "pending" : "review";
}

export function statusTone(
  status: IncomingOrderStatus,
): "ok" | "warn" | "danger" | "neutral" {
  if (status === "review") return "ok";
  if (status === "pending") return "warn";
  return "neutral";
}
