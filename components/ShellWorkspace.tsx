"use client";

import { Suspense, useCallback, useState, type ReactNode } from "react";
import { AiChatPanel, AssistantIcon } from "./AiChatPanel";
import { ShellTopBar } from "./ShellBreadcrumbs";
import styles from "./AppShell.module.css";

function ShellTopBarFallback({
  chatOpen,
  onToggleChat,
}: {
  chatOpen: boolean;
  onToggleChat: () => void;
}) {
  return (
    <div className={styles.topBar} aria-hidden>
      <div />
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

export function ShellWorkspace({
  children,
  onChatOpen,
  onChatClose,
}: {
  children: ReactNode;
  onChatOpen?: () => void;
  onChatClose?: () => void;
}) {
  const [chatOpen, setChatOpen] = useState(false);
  const closeChat = useCallback(() => {
    setChatOpen(false);
    onChatClose?.();
  }, [onChatClose]);
  const toggleChat = useCallback(() => {
    if (chatOpen) {
      onChatClose?.();
      setChatOpen(false);
      return;
    }
    onChatOpen?.();
    setChatOpen(true);
  }, [chatOpen, onChatOpen, onChatClose]);

  return (
    <div className={styles.workspace}>
      <Suspense
        fallback={
          <ShellTopBarFallback chatOpen={chatOpen} onToggleChat={toggleChat} />
        }
      >
        <ShellTopBar chatOpen={chatOpen} onToggleChat={toggleChat} />
      </Suspense>
      <div className={styles.contentRow}>
        <main className={styles.main}>{children}</main>
        <AiChatPanel open={chatOpen} onClose={closeChat} />
      </div>
    </div>
  );
}
