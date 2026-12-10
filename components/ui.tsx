import Link from "next/link";
import styles from "./ui.module.css";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <header className={styles.pageHeader}>
      <div className={styles.pageHeaderRow}>
        <div>
          <h1>{title}</h1>
          {description ? <p>{description}</p> : null}
        </div>
        {actions ? (
          <div className={styles.pageHeaderActions}>{actions}</div>
        ) : null}
      </div>
    </header>
  );
}

export function Button({
  children,
  variant = "default",
  type = "submit",
  disabled,
  onClick,
  "aria-label": ariaLabel,
  icon,
}: {
  children: React.ReactNode;
  variant?: "default" | "danger";
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  onClick?: () => void;
  "aria-label"?: string;
  icon?: boolean;
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel}
      title={ariaLabel}
      className={`${styles.btn} ${variant === "danger" ? styles.btnDanger : ""}${
        icon ? ` ${styles.btnIcon}` : ""
      }`}
    >
      {children}
    </button>
  );
}

export function DeleteIconButton({ label = "Remove" }: { label?: string }) {
  return (
    <Button variant="danger" icon aria-label={label}>
      <svg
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
        <path d="M3 6h18" />
        <path d="M8 6V4h8v2" />
        <path d="M19 6l-1 14H6L5 6" />
        <path d="M10 11v6" />
        <path d="M14 11v6" />
      </svg>
    </Button>
  );
}

export function EditIconButton({
  label = "Edit",
  onClick,
}: {
  label?: string;
  onClick?: () => void;
}) {
  return (
    <Button type="button" icon aria-label={label} onClick={onClick}>
      <svg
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
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
    </Button>
  );
}

export function StatCard({
  label,
  value,
  href,
  tone = "neutral",
  hint,
}: {
  label: string;
  value: string | number;
  href?: string;
  tone?: "ok" | "warn" | "danger" | "neutral";
  hint?: string;
}) {
  const toneClass =
    tone === "ok"
      ? styles.statOk
      : tone === "warn"
        ? styles.statWarn
        : tone === "danger"
          ? styles.statDanger
          : "";

  const body = (
    <>
      <div className={styles.statLabel}>{label}</div>
      <div className={`${styles.statValue} ${toneClass}`}>{value}</div>
      {hint ? <div className={styles.statHint}>{hint}</div> : null}
    </>
  );

  if (href) {
    return (
      <Link href={href} className={`${styles.stat} ${styles.statLink}`}>
        {body}
      </Link>
    );
  }

  return <div className={styles.stat}>{body}</div>;
}

export function StatGrid({ children }: { children: React.ReactNode }) {
  return <div className={styles.cardGrid}>{children}</div>;
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className={styles.sectionTitle}>{children}</h2>;
}

export function DataTable({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={
        className ? `${styles.tableWrap} ${className}` : styles.tableWrap
      }
    >
      <table className={styles.table}>{children}</table>
    </div>
  );
}

export function Badge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "ok" | "warn" | "danger" | "neutral" | "accent";
}) {
  const toneClass =
    tone === "ok"
      ? styles.badgeOk
      : tone === "warn"
        ? styles.badgeWarn
        : tone === "danger"
          ? styles.badgeDanger
          : tone === "accent"
            ? styles.badgeAccent
            : styles.badgeNeutral;

  return <span className={`${styles.badge} ${toneClass}`}>{children}</span>;
}

export function Mono({ children }: { children: React.ReactNode }) {
  return <span className={styles.mono}>{children}</span>;
}

export function Muted({ children }: { children: React.ReactNode }) {
  return <span className={styles.muted}>{children}</span>;
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return <div className={styles.empty}>{children}</div>;
}
