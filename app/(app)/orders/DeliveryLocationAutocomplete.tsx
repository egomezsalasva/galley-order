"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { DeliveryLocationSuggestion } from "@/lib/orders-store";
import styles from "./orders.module.css";

function normalize(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim();
}

export function DeliveryLocationAutocomplete({
  suggestions,
  preferClientId,
  name = "deliveryLocation",
  defaultValue = "",
  value,
  onChange,
  disabled,
  placeholder = "Optional — type or pick a past location",
}: {
  suggestions: DeliveryLocationSuggestion[];
  preferClientId?: string | null;
  name?: string;
  defaultValue?: string;
  value?: string;
  onChange?: (next: string) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  const listId = useId();
  const inputId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const controlled = value !== undefined;
  const [internal, setInternal] = useState(defaultValue);
  const query = controlled ? value : internal;
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);

  function setQuery(next: string) {
    if (!controlled) setInternal(next);
    onChange?.(next);
  }

  const filtered = useMemo(() => {
    const forClient = preferClientId
      ? suggestions.filter((row) => row.clientId === preferClientId)
      : [];
    const others = preferClientId
      ? suggestions.filter((row) => row.clientId !== preferClientId)
      : suggestions;
    const ranked = [...forClient, ...others].map((row) => row.location);
    const q = normalize(query);
    if (!q) return ranked.slice(0, 12);
    return ranked.filter((loc) => normalize(loc).includes(q)).slice(0, 12);
  }, [suggestions, preferClientId, query]);

  useEffect(() => {
    setHighlight(0);
  }, [query, preferClientId]);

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

  function pick(location: string) {
    setQuery(location);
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
      if (filtered.length > 0) setOpen(true);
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

  const showList = open && suggestions.length > 0;

  return (
    <div className={styles.autocomplete} ref={rootRef}>
      <input
        id={inputId}
        type="text"
        name={name}
        className={styles.fieldSelect}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          showList && filtered[highlight]
            ? `${listId}-option-${highlight}`
            : undefined
        }
        autoComplete="off"
        placeholder={placeholder}
        disabled={disabled}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => {
          if (suggestions.length > 0) setOpen(true);
        }}
        onKeyDown={onKeyDown}
      />

      {showList ? (
        <ul id={listId} className={styles.autocompleteList} role="listbox">
          {filtered.length === 0 ? (
            <li className={styles.autocompleteEmpty} role="presentation">
              No matches — keep typing a new location
            </li>
          ) : (
            filtered.map((location, index) => {
              const active = index === highlight;
              return (
                <li
                  key={`${location}-${index}`}
                  id={`${listId}-option-${index}`}
                  role="option"
                  aria-selected={query === location}
                  className={`${styles.autocompleteOption}${
                    active ? ` ${styles.autocompleteOptionActive}` : ""
                  }`}
                  onMouseEnter={() => setHighlight(index)}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    pick(location);
                  }}
                >
                  {location}
                </li>
              );
            })
          )}
        </ul>
      ) : null}
    </div>
  );
}
