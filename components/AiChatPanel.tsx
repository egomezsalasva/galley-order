"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./AppShell.module.css";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
};

export function AiChatPanel({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Hello Boss. Tell me your desires.",
    },
  ]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 220);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.scrollTo({
      top: listRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, open]);

  function send() {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    setMessages((prev) => [
      ...prev,
      {
        id: `u-${Date.now()}`,
        role: "user",
        text,
      },
      {
        id: `a-${Date.now()}`,
        role: "assistant",
        text: "AI replies are not wired up yet — this panel is ready for them.",
      },
    ]);
  }

  return (
    <aside
      className={`${styles.aiPanel}${open ? ` ${styles.aiPanelOpen}` : ""}`}
      role="complementary"
      aria-label="Hello Boss"
      aria-hidden={!open}
      inert={!open ? true : undefined}
    >
      <div className={styles.aiMessages} ref={listRef}>
        {messages.map((message) => (
          <div
            key={message.id}
            className={
              message.role === "user"
                ? styles.aiBubbleUser
                : styles.aiBubbleAssistant
            }
          >
            {message.text}
          </div>
        ))}
      </div>

      <form
        className={styles.aiComposer}
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <div className={styles.aiComposerBox}>
          <textarea
            ref={inputRef}
            className={styles.aiInput}
            rows={1}
            value={draft}
            placeholder="Ask anything…"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                send();
              }
            }}
          />
          <div className={styles.aiComposerActions}>
            <button
              type="button"
              className={styles.aiVoice}
              aria-label="Voice input"
              title="Voice input"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z" />
                <path d="M19 11a7 7 0 0 1-14 0" />
                <path d="M12 19v2" />
              </svg>
            </button>
            <button
              type="submit"
              className={styles.aiSend}
              disabled={!draft.trim()}
              aria-label="Send message"
              title="Send"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.25"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 19V5" />
                <path d="M5 12l7-7 7 7" />
              </svg>
            </button>
          </div>
        </div>
      </form>
    </aside>
  );
}

/** Stroke icon: lips, matching sidenav weight. */
export function AssistantIcon() {
  return (
    <svg
      className={styles.navIcon}
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {/* Rounder lip silhouette — fills the icon box */}
      <path d="M3.2 12c1.8-4.6 4.2-7.2 6.6-7.2 1.2 0 1.8.8 2.2 1.5.4-.7 1-1.5 2.2-1.5 2.4 0 4.8 2.6 6.6 7.2-1.8 4.6-4.2 7.2-8.8 7.2s-7-2.6-8.8-7.2z" />
      {/* Mouth crease */}
      <path d="M3.6 12h16.8" />
    </svg>
  );
}
