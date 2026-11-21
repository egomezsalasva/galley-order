import type { OrderStatus } from "./types";

export function statusTone(
  status: OrderStatus,
): "ok" | "warn" | "danger" | "neutral" {
  switch (status) {
    case "fulfilled":
      return "ok";
    case "confirmed":
      return "warn";
    case "cancelled":
      return "danger";
    default:
      return "neutral";
  }
}
