"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { SectionTitle } from "@/components/ui";
import { AI_MODELS, DEFAULT_AI_MODEL, type AiModelId } from "@/lib/ai-models";
import type { ClarifyHint } from "@/lib/order-clarify-hints";
import styles from "../orders.module.css";

type ClarifyMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
};

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult:
    | ((event: {
        results: ArrayLike<ArrayLike<{ transcript: string }>>;
      }) => void)
    | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

function newId(): string {
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function ClarificationSection({
  orderId,
  rawMessage,
  clientName,
  hints = [],
}: {
  orderId: string;
  rawMessage: string;
  clientName: string | null;
  hints?: ClarifyHint[];
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const inputId = useId();
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<ClarifyMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [editHeight, setEditHeight] = useState<number | null>(null);
  const [listening, setListening] = useState(false);
  const [hintsOpen, setHintsOpen] = useState(false);
  const [model, setModel] = useState<AiModelId>(DEFAULT_AI_MODEL);
  const [pending, startTransition] = useTransition();
  const hintsPanelId = useId();

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, pending]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
    };
  }, []);

  function toggleVoice() {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRecognitionCtor =
      win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      setError("Voice input is not supported in this browser");
      return;
    }

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const recognition = new SpeechRecognitionCtor();
    recognition.lang = "es-ES";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((result) => result[0]?.transcript ?? "")
        .join(" ")
        .trim();
      if (!transcript) return;
      setDraft((prev) =>
        prev.trim() ? `${prev.trim()} ${transcript}` : transcript,
      );
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
    };
    recognitionRef.current = recognition;
    setError(null);
    setListening(true);
    recognition.start();
  }

  function send() {
    const text = draft.trim();
    if (!text || pending) return;

    const userMessage: ClarifyMessage = {
      id: newId(),
      role: "user",
      text,
    };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setDraft("");
    setError(null);
    setCopiedId(null);
    setEditingId(null);
    setEditText("");
    setEditHeight(null);

    startTransition(async () => {
      try {
        const response = await fetch("/api/orders/clarify", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            orderId,
            rawMessage,
            clientName,
            model,
            messages: nextMessages.map((m) => ({
              role: m.role,
              content: m.text,
            })),
          }),
        });
        const payload = (await response.json().catch(() => null)) as {
          message?: unknown;
          error?: unknown;
        } | null;
        if (!response.ok) {
          const message =
            typeof payload?.error === "string"
              ? payload.error
              : "Failed to generate message";
          setError(message);
          return;
        }
        const reply =
          typeof payload?.message === "string" ? payload.message.trim() : "";
        if (!reply) {
          setError("Empty response from assistant");
          return;
        }
        setMessages((prev) => [
          ...prev,
          { id: newId(), role: "assistant", text: reply },
        ]);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to generate message",
        );
      } finally {
        inputRef.current?.focus();
      }
    });
  }

  async function copyMessage(id: string, text: string) {
    setError(null);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === id ? null : current));
      }, 2000);
    } catch {
      setError("Could not copy to clipboard");
    }
  }

  function startEdit(message: ClarifyMessage, textHeight: number | null) {
    setEditingId(message.id);
    setEditText(message.text);
    setEditHeight(textHeight && textHeight > 0 ? textHeight : null);
    setError(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditText("");
    setEditHeight(null);
  }

  function saveEdit(id: string) {
    const next = editText.trim();
    if (!next) {
      setError("Draft cannot be empty");
      return;
    }
    setMessages((prev) =>
      prev.map((message) =>
        message.id === id ? { ...message, text: next } : message,
      ),
    );
    setEditingId(null);
    setEditText("");
    setEditHeight(null);
    setError(null);
  }

  return (
    <section className={`${styles.section} ${styles.clarifyPanel}`}>
      <div className={styles.messageHeader}>
        <div className={styles.messageTitle}>
          <svg
            className={styles.messageTitleIcon}
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
            <path d="M12 17h.01" />
          </svg>
          <SectionTitle>Ask the client</SectionTitle>
        </div>
      </div>

      <div className={styles.clarifyChat}>
        <div className={styles.clarifyThread} ref={listRef}>
          {messages.length === 0 ? (
            <p className={styles.clarifyHint}>
              Chat here to draft the client reply. Example: “onion — red, yellow
              or white?” Then ask to shorten or rewrite until you like it. Copy
              when ready.
            </p>
          ) : null}
          {messages.map((message) => {
            const isEditing =
              message.role === "assistant" && editingId === message.id;
            return (
              <div
                key={message.id}
                className={`${styles.clarifyBubble} ${
                  message.role === "user"
                    ? styles.clarifyBubbleUser
                    : styles.clarifyBubbleAssistant
                }`}
              >
                <p className={styles.clarifyBubbleRole}>
                  {message.role === "user" ? "You" : "Draft"}
                </p>
                {isEditing ? (
                  <textarea
                    className={styles.clarifyBubbleEditor}
                    value={editText}
                    cols={1}
                    rows={3}
                    style={
                      editHeight != null ? { height: editHeight } : undefined
                    }
                    autoFocus
                    onChange={(event) => setEditText(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") {
                        event.preventDefault();
                        cancelEdit();
                      }
                    }}
                  />
                ) : (
                  <pre className={styles.clarifyBubbleText}>{message.text}</pre>
                )}
                {message.role === "assistant" ? (
                  <div className={styles.clarifyBubbleActions}>
                    {isEditing ? (
                      <>
                        <button
                          type="button"
                          className={styles.clarifyCopy}
                          onClick={cancelEdit}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          className={styles.clarifyCopy}
                          onClick={() => saveEdit(message.id)}
                        >
                          Save
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className={styles.clarifyCopy}
                          disabled={pending || editingId !== null}
                          onClick={(event) => {
                            const bubble = event.currentTarget.closest(
                              `.${styles.clarifyBubble}`,
                            );
                            const textEl = bubble?.querySelector(
                              `.${styles.clarifyBubbleText}`,
                            ) as HTMLElement | null;
                            startEdit(
                              message,
                              textEl?.getBoundingClientRect().height ?? null,
                            );
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className={styles.clarifyCopy}
                          disabled={pending || editingId !== null}
                          onClick={() => {
                            void copyMessage(message.id, message.text);
                          }}
                        >
                          {copiedId === message.id ? "Copied" : "Copy"}
                        </button>
                      </>
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
          {pending ? (
            <p className={styles.clarifyPending} aria-live="polite">
              Drafting…
            </p>
          ) : null}
        </div>

        {error ? <p className={styles.clarifyError}>{error}</p> : null}

        <div
          className={`${styles.clarifyDock}${
            hints.length > 0 ? ` ${styles.clarifyDockWithHints}` : ""
          }${hintsOpen ? ` ${styles.clarifyDockHintsOpen}` : ""}`}
        >
          {hints.length > 0 ? (
            <div className={styles.clarifyHintsAccordion}>
              <button
                type="button"
                className={styles.clarifyHintsToggle}
                aria-expanded={hintsOpen}
                aria-controls={hintsPanelId}
                onClick={() => setHintsOpen((value) => !value)}
              >
                <svg
                  className={styles.clarifyHintsChevron}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M9 6l6 6-6 6" />
                </svg>
                <span>
                  {hints.length} Clarification
                  {hints.length === 1 ? "" : "s"}
                </span>
              </button>
              <div
                id={hintsPanelId}
                className={styles.clarifyHintsPanel}
                hidden={!hintsOpen}
                aria-hidden={!hintsOpen}
              >
                <div className={styles.clarifyHints}>
                  {hints.map((hint) => (
                    <button
                      key={hint.id}
                      type="button"
                      className={styles.clarifyHintChip}
                      disabled={pending}
                      title={hint.prompt}
                      onClick={() => {
                        setDraft((prev) =>
                          prev.trim()
                            ? `${prev.trim()}\n${hint.prompt}`
                            : hint.prompt,
                        );
                        inputRef.current?.focus();
                      }}
                    >
                      {hint.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          <form
            className={styles.clarifyComposer}
            onSubmit={(event) => {
              event.preventDefault();
              send();
            }}
          >
            <div className={styles.clarifyComposerBox}>
              <label className={styles.clarifyComposerLabel} htmlFor={inputId}>
                Message
              </label>
              <textarea
                id={inputId}
                ref={inputRef}
                className={styles.clarifyComposerInput}
                value={draft}
                rows={2}
                disabled={pending}
                placeholder="Ask anything…"
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    send();
                  }
                }}
              />
              <div className={styles.clarifyComposerToolbar}>
                <label className={styles.clarifyModelLabel}>
                  <span className={styles.clarifyComposerLabel}>Model</span>
                  <select
                    className={styles.clarifyModelSelect}
                    value={model}
                    disabled={pending}
                    aria-label="Model"
                    onChange={(event) =>
                      setModel(event.target.value as AiModelId)
                    }
                  >
                    {AI_MODELS.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.label}
                      </option>
                    ))}
                  </select>
                </label>
                <div className={styles.clarifyComposerActions}>
                  <button
                    type="button"
                    className={`${styles.clarifyVoice}${
                      listening ? ` ${styles.clarifyVoiceActive}` : ""
                    }`}
                    aria-label={listening ? "Stop voice input" : "Voice input"}
                    title={listening ? "Stop listening" : "Voice input"}
                    aria-pressed={listening}
                    disabled={pending}
                    onClick={toggleVoice}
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
                    className={styles.clarifySend}
                    disabled={pending || !draft.trim()}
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
        </div>
      </div>
    </section>
  );
}
