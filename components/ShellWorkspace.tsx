"use client";

import { useCallback, useState, type ReactNode } from "react";
import { AiChatPanel } from "./AiChatPanel";
import { ShellTopBar } from "./ShellBreadcrumbs";
import styles from "./AppShell.module.css";

export function ShellWorkspace({ children }: { children: ReactNode }) {
  const [chatOpen, setChatOpen] = useState(false);
  const closeChat = useCallback(() => setChatOpen(false), []);
  const toggleChat = useCallback(() => setChatOpen((open) => !open), []);

  return (
    <div className={styles.workspace}>
      <ShellTopBar chatOpen={chatOpen} onToggleChat={toggleChat} />
      <div className={styles.contentRow}>
        <main className={styles.main}>{children}</main>
        <AiChatPanel open={chatOpen} onClose={closeChat} />
      </div>
    </div>
  );
}
