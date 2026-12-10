"use client";

import { usePathname } from "next/navigation";
import { AssistantIcon } from "./AiChatPanel";
import { Breadcrumbs } from "./Breadcrumbs";
import { useShellBreadcrumbs } from "./breadcrumb-context";
import styles from "./AppShell.module.css";

export function ShellTopBar({
  chatOpen,
  onToggleChat,
}: {
  chatOpen: boolean;
  onToggleChat: () => void;
}) {
  const pathname = usePathname() || "/";
  const items = useShellBreadcrumbs(pathname);

  return (
    <div className={styles.topBar}>
      <Breadcrumbs items={items} tone="onDark" />
      <button
        type="button"
        className={`${styles.aiTrigger}${chatOpen ? ` ${styles.aiTriggerActive}` : ""}`}
        aria-label={chatOpen ? "Close AI assistant" : "Open AI assistant"}
        aria-pressed={chatOpen}
        onClick={onToggleChat}
      >
        <AssistantIcon />
      </button>
    </div>
  );
}
