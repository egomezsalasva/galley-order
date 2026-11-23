"use client";

import { useMemo, useState } from "react";
import { Badge, EmptyState, SectionTitle } from "@/components/ui";
import type { IncomingOrderLine, ProductProvider } from "@/lib/types";
import styles from "../orders.module.css";
import { MatchedLineRow } from "./MatchedLineRow";
import { UnmatchedLineRow } from "./UnmatchedLineRow";

type LineEntry = {
  line: IncomingOrderLine;
  lineIndex: number;
};

type MatchedEntry = LineEntry & {
  providers: ProductProvider[];
};

type ViewMode = "match" | "provider";

const NO_PROVIDER_KEY = "__none__";

function groupMatchedByProvider(entries: MatchedEntry[]) {
  const groups = new Map<
    string,
    { key: string; label: string; entries: MatchedEntry[] }
  >();

  for (const entry of entries) {
    const key = entry.line.providerId ?? NO_PROVIDER_KEY;
    const label =
      key === NO_PROVIDER_KEY
        ? "No provider selected"
        : entry.line.providerName?.trim() || entry.line.providerId || key;
    const existing = groups.get(key);
    if (existing) {
      existing.entries.push(entry);
    } else {
      groups.set(key, { key, label, entries: [entry] });
    }
  }

  return [...groups.values()].sort((a, b) => {
    if (a.key === NO_PROVIDER_KEY) return 1;
    if (b.key === NO_PROVIDER_KEY) return -1;
    return a.label.localeCompare(b.label, "es");
  });
}

export function OrderLinesView({
  orderId,
  matchedEntries,
  unmatchedEntries,
}: {
  orderId: string;
  matchedEntries: MatchedEntry[];
  unmatchedEntries: LineEntry[];
}) {
  const [view, setView] = useState<ViewMode>("match");
  const providerGroups = useMemo(
    () => groupMatchedByProvider(matchedEntries),
    [matchedEntries],
  );

  return (
    <section className={styles.section}>
      <div className={styles.linesHeader}>
        <SectionTitle>Products</SectionTitle>
        <div
          className={styles.viewToggle}
          role="group"
          aria-label="Line grouping"
        >
          <button
            type="button"
            className={`${styles.viewToggleButton}${
              view === "match" ? ` ${styles.viewToggleButtonActive}` : ""
            }`}
            aria-pressed={view === "match"}
            onClick={() => setView("match")}
          >
            By match
          </button>
          <button
            type="button"
            className={`${styles.viewToggleButton}${
              view === "provider" ? ` ${styles.viewToggleButtonActive}` : ""
            }`}
            aria-pressed={view === "provider"}
            onClick={() => setView("provider")}
          >
            By provider
          </button>
        </div>
      </div>

      {view === "match" ? (
        <>
          <div className={styles.groupBlock}>
            <h3 className={styles.groupTitle}>
              Matched{" "}
              <Badge tone={matchedEntries.length > 0 ? "ok" : "neutral"}>
                {matchedEntries.length}
              </Badge>
            </h3>
            {matchedEntries.length === 0 ? (
              <EmptyState>No lines matched the catalog.</EmptyState>
            ) : (
              <ul className={styles.lineList}>
                {matchedEntries.map(({ line, lineIndex, providers }) => (
                  <MatchedLineRow
                    key={`${line.raw}-${lineIndex}`}
                    orderId={orderId}
                    lineIndex={lineIndex}
                    line={line}
                    providers={providers}
                  />
                ))}
              </ul>
            )}
          </div>

          <div className={styles.groupBlock}>
            <h3 className={styles.groupTitle}>
              Not found{" "}
              <Badge tone={unmatchedEntries.length > 0 ? "warn" : "neutral"}>
                {unmatchedEntries.length}
              </Badge>
            </h3>
            {unmatchedEntries.length === 0 ? (
              <EmptyState>Every line matched a product.</EmptyState>
            ) : (
              <ul className={styles.lineList}>
                {unmatchedEntries.map(({ line, lineIndex }) => (
                  <UnmatchedLineRow
                    key={`${line.raw}-${lineIndex}`}
                    orderId={orderId}
                    lineIndex={lineIndex}
                    line={line}
                  />
                ))}
              </ul>
            )}
          </div>
        </>
      ) : (
        <>
          {matchedEntries.length === 0 ? (
            <EmptyState>No matched lines to group by provider.</EmptyState>
          ) : (
            providerGroups.map((group) => (
              <div key={group.key} className={styles.groupBlock}>
                <h3 className={styles.groupTitle}>
                  {group.label}{" "}
                  <Badge tone="neutral">{group.entries.length}</Badge>
                </h3>
                <ul className={styles.lineList}>
                  {group.entries.map(({ line, lineIndex, providers }) => (
                    <MatchedLineRow
                      key={`${line.raw}-${lineIndex}`}
                      orderId={orderId}
                      lineIndex={lineIndex}
                      line={line}
                      providers={providers}
                    />
                  ))}
                </ul>
              </div>
            ))
          )}

          {unmatchedEntries.length > 0 ? (
            <div className={styles.groupBlock}>
              <h3 className={styles.groupTitle}>
                Not found <Badge tone="warn">{unmatchedEntries.length}</Badge>
              </h3>
              <ul className={styles.lineList}>
                {unmatchedEntries.map(({ line, lineIndex }) => (
                  <UnmatchedLineRow
                    key={`${line.raw}-${lineIndex}`}
                    orderId={orderId}
                    lineIndex={lineIndex}
                    line={line}
                  />
                ))}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
