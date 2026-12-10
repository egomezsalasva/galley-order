"use client";

import Link from "next/link";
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
import type { Client } from "@/lib/types";
import { removeClient } from "./actions";
import styles from "./clients.module.css";

const COLUMN_DEFS = [
  { id: "name", label: "Name", locked: true },
  { id: "email", label: "Email", locked: false },
  { id: "phone", label: "Phone", locked: false },
  { id: "holdedId", label: "Holded ID", locked: false },
  { id: "actions", label: "Actions", locked: false },
] as const;

type ColumnId = (typeof COLUMN_DEFS)[number]["id"];

const STORAGE_KEY = "galley-orders.clients.visible-columns";

const DEFAULT_VISIBLE: Record<ColumnId, boolean> = {
  name: true,
  email: true,
  phone: true,
  holdedId: true,
  actions: true,
};

export function ClientsTable({
  rows,
  countLabel,
}: {
  rows: Client[];
  countLabel: string;
}) {
  const [visible, setVisible] =
    useState<Record<ColumnId, boolean>>(DEFAULT_VISIBLE);
  const [hydrated, setHydrated] = useState(false);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const filteredRows = useMemo(
    () =>
      rows.filter((row) =>
        matchesSearch(
          [
            row.name,
            row.email ?? "",
            row.phone ?? "",
            row.city ?? "",
            row.holdedId ?? "",
          ],
          deferredQuery,
        ),
      ),
    [rows, deferredQuery],
  );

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

  function toggleSelected(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const show = (id: ColumnId) => visible[id];

  return (
    <div className={sticky.page}>
      <div className={sticky.stickyHeader}>
        <div className={sticky.stickyRow}>
          <div className={sticky.titleGroup}>
            <h1 className={sticky.title}>Clients</h1>
            <Badge tone="neutral">{countLabel}</Badge>
          </div>
          <ListTableToolbar
            className={sticky.inlineToolbar}
            searchPlaceholder="Search clients…"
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
              ? "No clients match that search."
              : "No clients to show."}
          </EmptyState>
        </div>
      ) : (
        <div className={sticky.tableCard}>
          <div className={sticky.tableScroll}>
            <DataTable className={sticky.stickyTable}>
              <thead>
                <tr>
                  <th className={styles.selectCell}>
                    <span className={styles.selectLabel}>Select</span>
                  </th>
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
                {filteredRows.map((client) => {
                  const selected = selectedIds.has(client.id);
                  return (
                    <tr
                      key={client.id}
                      className={selected ? styles.rowSelected : undefined}
                    >
                      <td className={styles.selectCell}>
                        <input
                          type="checkbox"
                          className={styles.rowCheckbox}
                          checked={selected}
                          onChange={() => toggleSelected(client.id)}
                          aria-label={`Select ${client.name}`}
                        />
                      </td>
                      {show("name") ? (
                        <td>
                          <Link
                            href={`/clients/${client.id}`}
                            className={styles.clientLink}
                          >
                            {client.name}
                          </Link>
                        </td>
                      ) : null}
                      {show("email") ? (
                        <td>
                          {client.email ? client.email : <Muted>—</Muted>}
                        </td>
                      ) : null}
                      {show("phone") ? (
                        <td>
                          {client.phone ? client.phone : <Muted>—</Muted>}
                        </td>
                      ) : null}
                      {show("holdedId") ? (
                        <td>
                          {client.holdedId ? (
                            <Mono>{client.holdedId}</Mono>
                          ) : (
                            <Muted>—</Muted>
                          )}
                        </td>
                      ) : null}
                      {show("actions") ? (
                        <td className={uiStyles.actionsCell}>
                          <form action={removeClient.bind(null, client.id)}>
                            <DeleteIconButton label="Remove client" />
                          </form>
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </DataTable>
          </div>
        </div>
      )}
    </div>
  );
}
