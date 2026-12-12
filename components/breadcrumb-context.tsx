"use client";

import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { BreadcrumbItem } from "./Breadcrumbs";

type BreadcrumbContextValue = {
  leafLabel: string | null;
  setLeafLabel: (label: string | null) => void;
};

const BreadcrumbContext = createContext<BreadcrumbContextValue | null>(null);

export function BreadcrumbProvider({ children }: { children: ReactNode }) {
  const [leafLabel, setLeafLabel] = useState<string | null>(null);
  const value = useMemo(() => ({ leafLabel, setLeafLabel }), [leafLabel]);
  return (
    <BreadcrumbContext.Provider value={value}>
      {children}
    </BreadcrumbContext.Provider>
  );
}

/** Sets the current page leaf label for the shell breadcrumb (detail pages). */
export function BreadcrumbLeaf({ label }: { label: string }) {
  const ctx = useContext(BreadcrumbContext);
  useLayoutEffect(() => {
    if (!ctx) return;
    ctx.setLeafLabel(label);
    return () => ctx.setLeafLabel(null);
  }, [ctx, label]);
  return null;
}

const SECTION_LABELS: Record<string, string> = {
  orders: "Orders",
  products: "Products",
  categories: "Categories",
  clients: "Clients",
  suppliers: "Suppliers",
  invoices: "Invoices",
  providers: "Suppliers",
};

export function useShellBreadcrumbs(pathname: string): BreadcrumbItem[] {
  const ctx = useContext(BreadcrumbContext);
  const leafLabel = ctx?.leafLabel ?? null;

  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 0) {
    return [];
  }

  const section = parts[0];
  const sectionLabel = SECTION_LABELS[section] ?? section;
  const items: BreadcrumbItem[] = [
    {
      label: sectionLabel,
      href: parts.length > 1 ? `/${section}` : undefined,
    },
  ];

  if (parts.length > 1) {
    items.push({
      label: leafLabel?.trim() || parts[parts.length - 1],
    });
  }

  return items;
}
