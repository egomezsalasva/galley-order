import styles from "../orders.module.css";

export function ClientMessageLine({
  text,
  prominent = false,
}: {
  text: string;
  /** Match product-name size (used on unmatched rows). */
  prominent?: boolean;
}) {
  return (
    <div
      className={`${styles.lineRaw}${
        prominent ? ` ${styles.lineRawProminent}` : ""
      }`}
    >
      <svg
        className={styles.lineRawIcon}
        width={prominent ? 14 : 11}
        height={prominent ? 14 : 11}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
      <span>{text}</span>
    </div>
  );
}
