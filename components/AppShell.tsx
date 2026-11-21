import { Suspense } from "react";
import styles from "./AppShell.module.css";
import { SideNav, SideNavFallback } from "./SideNav";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <div className={styles.brand}>
          <span className={styles.brandName}>Galley</span>
          <span className={styles.brandTag}>Orders</span>
        </div>
        <Suspense fallback={<SideNavFallback />}>
          <SideNav />
        </Suspense>
      </aside>
      <main className={styles.main}>{children}</main>
    </div>
  );
}
