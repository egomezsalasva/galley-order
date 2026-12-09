"use client";

import { logoutAction } from "@/app/login/actions";
import styles from "./AppShell.module.css";

export function LogoutButton() {
  return (
    <form action={logoutAction} className={styles.logoutForm}>
      <button type="submit" className={styles.logoutButton}>
        Sign out
      </button>
    </form>
  );
}
