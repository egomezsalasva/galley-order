/**
 * Lists Holded contacts that are not client/supplier dumps:
 * debtor, creditor, lead, and contacts with no type.
 *
 * Usage:
 *   node --env-file=.env scripts/list-other-contacts.mjs
 */

const BASE_URL = "https://api.holded.com/api/v2";
const PAGE_SIZE = 100;
const OTHER_TYPES = new Set(["debtor", "creditor", "lead"]);

function getApiKey() {
  const key = process.env.HOLDED_API_KEY;
  if (!key) {
    console.error(
      "HOLDED_API_KEY is not set. Run with: node --env-file=.env scripts/list-other-contacts.mjs",
    );
    process.exit(1);
  }
  return key;
}

function normalizeTypes(type) {
  if (!type) return [];
  if (Array.isArray(type)) return type.map((t) => String(t).toLowerCase());
  return [String(type).toLowerCase()];
}

function displayName(contact) {
  return (
    contact.name || contact.trade_name || contact.tradeName || "(untitled)"
  );
}

function classify(contact) {
  const types = normalizeTypes(contact.type);
  if (types.length === 0) return "no type";
  const matched = types.filter((t) => OTHER_TYPES.has(t));
  if (matched.length === 0) return null;
  return matched.join(", ");
}

async function fetchPage(cursor) {
  const url = new URL(`${BASE_URL}/contacts`);
  url.searchParams.set("limit", String(PAGE_SIZE));
  if (cursor) url.searchParams.set("cursor", cursor);

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${getApiKey()}`,
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`Holded contacts failed (${response.status})`);
  }

  const payload = await response.json();
  if (Array.isArray(payload)) {
    return { items: payload, cursor: null, hasMore: false };
  }

  const items = Array.isArray(payload.items)
    ? payload.items
    : Array.isArray(payload.data)
      ? payload.data
      : [];
  const nextCursor =
    typeof payload.cursor === "string"
      ? payload.cursor
      : typeof payload.next_cursor === "string"
        ? payload.next_cursor
        : null;
  const hasMore =
    typeof payload.has_more === "boolean"
      ? payload.has_more
      : Boolean(nextCursor);

  return { items, cursor: nextCursor, hasMore };
}

async function listAllContacts() {
  const all = [];
  let cursor = null;

  do {
    const page = await fetchPage(cursor);
    all.push(...page.items);
    if (!page.hasMore || !page.cursor || page.items.length === 0) break;
    cursor = page.cursor;
  } while (true);

  return all;
}

async function main() {
  const contacts = await listAllContacts();
  const groups = {
    debtor: [],
    creditor: [],
    lead: [],
    "no type": [],
  };

  for (const contact of contacts) {
    const types = normalizeTypes(contact.type);
    const name = displayName(contact);

    if (types.length === 0) {
      groups["no type"].push(name);
      continue;
    }

    for (const t of types) {
      if (OTHER_TYPES.has(t)) groups[t].push(name);
    }
  }

  let total = 0;
  for (const [label, names] of Object.entries(groups)) {
    const unique = [...new Set(names)].sort((a, b) => a.localeCompare(b));
    total += unique.length;
    console.log(`\n=== ${label} (${unique.length}) ===`);
    if (unique.length === 0) {
      console.log("(none)");
      continue;
    }
    for (const name of unique) console.log(`- ${name}`);
  }

  console.log(
    `\nDone. ${contacts.length} contacts scanned; ${total} listed in other/no-type buckets.`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
