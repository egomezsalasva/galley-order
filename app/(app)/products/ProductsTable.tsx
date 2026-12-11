"use client";

import Link from "next/link";
import {
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import sticky from "@/components/sticky-list.module.css";
import {
  Badge,
  DataTable,
  DeleteIconButton,
  EmptyState,
  Mono,
  Muted,
} from "@/components/ui";
import uiStyles from "@/components/ui.module.css";
import type { PriceMargin } from "@/lib/format";
import { useListSearchQuery } from "@/lib/use-list-search-query";
import { removeProduct } from "./actions";
import styles from "./products.module.css";

export type ProductTableRow = {
  id: string;
  name: string;
  description: string | null;
  purchasePrice: string | null;
  sellingPrice: string | null;
  margin: PriceMargin | null;
  holdedId: string | null;
  suppliers: { supplierId: string; label: string }[];
};

const COLUMN_DEFS = [
  { id: "name", label: "Name", locked: true },
  { id: "description", label: "Description", locked: false },
  { id: "purchasePrice", label: "Purchase price", locked: false },
  { id: "sellingPrice", label: "Selling price", locked: false },
  { id: "suppliers", label: "Suppliers", locked: false },
  { id: "holdedId", label: "Holded ID", locked: false },
  { id: "actions", label: "Actions", locked: false },
] as const;

type ColumnId = (typeof COLUMN_DEFS)[number]["id"];

const STORAGE_KEY = "galley-orders.products.visible-columns";

const DEFAULT_VISIBLE: Record<ColumnId, boolean> = {
  name: true,
  description: true,
  purchasePrice: true,
  sellingPrice: true,
  suppliers: true,
  holdedId: true,
  actions: true,
};

function loadVisible(): Record<ColumnId, boolean> {
  if (typeof window === "undefined") return DEFAULT_VISIBLE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_VISIBLE;
    const parsed = JSON.parse(raw) as Partial<Record<ColumnId, boolean>>;
    return {
      ...DEFAULT_VISIBLE,
      ...parsed,
      name: true,
    };
  } catch {
    return DEFAULT_VISIBLE;
  }
}

function normalize(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim();
}

function rowMatches(row: ProductTableRow, query: string): boolean {
  const q = normalize(query);
  if (!q) return true;
  const haystack = [
    row.name,
    row.description ?? "",
    row.purchasePrice ?? "",
    row.sellingPrice ?? "",
    row.holdedId ?? "",
    ...row.suppliers.map((p) => p.label),
  ]
    .map(normalize)
    .join(" ");
  return haystack.includes(q);
}

