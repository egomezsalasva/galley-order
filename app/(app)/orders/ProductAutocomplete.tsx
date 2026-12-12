"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import styles from "./orders.module.css";

function normalize(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim();
}

export type ProductOption = {
  id: string;
  name: string;
  description?: string | null;
};

export function ProductAutocomplete({
  products,
  value,
  onChange,
  disabled,
  inputClassName,
  emptyLabel = "Type to search products",
  embedList = false,
}: {
  products: ProductOption[];
  value: string;
  onChange: (productId: string) => void;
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
  const selected = products.find((row) => row.id === value) ?? null;
  const [query, setQuery] = useState(selected?.name ?? "");
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);

  useEffect(() => {
    const next = products.find((row) => row.id === value) ?? null;
    setQuery(next?.name ?? "");
  }, [value, products]);

  useEffect(() => {
    inputRef.current?.setCustomValidity(
      selected ? "" : "Select a product from the list",
    );
  }, [selected]);

  const filtered = useMemo(() => {
    const q = normalize(query);
    if (!q) return products.slice(0, 12);
    return products
      .filter((row) => {
        const name = normalize(row.name);
        const description = normalize(row.description ?? "");
        return name.includes(q) || description.includes(q);
      })
      .slice(0, 12);
  }, [products, query]);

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

  function pick(product: ProductOption) {
    onChange(product.id);
    setQuery(product.name);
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
    products.length === 0 ? "No products available" : emptyLabel;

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
        disabled={disabled || products.length === 0}
        value={query}
        required
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />

      {open && products.length > 0 ? (
        <ul id={listId} className={styles.autocompleteList} role="listbox">
          {filtered.length === 0 ? (
            <li className={styles.autocompleteEmpty} role="presentation">
              No matches
            </li>
          ) : (
            filtered.map((product, index) => {
              const active = index === highlight;
              const isSelected = selected?.id === product.id;
              return (
                <li
                  key={product.id}
                  id={`${listId}-option-${product.id}`}
                  role="option"
                  aria-selected={isSelected}
                  className={`${styles.autocompleteOption}${
                    active ? ` ${styles.autocompleteOptionActive}` : ""
                  }`}
                  onMouseEnter={() => setHighlight(index)}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    pick(product);
                  }}
                >
                  <span className={styles.autocompleteOptionTitle}>
                    {product.name}
                  </span>
                  {product.description?.trim() ? (
                    <span className={styles.autocompleteOptionMeta}>
                      {product.description.trim()}
                    </span>
                  ) : null}
                </li>
              );
            })
          )}
        </ul>
      ) : null}
    </div>
  );
}
