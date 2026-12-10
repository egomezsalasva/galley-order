"use client";

import { usePathname } from "next/navigation";
import { Breadcrumbs } from "./Breadcrumbs";
import { useShellBreadcrumbs } from "./breadcrumb-context";
import styles from "./AppShell.module.css";

export function ShellBreadcrumbs() {
  const pathname = usePathname() || "/";
  const items = useShellBreadcrumbs(pathname);

  return (
    <div className={styles.topBar}>
      <Breadcrumbs items={items} tone="onDark" />
    </div>
  );
}
