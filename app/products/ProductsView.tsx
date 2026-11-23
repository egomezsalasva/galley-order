"use client";

import { useEffect, useMemo, useState } from "react";
import { Badge, EmptyState, PageHeader } from "@/components/ui";
import { duplicateGroupKey } from "@/lib/product-duplicates";
import { DuplicateResolveModal } from "./DuplicateResolveModal";
import { ProductsTable, type ProductTableRow } from "./ProductsTable";
import styles from "./products.module.css";

const IGNORE_KEY = "galley-orders.products.ignored-duplicate-groups";

function loadIgnored(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(IGNORE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as string[];
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

export function ProductsView({
  rows,
  duplicateGroups,
}: {
  rows: ProductTableRow[];
  /** Each entry is the product ids in one near-duplicate group */
  duplicateGroups: string[][];
}) {
  const [ignored, setIgnored] = useState<Set<string>>(new Set());
  const [resolved, setResolved] = useState<Set<string>>(new Set());
  const [hydrated, setHydrated] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [groupIndex, setGroupIndex] = useState(0);

  const rowsById = useMemo(() => {
    const map = new Map<string, ProductTableRow>();
    for (const row of rows) map.set(row.id, row);
    return map;
  }, [rows]);

  const pendingGroups = useMemo(() => {
    return duplicateGroups.filter((members) => {
      const key = duplicateGroupKey(members);
      return !ignored.has(key) && !resolved.has(key);
    });
  }, [duplicateGroups, ignored, resolved]);

  useEffect(() => {
    setIgnored(loadIgnored());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(IGNORE_KEY, JSON.stringify([...ignored]));
  }, [ignored, hydrated]);

  useEffect(() => {
    if (!reviewOpen) return;
    if (pendingGroups.length === 0) {
      setReviewOpen(false);
      setGroupIndex(0);
      return;
    }
    if (groupIndex >= pendingGroups.length) {
      setGroupIndex(pendingGroups.length - 1);
    }
  }, [reviewOpen, pendingGroups, groupIndex]);

  const currentMembers = useMemo(() => {
    const ids = pendingGroups[groupIndex] ?? [];
    return ids
      .map((id) => rowsById.get(id))
      .filter((row): row is ProductTableRow => Boolean(row));
  }, [pendingGroups, groupIndex, rowsById]);

  const dupCount = pendingGroups.length;
  const countLabel =
    rows.length === 1 ? "1 product" : `${rows.length} products`;
  const dupLabel =
    dupCount === 0
      ? null
      : dupCount === 1
        ? "1 possible duplicate"
        : `${dupCount} possible duplicates`;

  function markCurrentDone(kind: "ignore" | "resolve") {
    const ids = pendingGroups[groupIndex];
    if (!ids) return;
    const key = duplicateGroupKey(ids);
    // Stay on the same index; this group drops out and the next slides in.
    if (kind === "ignore") {
      setIgnored((prev) => new Set([...prev, key]));
    } else {
      setResolved((prev) => new Set([...prev, key]));
    }
  }

  return (
    <>
      <PageHeader
        title="Products"
        actions={
          <>
            {dupLabel ? (
              <button
                type="button"
                className={styles.dupBadgeButton}
                onClick={() => {
                  setGroupIndex(0);
                  setReviewOpen(true);
                }}
                aria-label={`Review ${dupLabel}`}
              >
                <Badge tone="warn">{dupLabel}</Badge>
              </button>
            ) : null}
            <Badge tone="neutral">{countLabel}</Badge>
          </>
        }
      />

      {rows.length === 0 ? (
        <EmptyState>No local products yet.</EmptyState>
      ) : (
        <ProductsTable rows={rows} />
      )}

      <DuplicateResolveModal
        open={reviewOpen && currentMembers.length >= 2}
        members={currentMembers}
        index={groupIndex}
        total={pendingGroups.length}
        onClose={() => setReviewOpen(false)}
        onIgnore={() => markCurrentDone("ignore")}
        onResolved={() => markCurrentDone("resolve")}
      />
    </>
  );
}
