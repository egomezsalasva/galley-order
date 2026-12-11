"use client";

import { useId, useState, type ReactNode } from "react";
import styles from "./suppliers.module.css";

/** One independent collapsible card — state is never shared across instances. */
export function CollapsiblePanel({
  title,
  children,
  defaultOpen = false,
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();

  return (
    <section
      className={`${styles.card} ${
        open ? styles.cardOpen : styles.cardCollapsed
      }`}
      data-panel={title}
    >
      <header className={styles.cardHeader}>
        <button
          type="button"
          className={styles.cardToggle}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
        >
          <span className={styles.cardHeaderMain}>
            <h2 className={styles.cardTitle}>{title}</h2>
          </span>
          <svg
            className={styles.cardChevron}
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
      </header>
      <div
        className={styles.cardCollapse}
        id={panelId}
        aria-hidden={!open}
        inert={!open ? true : undefined}
      >
        <div className={styles.cardCollapseInner}>
          <div className={styles.cardBody}>{children}</div>
        </div>
      </div>
    </section>
  );
}
