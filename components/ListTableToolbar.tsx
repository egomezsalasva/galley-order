"use client";

import { useEffect, useId, useRef, useState } from "react";
import styles from "./list-table.module.css";

export type ListColumnDef<Id extends string> = {
  id: Id;
  label: string;
  locked?: boolean;
};

export function ListTableToolbar<Id extends string>({
  searchPlaceholder,
  query,
  onQueryChange,
  columns,
  visible,
  onToggle,
  className,
  showSearch = true,
  showColumns = true,
}: {
  searchPlaceholder?: string;
  query?: string;
  onQueryChange?: (value: string) => void;
  columns: readonly ListColumnDef<Id>[];
  visible: Record<Id, boolean>;
  onToggle: (id: Id) => void;
  className?: string;
  showSearch?: boolean;
  showColumns?: boolean;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuId = useId();
  const searchId = useId();
  const controlRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (!controlRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  return (
    <div
      className={
        className ? `${styles.tableToolbar} ${className}` : styles.tableToolbar
      }
    >
      {showSearch ? (
        <div className={styles.searchField}>
          <label className={styles.searchLabel} htmlFor={searchId}>
            Search
          </label>
          <input
            id={searchId}
            type="search"
            className={`${styles.searchInput}${
              (query ?? "").trim().length > 0
                ? ` ${styles.searchInputClearable}`
                : ""
            }`}
            placeholder={searchPlaceholder}
            value={query ?? ""}
            onChange={(event) => onQueryChange?.(event.target.value)}
            autoComplete="off"
          />
          {(query ?? "").length > 0 ? (
            <button
              type="button"
              className={styles.searchClear}
              aria-label="Clear search"
              title="Clear search"
              onClick={() => onQueryChange?.("")}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          ) : null}
        </div>
      ) : null}
      {showColumns ? (
        <div className={styles.columnsControl} ref={controlRef}>
          <button
            type="button"
            className={styles.columnsButton}
            aria-expanded={menuOpen}
            aria-controls={menuId}
            aria-label="Columns"
            title="Columns"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="4" width="5" height="16" rx="1" />
              <rect x="10" y="4" width="5" height="16" rx="1" />
              <rect x="17" y="4" width="4" height="16" rx="1" />
            </svg>
          </button>
          {menuOpen ? (
            <div
              id={menuId}
              className={styles.columnsMenu}
              role="group"
              aria-label="Visible columns"
            >
              {columns.map((column) => (
                <label key={column.id} className={styles.columnsMenuItem}>
                  <input
                    type="checkbox"
                    checked={visible[column.id]}
                    disabled={Boolean(column.locked)}
                    onChange={() => onToggle(column.id)}
                  />
                  <span>{column.label}</span>
                </label>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
