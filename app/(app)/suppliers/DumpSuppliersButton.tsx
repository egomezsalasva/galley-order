"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import toolbar from "@/components/list-table.module.css";
import { dumpSuppliersFromHolded } from "./actions";
import styles from "./suppliers.module.css";

function HoldedMark({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 459.1 403.5"
      fill="none"
      aria-hidden="true"
    >
      <path
        fill="#FD454D"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M139.5 0c-3 0-5.9 1.1-8.3 3-5.6 4.6-6.4 12.8-1.7 18.4l205.3 242.8c.6.7 1.3 1.3 2 1.9 6.3 5.1 15.6 4.2 20.8-2L454 152.9c6.8-8.1 6.7-19.7-.1-27.7L352.6 7.8C348.5 2.9 342.3.1 335.9 0H139.5zM74.4 41.3L5.2 121.6c-6.9 8-6.9 19.7-.1 27.8l213.8 248.5c.6.7 1.2 1.3 1.8 1.8 6.2 5.1 13.7 5.2 18.9-.9l73.7-84.3c4.6-5.4 4.6-13.2 0-18.5L96.8 41.3c-.5-.6-1.1-1.2-1.8-1.8-2.7-2.3-6.1-3.4-9.4-3.4-4.2.1-8.4 1.8-11.2 5.2z"
      />
    </svg>
  );
}

export function DumpSuppliersButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const label = pending
    ? "Syncing…"
    : error
      ? "Sync failed"
      : status
        ? status
        : "Sync Holded";
  const expanded = Boolean(pending || error || status);

  return (
    <div className={styles.syncHoldedWrap}>
      <button
        type="button"
        className={`${toolbar.columnsButton} ${styles.expandActionButton}${
          expanded ? ` ${styles.expandActionButtonOpen}` : ""
        }`}
        aria-label={pending ? "Syncing Holded…" : "Sync Holded"}
        title={error ?? (pending ? "Syncing Holded…" : "Sync Holded")}
        disabled={pending}
        aria-busy={pending}
        onClick={() => {
          setError(null);
          setStatus(null);
          startTransition(async () => {
            try {
              const result = await dumpSuppliersFromHolded();
              if (!result.ok) {
                setError(result.error);
                return;
              }
              setStatus(
                result.removed > 0
                  ? `Synced · removed ${result.removed}`
                  : `Synced · ${result.synced}`,
              );
              router.refresh();
            } catch (err) {
              const message =
                err instanceof Error
                  ? err.message
                  : "Failed to sync suppliers from Holded";
              setError(message);
            }
          });
        }}
      >
        <HoldedMark />
        <span className={styles.expandActionLabel}>
          <span className={styles.expandActionLabelInner}>{label}</span>
        </span>
      </button>
      {error ? <p className={styles.syncHoldedError}>{error}</p> : null}
    </div>
  );
}
