"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ReactMarkdown from "react-markdown";
import type { PendingAction } from "@/lib/ai-action-tools";
import type { AiEntityLink } from "@/lib/ai-entity-links";
import {
  AI_MODELS,
  DEFAULT_AI_MODEL,
  getAiModel,
  type AiModelId,
} from "@/lib/ai-models";
import styles from "./AppShell.module.css";

const TTS_STORAGE_KEY = "galley-orders.ai.tts";
const ORDER_ID_RE = /\bGO-\d{4}-\d{4}\b/g;

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  pendingActions?: PendingAction[];
  links?: AiEntityLink[];
};

function fallbackOrderLinks(text: string): AiEntityLink[] {
  const matches = text.match(ORDER_ID_RE);
  if (!matches?.length) return [];
  return [...new Set(matches)].map((orderId) => ({
    kind: "order" as const,
    id: orderId,
    label: `Open ${orderId}`,
    href: `/orders/${orderId}`,
  }));
}

function entityLinkClass(kind: AiEntityLink["kind"]): string {
  switch (kind) {
    case "client":
      return styles.aiEntityLinkClient;
    case "invoice":
      return styles.aiEntityLinkInvoice;
    case "product":
      return styles.aiEntityLinkProduct;
    case "supplier":
      return styles.aiEntityLinkSupplier;
    case "filter":
      return styles.aiEntityLinkFilter;
    default:
      return styles.aiEntityLinkOrder;
  }
}

