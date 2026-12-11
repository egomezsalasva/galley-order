"use client";

import Link from "next/link";
import {
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ListTableToolbar } from "@/components/ListTableToolbar";
import sticky from "@/components/sticky-list.module.css";
import { Badge, DataTable, EmptyState, Muted } from "@/components/ui";
import type { ClientPendingOrder } from "@/lib/client-status";
import { displayClientName } from "@/lib/format";
import { loadVisibleColumns, matchesSearch } from "@/lib/list-table";
import type { Client } from "@/lib/types";
import { useListSearchQuery } from "@/lib/use-list-search-query";
import styles from "./clients.module.css";

const COLUMN_DEFS = [
  { id: "name", label: "Name", locked: true },
  { id: "email", label: "Email", locked: false },
  { id: "phone", label: "Phone", locked: false },
  { id: "status", label: "Status", locked: false },
  { id: "holdedId", label: "Holded ID", locked: false },
] as const;

type ColumnId = (typeof COLUMN_DEFS)[number]["id"];

const STORAGE_KEY = "galley-orders.clients.visible-columns";

const DEFAULT_VISIBLE: Record<ColumnId, boolean> = {
  name: true,
  email: true,
  phone: true,
  status: true,
  holdedId: false,
};

function ClientStatusCell({ orders }: { orders: ClientPendingOrder[] }) {
  if (orders.length === 0) return null;

  return (
    <div className={styles.statusBadges}>
      {orders.map((order) => (
        <Link
          key={order.id}
          href={`/orders/${order.id}`}
          className={styles.statusLink}
        >
          <Badge tone="warn">
            <span className={styles.statusBadgeContent}>
              <svg
                className={styles.statusWarnIcon}
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
                <rect x="9" y="3" width="6" height="4" rx="1" />
                <path d="M9 12h6" />
                <path d="M9 16h4" />
              </svg>
              Order {order.id}
            </span>
          </Badge>
        </Link>
      ))}
    </div>
  );
}

export function ClientsTable({
  rows,
  countLabel,
  pendingOrdersByClientId,
  headerActions,
}: {
  rows: Client[];
  countLabel: string;
  pendingOrdersByClientId: Record<string, ClientPendingOrder[]>;
  headerActions?: ReactNode;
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
        [
          row.name,
          row.email ?? "",
          row.phone ?? "",
          row.city ?? "",
          row.website ?? "",
          row.holdedId ?? "",
        ],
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
          <div className={sticky.headerEnd}>
            {headerActions}
            <ListTableToolbar
              className={sticky.columnsOnly}
              columns={COLUMN_DEFS}
              visible={visible}
              onToggle={toggle}
              showSearch={false}
            />
          </div>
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
                  {show("name") ? (
                    <th className={styles.nameCell}>Name</th>
                  ) : null}
                  {show("email") ? <th>Email</th> : null}
                  {show("phone") ? <th>Phone</th> : null}
                  {show("status") ? <th>Status</th> : null}
                  {show("holdedId") ? <th>Holded ID</th> : null}
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((client) => {
                  const pending = pendingOrdersByClientId[client.id] ?? [];
                  return (
                    <tr key={client.id}>
                      {show("name") ? (
                        <td className={styles.nameCell}>
                          <Link
                            href={`/clients/${client.id}`}
                            className={styles.clientLink}
                          >
                            {displayClientName(client.name)}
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
                      {show("status") ? (
                        <td>
                          <ClientStatusCell orders={pending} />
                        </td>
                      ) : null}
                      {show("holdedId") ? (
                        <td>
                          {client.holdedId ? (
                            <a
                              className={styles.holdedIdLink}
                              href={`https://app.holded.com/contacts/${encodeURIComponent(client.holdedId)}`}
                              target="_blank"
                              rel="noreferrer"
                              title="Open in Holded"
                            >
                              {client.holdedId}
                            </a>
                          ) : (
                            <Muted>—</Muted>
                          )}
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
