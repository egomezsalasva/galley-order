"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  DEFAULT_HOLDED_COUNTRY,
  HOLDED_COUNTRY_OPTIONS,
  findHoldedCountry,
  type HoldedCountryOption,
} from "@/lib/holded-countries";
import styles from "./suppliers.module.css";

function normalize(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim();
}

export function CountryAutocomplete({
  name = "country",
  defaultValue = DEFAULT_HOLDED_COUNTRY,
  disabled,
}: {
  name?: string;
  defaultValue?: string;
  disabled?: boolean;
}) {
  const listId = useId();
  const inputId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const initial = findHoldedCountry(defaultValue);
  const [query, setQuery] = useState(initial?.name ?? "");
  const [selected, setSelected] = useState<HoldedCountryOption | null>(initial);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);

  const filtered = useMemo(() => {
    const q = normalize(query);
    if (!q) return HOLDED_COUNTRY_OPTIONS.slice(0, 12);
    return HOLDED_COUNTRY_OPTIONS.filter(
      (option) =>
        normalize(option.name).includes(q) ||
        normalize(option.code).includes(q),
    ).slice(0, 12);
  }, [query]);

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

  function pick(option: HoldedCountryOption) {
    setSelected(option);
    setQuery(option.name);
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

  return (
    <div className={styles.autocomplete} ref={rootRef}>
      <input type="hidden" name={name} value={selected?.value ?? ""} />
      <input
        id={inputId}
        type="text"
        className={styles.fieldInput}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          open && filtered[highlight]
            ? `${listId}-option-${filtered[highlight]!.value}`
            : undefined
        }
        autoComplete="off"
        placeholder="Type to search countries"
        disabled={disabled}
        value={query}
        onChange={(event) => {
          const next = event.target.value;
          setQuery(next);
          if (selected && next !== selected.name) {
            setSelected(null);
          }
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          if (selected) {
            setQuery(selected.name);
            return;
          }
          const match = findHoldedCountry(query);
          if (match) {
            pick(match);
            return;
          }
          const fallback = findHoldedCountry(DEFAULT_HOLDED_COUNTRY);
          if (fallback) {
            setSelected(fallback);
            setQuery(fallback.name);
          }
        }}
        onKeyDown={onKeyDown}
      />

      {open ? (
        <ul id={listId} className={styles.autocompleteList} role="listbox">
          {filtered.length === 0 ? (
            <li className={styles.autocompleteEmpty} role="presentation">
              No matches
            </li>
          ) : (
            filtered.map((option, index) => {
              const active = index === highlight;
              const isSelected = selected?.value === option.value;
              return (
                <li
                  key={option.value}
                  id={`${listId}-option-${option.value}`}
                  role="option"
                  aria-selected={isSelected}
                  className={`${styles.autocompleteOption}${
                    active ? ` ${styles.autocompleteOptionActive}` : ""
                  }`}
                  onMouseEnter={() => setHighlight(index)}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    pick(option);
                  }}
                >
                  {option.name}
                </li>
              );
            })
          )}
        </ul>
      ) : null}
    </div>
  );
}