export function AiChatPanel({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const speakGenRef = useRef(0);
  const ttsEnabledRef = useRef(false);
  const [draft, setDraft] = useState("");
  const [model, setModel] = useState<AiModelId>(DEFAULT_AI_MODEL);
  const [modelModalOpen, setModelModalOpen] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [ttsHydrated, setTtsHydrated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Hello Boss. Tell me your desires.",
    },
  ]);

  useEffect(() => {
    setPortalReady(true);
    try {
      const stored = window.localStorage.getItem(TTS_STORAGE_KEY);
      const enabled = stored === "1";
      setTtsEnabled(enabled);
      ttsEnabledRef.current = enabled;
    } catch {
      /* ignore */
    }
    setTtsHydrated(true);
  }, []);

  useEffect(() => {
    if (!ttsHydrated) return;
    ttsEnabledRef.current = ttsEnabled;
    try {
      window.localStorage.setItem(TTS_STORAGE_KEY, ttsEnabled ? "1" : "0");
    } catch {
      /* ignore */
    }
    if (!ttsEnabled) stopSpeech();
  }, [ttsEnabled, ttsHydrated]);

  function stopSpeech() {
    speakGenRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute("src");
      audioRef.current.load();
      audioRef.current = null;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }

  async function speakText(text: string) {
    if (!ttsEnabledRef.current) return;
    const cleaned = text.trim();
    if (!cleaned || cleaned === "…" || cleaned.startsWith("Error:")) return;

    stopSpeech();
    const gen = speakGenRef.current;

    try {
      const response = await fetch("/api/ai/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: cleaned.slice(0, 4000) }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(payload?.error || `TTS failed (${response.status})`);
      }
      if (gen !== speakGenRef.current || !ttsEnabledRef.current) return;

      const blob = await response.blob();
      if (gen !== speakGenRef.current || !ttsEnabledRef.current) return;

      const url = URL.createObjectURL(blob);
      objectUrlRef.current = url;
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.addEventListener("ended", () => {
        if (objectUrlRef.current === url) {
          URL.revokeObjectURL(url);
          objectUrlRef.current = null;
          audioRef.current = null;
        }
      });
      await audio.play();
    } catch {
      /* TTS is best-effort; keep chat usable */
    }
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (modelModalOpen) {
        setModelModalOpen(false);
        return;
      }
      onClose();
    };
    window.addEventListener("keydown", onKey);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 220);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
    };
  }, [open, onClose, modelModalOpen]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.scrollTo({
      top: listRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, open]);

  async function send() {
    const text = draft.trim();
    if (!text || busy) return;

    const userMessage: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text,
    };
    const pendingId = `a-pending-${Date.now()}`;
    setDraft("");
    setBusy(true);
    setMessages((prev) => [
      ...prev,
      userMessage,
      { id: pendingId, role: "assistant", text: "…" },
    ]);

    try {
      const history = [...messages, userMessage]
        .filter((m) => m.id !== "welcome")
        .map((m) => ({ role: m.role, content: m.text }));

      const response = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history, model }),
      });
      const payload = (await response.json()) as {
        reply?: string;
        pendingActions?: PendingAction[];
        links?: AiEntityLink[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error || `Request failed (${response.status})`);
      }

      const reply = payload.reply?.trim() || "Done.";
      const links = payload.links?.length
        ? payload.links
        : fallbackOrderLinks(reply);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === pendingId
            ? {
                id: pendingId,
                role: "assistant",
                text: reply,
                pendingActions: payload.pendingActions?.length
                  ? payload.pendingActions
                  : undefined,
                links: links.length ? links : undefined,
              }
            : m,
        ),
      );
      void speakText(reply);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Something went wrong";
      setMessages((prev) =>
        prev.map((m) =>
          m.id === pendingId
            ? { id: pendingId, role: "assistant", text: `Error: ${message}` }
            : m,
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  async function decideAction(
    messageId: string,
    action: PendingAction,
    decision: "accept" | "decline",
  ) {
    if (actionBusyId) return;
    setActionBusyId(action.id);
    try {
      const response = await fetch("/api/ai/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, decision }),
      });
      const payload = (await response.json()) as {
        message?: string;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(payload.error || `Action failed (${response.status})`);
      }

      const resultText =
        payload.message || (decision === "accept" ? "Done." : "Cancelled.");
      setMessages((prev) => {
        const cleared = prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                pendingActions: m.pendingActions?.filter(
                  (a) => a.id !== action.id,
                ),
              }
            : m,
        );
        return [
          ...cleared,
          {
            id: `a-result-${Date.now()}`,
            role: "assistant",
            text: resultText,
          },
        ];
      });
      void speakText(resultText);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Action failed";
      setMessages((prev) => [
        ...prev,
        {
          id: `a-err-${Date.now()}`,
          role: "assistant",
          text: `Error: ${message}`,
        },
      ]);
    } finally {
      setActionBusyId(null);
    }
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
        {messages.map((message) => {
          const links =
            message.role === "assistant"
              ? (message.links ?? fallbackOrderLinks(message.text))
              : [];
          return (
            <div key={message.id} className={styles.aiMessageBlock}>
              <div
                className={
                  message.role === "user"
                    ? styles.aiBubbleUser
                    : styles.aiBubbleAssistant
                }
              >
                {message.role === "assistant" ? (
                  <div className={styles.aiMarkdown}>
                    <ReactMarkdown>{message.text}</ReactMarkdown>
                  </div>
                ) : (
                  message.text
                )}
              </div>
              {links.length > 0 ? (
                <div className={styles.aiOrderLinks}>
                  {links.map((link) => (
                    <Link
                      key={`${link.kind}:${link.id}`}
                      href={link.href}
                      className={`${styles.aiOrderLink} ${entityLinkClass(
                        link.kind,
                      )}`}
                    >
                      {link.label}
                    </Link>
                  ))}
                </div>
              ) : null}
              {message.pendingActions?.map((action) => (
                <div
                  key={action.id}
                  className={`${styles.aiConsent} ${
                    action.affectsHolded
                      ? styles.aiConsentHolded
                      : styles.aiConsentDanger
                  }`}
                >
                  <p className={styles.aiConsentEyebrow}>
                    {action.affectsHolded
                      ? "Holded warning — confirmation required"
                      : "Warning — confirmation required"}
                  </p>
                  <p className={styles.aiConsentSummary}>{action.summary}</p>
                  {action.affectsHolded ? (
                    <p className={styles.aiConsentHoldedNote}>
                      This changes Holded permanently (not only Galley Order).
                      Documents already in Holded may keep the old name for
                      display, but the contact itself will be removed.
                    </p>
                  ) : null}
                  <div className={styles.aiConsentActions}>
                    <button
                      type="button"
                      className={styles.aiConsentDecline}
                      disabled={actionBusyId === action.id}
                      onClick={() =>
                        decideAction(message.id, action, "decline")
                      }
                    >
                      Decline
                    </button>
                    <button
                      type="button"
                      className={styles.aiConsentAccept}
                      disabled={actionBusyId === action.id}
                      onClick={() => decideAction(message.id, action, "accept")}
                    >
                      {actionBusyId === action.id ? "Working…" : "Accept"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>

      <form
        className={styles.aiComposer}
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <div className={styles.aiComposerBox}>
          <textarea
            ref={inputRef}
            className={styles.aiInput}
            rows={2}
            value={draft}
            placeholder="Ask anything…"
            disabled={busy}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void send();
              }
            }}
          />
          <div className={styles.aiComposerActions}>
            <button
              type="button"
              className={styles.aiModelSelect}
              disabled={busy}
              aria-haspopup="dialog"
              aria-expanded={modelModalOpen}
              onClick={() => setModelModalOpen(true)}
            >
              {getAiModel(model).label}
            </button>
            <div className={styles.aiComposerActionsEnd}>
              <button
                type="button"
                className={`${styles.aiTts}${ttsEnabled ? ` ${styles.aiTtsActive}` : ""}`}
                aria-label={
                  ttsEnabled
                    ? "Turn off spoken replies"
                    : "Turn on spoken replies"
                }
                aria-pressed={ttsEnabled}
                title={ttsEnabled ? "Spoken replies on" : "Spoken replies off"}
                disabled={busy}
                onClick={() => setTtsEnabled((value) => !value)}
              >
                <AssistantIcon />
              </button>
              <button
                type="button"
                className={styles.aiVoice}
                aria-label="Voice input"
                title="Voice input"
                disabled={busy}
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
                disabled={busy || !draft.trim()}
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
        </div>
      </form>

      {portalReady && modelModalOpen
        ? createPortal(
            <div className={styles.aiModelModalRoot}>
              <button
                type="button"
                className={styles.aiModelModalBackdrop}
                aria-label="Close model picker"
                onClick={() => setModelModalOpen(false)}
              />
              <div
                className={styles.aiModelModal}
                role="dialog"
                aria-modal="true"
                aria-labelledby="ai-model-modal-title"
              >
                <div className={styles.aiModelModalHeader}>
                  <h2
                    id="ai-model-modal-title"
                    className={styles.aiModelModalTitle}
                  >
                    Choose model
                  </h2>
                  <button
                    type="button"
                    className={styles.aiModelModalClose}
                    aria-label="Close"
                    onClick={() => setModelModalOpen(false)}
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                </div>
                <p className={styles.aiModelModalLead}>
                  Cheaper models are fine for most ops questions. Pick a
                  stronger one when the answer needs more care.
                </p>
                <ul className={styles.aiModelList}>
                  {AI_MODELS.map((entry) => {
                    const selected = entry.id === model;
                    return (
                      <li key={entry.id}>
                        <button
                          type="button"
                          className={`${styles.aiModelOption}${
                            selected ? ` ${styles.aiModelOptionSelected}` : ""
                          }`}
                          onClick={() => {
                            setModel(entry.id);
                            setModelModalOpen(false);
                          }}
                        >
                          <span className={styles.aiModelOptionTop}>
                            <span className={styles.aiModelOptionName}>
                              {entry.label}
                              {entry.id === DEFAULT_AI_MODEL ? (
                                <span className={styles.aiModelDefault}>
                                  Default
                                </span>
                              ) : null}
                            </span>
                            <span
                              className={`${styles.aiModelCost} ${
                                entry.cost === "low"
                                  ? styles.aiModelCostLow
                                  : entry.cost === "mid"
                                    ? styles.aiModelCostMid
                                    : styles.aiModelCostHigh
                              }`}
                            >
                              {entry.costLabel}
                            </span>
                          </span>
                          <span className={styles.aiModelOptionBlurb}>
                            {entry.blurb}
                          </span>
                          <span className={styles.aiModelOptionGoodFor}>
                            Good for: {entry.goodFor}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>,
            document.body,
          )
        : null}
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
      <path d="M3.2 12c1.8-4.6 4.2-7.2 6.6-7.2 1.2 0 1.8.8 2.2 1.5.4-.7 1-1.5 2.2-1.5 2.4 0 4.8 2.6 6.6 7.2-1.8 4.6-4.2 7.2-8.8 7.2s-7-2.6-8.8-7.2z" />
      <path d="M3.6 12h16.8" />
    </svg>
  );
}