export function ProductsTable({
  rows,
  countLabel,
  headerActions,
  toolbarExtra,
  emptyMessage = "No products to show.",
}: {
  rows: ProductTableRow[];
  countLabel: string;
  headerActions?: ReactNode;
  toolbarExtra?: ReactNode;
  emptyMessage?: string;
}) {
  const [visible, setVisible] =
    useState<Record<ColumnId, boolean>>(DEFAULT_VISIBLE);
  const [hydrated, setHydrated] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { query, setQuery, idFilter } = useListSearchQuery();
  const deferredQuery = useDeferredValue(query);
  const menuId = useId();
  const searchId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  const filteredRows = useMemo(() => {
    if (idFilter.size > 0) {
      return rows.filter((row) => idFilter.has(row.id));
    }
    return rows.filter((row) => rowMatches(row, deferredQuery));
  }, [rows, deferredQuery, idFilter]);

  useEffect(() => {
    setVisible(loadVisible());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(visible));
  }, [visible, hydrated]);

  useEffect(() => {
    if (!menuOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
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

  function toggle(id: ColumnId) {
    const def = COLUMN_DEFS.find((c) => c.id === id);
    if (!def || def.locked) return;
    setVisible((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const show = (id: ColumnId) => visible[id];

  return (
    <div className={sticky.page} ref={rootRef}>
      <div className={sticky.stickyHeader}>
        <div className={sticky.stickyRow}>
          <div className={sticky.titleGroup}>
            <h1 className={sticky.title}>Products</h1>
            {headerActions}
            <Badge tone="neutral">{countLabel}</Badge>
          </div>
          <label
            className={`${styles.searchField} ${styles.stickySearch} ${sticky.centerSearch}`}
            htmlFor={searchId}
          >
            <span className={styles.searchLabel}>Search</span>
            <input
              id={searchId}
              type="search"
              className={styles.searchInput}
              placeholder="Search products…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              autoComplete="off"
            />
          </label>
          <div className={sticky.headerEnd}>
            <div className={styles.columnsControl}>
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
                  {COLUMN_DEFS.map((column) => (
                    <label key={column.id} className={styles.columnsMenuItem}>
                      <input
                        type="checkbox"
                        checked={visible[column.id]}
                        disabled={column.locked}
                        onChange={() => toggle(column.id)}
                      />
                      <span>{column.label}</span>
                    </label>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </div>
        {toolbarExtra ? (
          <div className={sticky.tabsRow}>{toolbarExtra}</div>
        ) : null}
      </div>

      {filteredRows.length === 0 ? (
        <div className={sticky.empty}>
          <EmptyState>
            {query.trim() ? "No products match that search." : emptyMessage}
          </EmptyState>
        </div>
      ) : (
        <div className={sticky.tableCard}>
          <div className={sticky.tableScroll}>
            <DataTable className={sticky.stickyTable}>
              <thead>
                <tr>
                  {show("name") ? <th>Name</th> : null}
                  {show("description") ? <th>Description</th> : null}
                  {show("purchasePrice") ? <th>Purchase price</th> : null}
                  {show("sellingPrice") ? <th>Selling price</th> : null}
                  {show("suppliers") ? <th>Suppliers</th> : null}
                  {show("holdedId") ? <th>Holded ID</th> : null}
                  {show("actions") ? (
                    <th className={uiStyles.actionsCell}>Actions</th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((product) => (
                  <tr key={product.id}>
                    {show("name") ? (
                      <td>
                        <Link
                          href={`/products/${product.id}`}
                          className={styles.productLink}
                        >
                          {product.name}
                        </Link>
                      </td>
                    ) : null}
                    {show("description") ? (
                      <td>
                        {product.description ? (
                          product.description
                        ) : (
                          <Muted>—</Muted>
                        )}
                      </td>
                    ) : null}
                    {show("purchasePrice") ? (
                      <td>
                        {product.purchasePrice ? (
                          <Mono>{product.purchasePrice}</Mono>
                        ) : (
                          <Muted>—</Muted>
                        )}
                      </td>
                    ) : null}
                    {show("sellingPrice") ? (
                      <td>
                        {product.sellingPrice ? (
                          <div className={styles.sellingPriceCell}>
                            <Mono>{product.sellingPrice}</Mono>
                            {product.margin ? (
                              <Badge tone={product.margin.tone}>
                                {product.margin.percentLabel}
                              </Badge>
                            ) : null}
                          </div>
                        ) : (
                          <Muted>—</Muted>
                        )}
                      </td>
                    ) : null}
                    {show("suppliers") ? (
                      <td>
                        {product.suppliers.length === 0 ? (
                          <Muted>—</Muted>
                        ) : (
                          <div className={styles.supplierPills}>
                            {product.suppliers.map((supplier) => (
                              <span
                                key={supplier.supplierId}
                                className={styles.supplierPill}
                                title={supplier.label}
                              >
                                {supplier.label}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                    ) : null}
                    {show("holdedId") ? (
                      <td>
                        {product.holdedId ? (
                          <Mono>{product.holdedId}</Mono>
                        ) : (
                          <Muted>—</Muted>
                        )}
                      </td>
                    ) : null}
                    {show("actions") ? (
                      <td className={uiStyles.actionsCell}>
                        <form action={removeProduct.bind(null, product.id)}>
                          <DeleteIconButton label="Remove product" />
                        </form>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </div>
        </div>
      )}
    </div>
  );
}
