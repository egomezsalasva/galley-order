"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { ListTableToolbar } from "@/components/ListTableToolbar";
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
import { loadVisibleColumns, matchesSearch } from "@/lib/list-table";
import type { Supplier } from "@/lib/types";
import { useListSearchQuery } from "@/lib/use-list-search-query";
import { removeSupplier } from "./actions";

const COLUMN_DEFS = [
  { id: "name", label: "Name", locked: true },
  { id: "email", label: "Email", locked: false },
  { id: "phone", label: "Phone", locked: false },
  { id: "holdedId", label: "Holded ID", locked: false },
  { id: "actions", label: "Actions", locked: false },
] as const;

type ColumnId = (typeof COLUMN_DEFS)[number]["id"];

const STORAGE_KEY = "galley-orders.suppliers.visible-columns";

const DEFAULT_VISIBLE: Record<ColumnId, boolean> = {
  name: true,
  email: true,
  phone: true,
  holdedId: true,
  actions: true,
};

export function SuppliersTable({
  rows,
  countLabel,
}: {
  rows: Supplier[];
  countLabel: string;
}) {
  const [visible, setVisible] =
    useState<Record<ColumnId, boolean>>(DEFAULT_VISIBLE);
  const [hydrated, setHydrated] = useState(false);
  const { query, setQuery, idFilter } = useListSearchQuery();
  const deferredQuery = useDeferredValue(query);

  const filteredRows = useMemo(() => {
    if (idFilter.size > 0) {
      return rows.filter((row) => idFilter.has(row.id));
    }
    return rows.filter((row) =>
      matchesSearch(
        [row.name, row.email ?? "", row.phone ?? "", row.holdedId ?? ""],
        deferredQuery,
      ),
    );
  }, [rows, deferredQuery, idFilter]);

  useEffect(() => {
    setVisible(
      loadVisibleColumns<ColumnId>(STORAGE_KEY, DEFAULT_VISIBLE, ["name"]),
    );
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(visible));
  }, [visible, hydrated]);

  function toggle(id: ColumnId) {
    const def = COLUMN_DEFS.find((c) => c.id === id);
    if (!def || def.locked) return;
    setVisible((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const show = (id: ColumnId) => visible[id];

  return (
    <div className={sticky.page}>
      <div className={sticky.stickyHeader}>
        <div className={sticky.stickyRow}>
          <div className={sticky.titleGroup}>
            <h1 className={sticky.title}>Suppliers</h1>
            <Badge tone="neutral">{countLabel}</Badge>
          </div>
          <ListTableToolbar
            className={sticky.inlineToolbar}
            searchPlaceholder="Search suppliers…"
            query={query}
            onQueryChange={setQuery}
            columns={COLUMN_DEFS}
            visible={visible}
            onToggle={toggle}
            showColumns={false}
          />
          <ListTableToolbar
            className={sticky.columnsOnly}
            columns={COLUMN_DEFS}
            visible={visible}
            onToggle={toggle}
            showSearch={false}
          />
        </div>
      </div>

      {filteredRows.length === 0 ? (
        <div className={sticky.empty}>
          <EmptyState>
            {query.trim()
              ? "No suppliers match that search."
              : "No suppliers to show."}
          </EmptyState>
        </div>
      ) : (
        <div className={sticky.tableCard}>
          <div className={sticky.tableScroll}>
            <DataTable className={sticky.stickyTable}>
              <thead>
                <tr>
                  {show("name") ? <th>Name</th> : null}
                  {show("email") ? <th>Email</th> : null}
                  {show("phone") ? <th>Phone</th> : null}
                  {show("holdedId") ? <th>Holded ID</th> : null}
                  {show("actions") ? (
                    <th className={uiStyles.actionsCell}>Actions</th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((supplier) => (
                  <tr key={supplier.id}>
                    {show("name") ? <td>{supplier.name}</td> : null}
                    {show("email") ? (
                      <td>
                        {supplier.email ? supplier.email : <Muted>—</Muted>}
                      </td>
                    ) : null}
                    {show("phone") ? (
                      <td>
                        {supplier.phone ? supplier.phone : <Muted>—</Muted>}
                      </td>
                    ) : null}
                    {show("holdedId") ? (
                      <td>
                        {supplier.holdedId ? (
                          <Mono>{supplier.holdedId}</Mono>
                        ) : (
                          <Muted>—</Muted>
                        )}
                      </td>
                    ) : null}
                    {show("actions") ? (
                      <td className={uiStyles.actionsCell}>
                        <form action={removeSupplier.bind(null, supplier.id)}>
                          <DeleteIconButton label="Remove supplier" />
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
