"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { ListTableToolbar } from "@/components/ListTableToolbar";
import styles from "@/components/list-table.module.css";
import {
  DataTable,
  DeleteIconButton,
  EmptyState,
  Mono,
  Muted,
} from "@/components/ui";
import uiStyles from "@/components/ui.module.css";
import { loadVisibleColumns, matchesSearch } from "@/lib/list-table";
import type { Provider } from "@/lib/types";
import { removeProvider } from "./actions";

const COLUMN_DEFS = [
  { id: "name", label: "Name", locked: true },
  { id: "email", label: "Email", locked: false },
  { id: "phone", label: "Phone", locked: false },
  { id: "holdedId", label: "Holded ID", locked: false },
  { id: "actions", label: "Actions", locked: false },
] as const;

type ColumnId = (typeof COLUMN_DEFS)[number]["id"];

const STORAGE_KEY = "galley-orders.providers.visible-columns";

const DEFAULT_VISIBLE: Record<ColumnId, boolean> = {
  name: true,
  email: true,
  phone: true,
  holdedId: true,
  actions: true,
};

export function ProvidersTable({ rows }: { rows: Provider[] }) {
  const [visible, setVisible] =
    useState<Record<ColumnId, boolean>>(DEFAULT_VISIBLE);
  const [hydrated, setHydrated] = useState(false);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);

  const filteredRows = useMemo(
    () =>
      rows.filter((row) =>
        matchesSearch(
          [row.name, row.email ?? "", row.phone ?? "", row.holdedId ?? ""],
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

  const show = (id: ColumnId) => visible[id];

  return (
    <div className={styles.tableShell}>
      <ListTableToolbar
        searchPlaceholder="Search providers…"
        query={query}
        onQueryChange={setQuery}
        columns={COLUMN_DEFS}
        visible={visible}
        onToggle={toggle}
      />

      {filteredRows.length === 0 ? (
        <EmptyState>
          {query.trim()
            ? "No providers match that search."
            : "No providers to show."}
        </EmptyState>
      ) : (
        <DataTable>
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
            {filteredRows.map((provider) => (
              <tr key={provider.id}>
                {show("name") ? <td>{provider.name}</td> : null}
                {show("email") ? (
                  <td>{provider.email ? provider.email : <Muted>—</Muted>}</td>
                ) : null}
                {show("phone") ? (
                  <td>{provider.phone ? provider.phone : <Muted>—</Muted>}</td>
                ) : null}
                {show("holdedId") ? (
                  <td>
                    {provider.holdedId ? (
                      <Mono>{provider.holdedId}</Mono>
                    ) : (
                      <Muted>—</Muted>
                    )}
                  </td>
                ) : null}
                {show("actions") ? (
                  <td className={uiStyles.actionsCell}>
                    <form action={removeProvider.bind(null, provider.id)}>
                      <DeleteIconButton label="Remove provider" />
                    </form>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
    </div>
  );
}
