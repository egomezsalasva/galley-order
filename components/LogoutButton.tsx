"use client";

import { logoutAction } from "@/app/login/actions";
import styles from "./AppShell.module.css";

export function LogoutButton() {
  return (
    <form action={logoutAction} className={styles.logoutForm}>
      <button
        type="submit"
        className={styles.logoutButton}
        title="Sign out"
        aria-label="Sign out"
      >
        <svg
          className={styles.navIcon}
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
          <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
          <polyline points="8 7 3 12 8 17" />
          <line x1="3" y1="12" x2="15" y2="12" />
        </svg>
        <span className={styles.navLabel}>Sign out</span>
      </button>
    </form>
  );
}
