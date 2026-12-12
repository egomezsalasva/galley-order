"use client";

import type { ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/ui";
import styles from "../orders.module.css";

export type OrderPhase = "sourcing" | "billing";

function parsePhase(value: string | null): OrderPhase {
  return value === "billing" ? "billing" : "sourcing";
}

export function OrderPhaseTabs({
  title,
  status,
  sourcing,
  billing,
}: {
  title: string;
  status?: ReactNode;
  sourcing: ReactNode;
  billing: ReactNode;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const phase = parsePhase(searchParams.get("phase"));

  function setPhase(next: OrderPhase) {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "sourcing") {
      params.delete("phase");
    } else {
      params.set("phase", next);
    }
    const query = params.toString();
    router.replace(query ? `?${query}` : "?", { scroll: false });
  }

  return (
    <>
      <div className={styles.detailStickyHeader}>
        <PageHeader
          title={title}
          actions={
            <div className={styles.phaseHeaderActions}>
              <div
                className={styles.phaseTabBar}
                role="tablist"
                aria-label="Order phase"
              >
                <button
                  type="button"
                  role="tab"
                  id="order-phase-sourcing"
                  aria-selected={phase === "sourcing"}
                  aria-controls="order-phase-sourcing-panel"
                  className={`${styles.phaseTab}${
                    phase === "sourcing" ? ` ${styles.phaseTabActive}` : ""
                  }`}
                  onClick={() => setPhase("sourcing")}
                >
                  Sourcing
                </button>
                <button
                  type="button"
                  role="tab"
                  id="order-phase-billing"
                  aria-selected={phase === "billing"}
                  aria-controls="order-phase-billing-panel"
                  className={`${styles.phaseTab}${
                    phase === "billing" ? ` ${styles.phaseTabActive}` : ""
                  }`}
                  onClick={() => setPhase("billing")}
                >
                  Invoices
                </button>
              </div>
              {status}
            </div>
          }
        />
      </div>

      <div className={styles.phaseTabs}>
        <div
          id="order-phase-sourcing-panel"
          role="tabpanel"
          aria-labelledby="order-phase-sourcing"
          hidden={phase !== "sourcing"}
          className={styles.phasePanel}
        >
          {sourcing}
        </div>
        <div
          id="order-phase-billing-panel"
          role="tabpanel"
          aria-labelledby="order-phase-billing"
          hidden={phase !== "billing"}
          className={styles.phasePanel}
        >
          {billing}
        </div>
      </div>
    </>
  );
}
