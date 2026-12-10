"use client";

import { useState, type ReactNode } from "react";
import styles from "./clients.module.css";

/** Identity + billing panels with separate open state (never exclusive). */
export function ClientDetailAccordions({
  identity,
  billing,
}: {
  identity: ReactNode;
  billing: ReactNode;
}) {
  const [identityOpen, setIdentityOpen] = useState(true);
  const [billingOpen, setBillingOpen] = useState(true);

  return (
    <div className={styles.cardGrid}>
      <section
        className={`${styles.card} ${
          identityOpen ? styles.cardOpen : styles.cardCollapsed
        }`}
      >
        <header className={styles.cardHeader}>
          <button
            type="button"
            className={styles.cardToggle}
            aria-expanded={identityOpen}
            onClick={() => setIdentityOpen((open) => !open)}
          >
            <span className={styles.cardHeaderMain}>
              <h2 className={styles.cardTitle}>Identity</h2>
            </span>
            <Chevron />
          </button>
        </header>
        {identityOpen ? (
          <div className={styles.cardBody}>{identity}</div>
        ) : null}
      </section>

      <section
        className={`${styles.card} ${
          billingOpen ? styles.cardOpen : styles.cardCollapsed
        }`}
      >
        <header className={styles.cardHeader}>
          <button
            type="button"
            className={styles.cardToggle}
            aria-expanded={billingOpen}
            onClick={() => setBillingOpen((open) => !open)}
          >
            <span className={styles.cardHeaderMain}>
              <h2 className={styles.cardTitle}>Billing address</h2>
            </span>
            <Chevron />
          </button>
        </header>
        {billingOpen ? <div className={styles.cardBody}>{billing}</div> : null}
      </section>
    </div>
  );
}

function Chevron() {
  return (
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
  );
}
