"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { Client } from "@/lib/types";
import styles from "./orders.module.css";

function normalize(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim();
}

export function ClientAutocomplete({
  clients,
  disabled,
  onSelectedChange,
}: {
  clients: Client[];
  disabled?: boolean;
  onSelectedChange?: (client: Client | null) => void;
}) {
  const listId = useId();
  const inputId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Client | null>(null);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);

  useEffect(() => {
    inputRef.current?.setCustomValidity(
      selected ? "" : "Select a client from the list",
    );
  }, [selected]);

  const filtered = useMemo(() => {
    const q = normalize(query);
    if (!q) return clients.slice(0, 12);
    return clients.filter((c) => normalize(c.name).includes(q)).slice(0, 12);
  }, [clients, query]);

  useEffect(() => {
    setHighlight(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  function pick(client: Client) {
    setSelected(client);
    onSelectedChange?.(client);
    setQuery(client.name);
    setOpen(false);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      if (open) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }
      return;
    }

    if (!open && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      setOpen(true);
      return;
    }

    if (!open || filtered.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlight((i) => (i + 1) % filtered.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlight((i) => (i - 1 + filtered.length) % filtered.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      pick(filtered[highlight]!);
    }
  }

  const emptyLabel =
    clients.length === 0
      ? "No clients — dump from Holded first"
      : "Type to search clients";

  return (
    <div className={styles.autocomplete} ref={rootRef}>
      <input type="hidden" name="clientId" value={selected?.id ?? ""} />
      <input
        ref={inputRef}
        id={inputId}
        type="text"
        className={styles.fieldSelect}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          open && filtered[highlight]
            ? `${listId}-option-${filtered[highlight]!.id}`
            : undefined
        }
        autoComplete="off"
        placeholder={emptyLabel}
        disabled={disabled || clients.length === 0}
        value={query}
        required
        onChange={(event) => {
          const next = event.target.value;
          setQuery(next);
          if (selected && next !== selected.name) {
            setSelected(null);
            onSelectedChange?.(null);
          }
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />

      {open && clients.length > 0 ? (
        <ul id={listId} className={styles.autocompleteList} role="listbox">
          {filtered.length === 0 ? (
            <li className={styles.autocompleteEmpty} role="presentation">
              No matches
            </li>
          ) : (
            filtered.map((client, index) => {
              const active = index === highlight;
              const isSelected = selected?.id === client.id;
              return (
                <li
                  key={client.id}
                  id={`${listId}-option-${client.id}`}
                  role="option"
                  aria-selected={isSelected}
                  className={`${styles.autocompleteOption}${
                    active ? ` ${styles.autocompleteOptionActive}` : ""
                  }`}
                  onMouseEnter={() => setHighlight(index)}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    pick(client);
                  }}
                >
                  {client.name}
                </li>
              );
            })
          )}
        </ul>
      ) : null}
    </div>
  );
}
