import {
  shoppingListLineLabel,
  type SupplierLineGroup,
} from "./shopping-list-groups";

/** All provider emails redirect here until real sending is wired. */
export const PROVIDER_SEND_TEST_TO = "egomezsalasva@gmail.com";

export type ProviderMessageLocale = "es" | "en";

export type ProviderOrderMessageInput = {
  orderId: string;
  supplierLabel: string;
  lines: SupplierLineGroup["lines"];
  deliveryDueDate?: string | null;
  deliveryDueTime?: string | null;
  locale?: ProviderMessageLocale;
};

export type ProviderOrderMessage = {
  subject: string;
  body: string;
};

function formatDeliveryDeadline(
  date: string | null | undefined,
  time: string | null | undefined,
  locale: ProviderMessageLocale,
): string | null {
  if (!date) return null;
  const [year, month, day] = date.split("-").map(Number);
  const parsed = year && month && day ? new Date(year, month - 1, day) : null;
  const dateLocale = locale === "en" ? "en-GB" : "es-ES";
  const datePart =
    parsed && !Number.isNaN(parsed.getTime())
      ? parsed.toLocaleDateString(dateLocale, {
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      : date;
  if (!time?.trim()) return datePart;
  return locale === "en"
    ? `${datePart} at ${time.trim()}`
    : `${datePart} a las ${time.trim()}`;
}

/** Plain-text order request for one provider (ES/EN). */
export function buildProviderOrderMessage(
  input: ProviderOrderMessageInput,
): ProviderOrderMessage {
  const locale = input.locale ?? "es";
  const deadline = formatDeliveryDeadline(
    input.deliveryDueDate,
    input.deliveryDueTime,
    locale,
  );

  const itemLines = input.lines.map(
    (line) => `- ${shoppingListLineLabel(line)}`,
  );

  if (locale === "en") {
    const body = [
      "Hello,",
      "",
      "Please find the following order:",
      "",
      ...itemLines,
      "",
      "Please confirm whether everything is available.",
      ...(deadline
        ? ["", `We would need to receive it before ${deadline}.`]
        : []),
      "",
      "Thank you,",
      "Galley Order",
    ].join("\n");

    return {
      subject: `Order ${input.orderId} — Galley Order`,
      body,
    };
  }

  const body = [
    "Hola,",
    "",
    "Os enviamos el siguiente pedido:",
    "",
    ...itemLines,
    "",
    "Por favor, confirmadnos si está todo disponible.",
    ...(deadline
      ? ["", `Necesitaríamos recibirlo antes del ${deadline}.`]
      : []),
    "",
    "Gracias,",
    "Galley Order",
  ].join("\n");

  return {
    subject: `Pedido ${input.orderId} — Galley Order`,
    body,
  };
}
