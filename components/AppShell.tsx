"use client";

import Image from "next/image";
import Link from "next/link";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import styles from "./AppShell.module.css";
import { BreadcrumbProvider } from "./breadcrumb-context";
import { GalleyMark } from "./GalleyMark";
import { LogoutButton } from "./LogoutButton";
import { ShellWorkspace } from "./ShellWorkspace";
import { SideNav, SideNavFallback } from "./SideNav";

const SIDEBAR_COLLAPSED_KEY = "galley-orders.sidebar.collapsed";

function persistCollapsed(next: boolean) {
  try {
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
  } catch {
    /* ignore */
  }
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const restoreExpandedAfterChatRef = useRef(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1") {
        setCollapsed(true);
      }
    } catch {
      /* ignore */
    }
  }, []);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      persistCollapsed(next);
      return next;
    });
  }

  const handleChatOpen = useCallback(() => {
    setCollapsed((prev) => {
      restoreExpandedAfterChatRef.current = !prev;
      if (prev) return prev;
      persistCollapsed(true);
      return true;
    });
  }, []);

  const handleChatClose = useCallback(() => {
    if (!restoreExpandedAfterChatRef.current) return;
    restoreExpandedAfterChatRef.current = false;
    setCollapsed(false);
    persistCollapsed(false);
  }, []);

  return (
    <div
      className={`${styles.shell} ${collapsed ? styles.shellCollapsed : ""}`}
    >
      <aside
        className={`${styles.sidebar} ${collapsed ? styles.sidebarCollapsed : ""}`}
      >
        <Link
          href="/"
          className={styles.brand}
          title={collapsed ? "Galley Order" : undefined}
        >
          <Image
            src="/galley-order-logo-white.png"
            alt="Galley Order"
            width={174}
            height={38}
            className={styles.brandLogo}
            priority
          />
          <GalleyMark className={styles.brandMark} />
        </Link>
        <Suspense fallback={<SideNavFallback />}>
          <SideNav />
        </Suspense>
        <div className={styles.sidebarFooter}>
          <button
            type="button"
            className={styles.collapseButton}
            onClick={toggleCollapsed}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand" : "Collapse"}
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
              {collapsed ? (
                <>
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <path d="M9 3v18" />
                  <polyline points="14 9 17 12 14 15" />
                </>
              ) : (
                <>
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <path d="M9 3v18" />
                  <polyline points="15 9 12 12 15 15" />
                </>
              )}
            </svg>
            <span className={styles.collapseLabel}>Collapse</span>
          </button>
          <LogoutButton />
        </div>
      </aside>
      <BreadcrumbProvider>
        <ShellWorkspace
          onChatOpen={handleChatOpen}
          onChatClose={handleChatClose}
        >
          {children}
        </ShellWorkspace>
      </BreadcrumbProvider>
    </div>
  );
}
