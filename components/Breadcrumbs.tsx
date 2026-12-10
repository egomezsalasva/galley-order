import Link from "next/link";
import styles from "./ui.module.css";

export type BreadcrumbItem = {
  label: string;
  href?: string;
};

export function Breadcrumbs({
  items,
  tone = "default",
}: {
  items: BreadcrumbItem[];
  tone?: "default" | "onDark";
}) {
  if (items.length === 0) return null;

  return (
    <nav
      className={`${styles.breadcrumbs} ${
        tone === "onDark" ? styles.breadcrumbsOnDark : ""
      }`}
      aria-label="Breadcrumb"
    >
      <ol className={styles.breadcrumbList}>
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <li
              key={`${item.label}-${index}`}
              className={styles.breadcrumbItem}
            >
              {index > 0 ? (
                <span className={styles.breadcrumbSep} aria-hidden="true">
                  /
                </span>
              ) : null}
              {item.href && !isLast ? (
                <Link href={item.href} className={styles.breadcrumbLink}>
                  {item.label}
                </Link>
              ) : (
                <span
                  className={styles.breadcrumbCurrent}
                  aria-current={isLast ? "page" : undefined}
                >
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
