"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import styles from "./orders.module.css";

function normalize(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim();
}

export type SupplierOption = {
  id: string;
  name: string;
};

export function SupplierAutocomplete({
  suppliers,
  value,
  onChange,
  disabled,
  inputClassName,
  emptyLabel = "Type to search suppliers",
  embedList = false,
}: {
  suppliers: SupplierOption[];
  value: string;
  onChange: (supplierId: string) => void;
  disabled?: boolean;
  inputClassName?: string;
  emptyLabel?: string;
  /** Render results in-flow (for modals that would clip overlays). */
  embedList?: boolean;
}) {
  const listId = useId();
  const inputId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const selected = suppliers.find((row) => row.id === value) ?? null;
  const [query, setQuery] = useState(selected?.name ?? "");
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);

  useEffect(() => {
    const next = suppliers.find((row) => row.id === value) ?? null;
    setQuery(next?.name ?? "");
  }, [value, suppliers]);

  useEffect(() => {
    inputRef.current?.setCustomValidity(
      selected ? "" : "Select a supplier from the list",
    );
  }, [selected]);

  const filtered = useMemo(() => {
    const q = normalize(query);
    if (!q) return suppliers.slice(0, 12);
    return suppliers
      .filter((row) => normalize(row.name).includes(q))
      .slice(0, 12);
  }, [suppliers, query]);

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

  function pick(supplier: SupplierOption) {
    onChange(supplier.id);
    setQuery(supplier.name);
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

  const placeholder =
    suppliers.length === 0 ? "No suppliers available" : emptyLabel;

  return (
    <div
      className={`${styles.autocomplete}${
        embedList ? ` ${styles.autocompleteEmbed}` : ""
      }`}
      ref={rootRef}
    >
      <input
        ref={inputRef}
        id={inputId}
        type="text"
        className={inputClassName ?? styles.fieldSelect}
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
        placeholder={placeholder}
        disabled={disabled || suppliers.length === 0}
        value={query}
        required
        onChange={(event) => {
          const next = event.target.value;
          setQuery(next);
          if (selected && next !== selected.name) {
            // Keep previous id until a new pick; validity fails if cleared.
          }
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />

      {open && suppliers.length > 0 ? (
        <ul id={listId} className={styles.autocompleteList} role="listbox">
          {filtered.length === 0 ? (
            <li className={styles.autocompleteEmpty} role="presentation">
              No matches
            </li>
          ) : (
            filtered.map((supplier, index) => {
              const active = index === highlight;
              const isSelected = selected?.id === supplier.id;
              return (
                <li
                  key={supplier.id}
                  id={`${listId}-option-${supplier.id}`}
                  role="option"
                  aria-selected={isSelected}
                  className={`${styles.autocompleteOption}${
                    active ? ` ${styles.autocompleteOptionActive}` : ""
                  }`}
                  onMouseEnter={() => setHighlight(index)}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    pick(supplier);
                  }}
                >
                  {supplier.name}
                </li>
              );
            })
          )}
        </ul>
      ) : null}
    </div>
  );
}
