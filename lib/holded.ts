const BASE_URL = "https://api.holded.com/api/v2";

export type HoldedContact = {
  id: string;
  name?: string;
  email?: string;
  phone?: string;
  tradeName?: string;
  type?: string[] | string;
  vatNumber?: string;
  [key: string]: unknown;
};

function getApiKey(): string {
  const key = process.env.HOLDED_API_KEY;
  if (!key) {
    throw new Error("HOLDED_API_KEY is not set");
  }
  return key;
}

export async function listContacts(limit = 25): Promise<HoldedContact[]> {
  const url = new URL(`${BASE_URL}/contacts`);
  url.searchParams.set("limit", String(limit));

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${getApiKey()}`,
      Accept: "application/json",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Holded contacts failed (${response.status})`);
  }

  const payload: unknown = await response.json();
  if (Array.isArray(payload)) return payload as HoldedContact[];
  if (payload && typeof payload === "object") {
    const data = (payload as { data?: unknown }).data;
    if (Array.isArray(data)) return data as HoldedContact[];
  }
  return [];
}
