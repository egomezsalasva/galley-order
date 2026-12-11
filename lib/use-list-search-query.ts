"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

function parseIdsParam(raw: string | null): Set<string> {
  if (!raw?.trim()) return new Set();
  return new Set(
    raw
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean),
  );
}

export type ListSearchState = {
  query: string;
  setQuery: (next: string) => void;
  /** Non-empty when URL has `?ids=` (AI filter pin). Wins over `q` until the user types. */
  idFilter: Set<string>;
  /** Remove AI `ids` pin; keep `q` / `tab`. */
  clearIdFilter: () => void;
  searchParams: URLSearchParams;
  replaceParams: (mutate: (params: URLSearchParams) => void) => void;
};

/**
 * List-table search synced with `?q=` and optional AI pin `?ids=`.
 * Typing in search clears `ids`. Parent pages should wrap in Suspense.
 */
export function useListSearchQuery(): ListSearchState {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get("q") ?? "";
  const urlIds = searchParams.get("ids");
  const [query, setQueryState] = useState(urlQuery);

  const idFilter = useMemo(() => parseIdsParam(urlIds), [urlIds]);

  useEffect(() => {
    setQueryState(urlQuery);
  }, [urlQuery]);

  const replaceParams = useCallback(
    (mutate: (params: URLSearchParams) => void) => {
      const params = new URLSearchParams(searchParams.toString());
      mutate(params);
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const setQuery = useCallback(
    (next: string) => {
      setQueryState(next);
      replaceParams((params) => {
        // Manual search replaces the AI id pin.
        params.delete("ids");
        const trimmed = next.trim();
        if (trimmed) params.set("q", next);
        else params.delete("q");
      });
    },
    [replaceParams],
  );

  const clearIdFilter = useCallback(() => {
    replaceParams((params) => {
      params.delete("ids");
    });
  }, [replaceParams]);

  return {
    query,
    setQuery,
    idFilter,
    clearIdFilter,
    searchParams,
    replaceParams,
  };
}
