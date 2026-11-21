export function normalizeSearch(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim();
}

export function matchesSearch(haystackParts: string[], query: string): boolean {
  const q = normalizeSearch(query);
  if (!q) return true;
  return haystackParts.map(normalizeSearch).join(" ").includes(q);
}

export function loadVisibleColumns<Id extends string>(
  storageKey: string,
  defaults: Record<Id, boolean>,
  lockedIds: readonly Id[] = [],
): Record<Id, boolean> {
  if (typeof window === "undefined") return { ...defaults };
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return { ...defaults };
    const parsed = JSON.parse(raw) as Partial<Record<Id, boolean>>;
    const next: Record<Id, boolean> = { ...defaults, ...parsed };
    for (const id of lockedIds) {
      next[id] = true;
    }
    return next;
  } catch {
    return { ...defaults };
  }
}
