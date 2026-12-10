import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import styles from "./AppShell.module.css";
import { BreadcrumbProvider } from "./breadcrumb-context";
import { LogoutButton } from "./LogoutButton";
import { ShellWorkspace } from "./ShellWorkspace";
import { SideNav, SideNavFallback } from "./SideNav";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <Link href="/" className={styles.brand}>
          <Image
            src="/galley-order-logo-white.png"
            alt="Galley Order"
            width={174}
            height={38}
            className={styles.brandLogo}
            priority
          />
        </Link>
        <Suspense fallback={<SideNavFallback />}>
          <SideNav />
        </Suspense>
        <LogoutButton />
      </aside>
      <BreadcrumbProvider>
        <ShellWorkspace>{children}</ShellWorkspace>
      </BreadcrumbProvider>
    </div>
  );
}
