"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import ReactMarkdown from "react-markdown";
import type { PendingAction } from "@/lib/ai-action-tools";
import type { AiEntityLink } from "@/lib/ai-entity-links";
import {
  AI_MODELS,
  CATEGORIES_AI_MODEL,
  DEFAULT_AI_MODEL,
  getAiModel,
  type AiModelId,
} from "@/lib/ai-models";
import {
  buildCategoriesSeedMessage,
  type CategoriesAiContext,
} from "@/lib/categories-ai";
import {
  buildShoppingListSeedMessage,
  type ShoppingListAiContext,
} from "@/lib/shopping-list-ai";
import { useOptionalAiChatFocus } from "./ai-chat-focus-context";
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

const WELCOME_MESSAGE: ChatMessage = {
  id: "welcome",
  role: "assistant",
  text: "Hello Boss. Tell me your desires.",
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
  shoppingListContext = null,
  shoppingListFocusKey = 0,
  categoriesContext = null,
  categoriesFocusKey = 0,
}: {
  open: boolean;
  onClose: () => void;
  shoppingListContext?: ShoppingListAiContext | null;
  shoppingListFocusKey?: number;
  categoriesContext?: CategoriesAiContext | null;
  categoriesFocusKey?: number;
}) {
  const router = useRouter();
  const aiChatFocus = useOptionalAiChatFocus();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const speakGenRef = useRef(0);
  const ttsEnabledRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const shoppingListContextRef = useRef(shoppingListContext);
  const categoriesContextRef = useRef(categoriesContext);
  const [draft, setDraft] = useState("");
  const [model, setModel] = useState<AiModelId>(DEFAULT_AI_MODEL);
  const [modelModalOpen, setModelModalOpen] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [ttsHydrated, setTtsHydrated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [categoryProductIndex, setCategoryProductIndex] = useState(0);

  shoppingListContextRef.current = shoppingListContext;
  categoriesContextRef.current = categoriesContext;

  const categoryProducts = categoriesContext?.products ?? [];
  const safeCategoryProductIndex =
    categoryProducts.length === 0
      ? 0
      : ((categoryProductIndex % categoryProducts.length) +
          categoryProducts.length) %
        categoryProducts.length;
  const activeCategoryProduct =
    categoryProducts.length > 0
      ? categoryProducts[safeCategoryProductIndex]!
      : null;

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

  useEffect(() => {
    if (shoppingListFocusKey <= 0) return;
    const context = shoppingListContextRef.current;
    if (!context) return;
    setMessages([
      {
        id: `shopping-seed-${shoppingListFocusKey}`,
        role: "assistant",
        text: buildShoppingListSeedMessage(context),
      },
    ]);
    setDraft("");
    setVoiceError(null);
    // Re-seed only when lips opens a focused thread (focus key bump).
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional
  }, [shoppingListFocusKey]);

  useEffect(() => {
    if (categoriesFocusKey <= 0) return;
    const context = categoriesContextRef.current;
    if (!context) return;
    setMessages([
      {
        id: `categories-seed-${categoriesFocusKey}`,
        role: "assistant",
        text: buildCategoriesSeedMessage(context),
      },
    ]);
    setModel(CATEGORIES_AI_MODEL);
    setDraft("");
    setVoiceError(null);
    setCategoryProductIndex(0);
    // Re-seed only when lips opens a focused thread (focus key bump).
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional
  }, [categoriesFocusKey]);

  useEffect(() => {
    if (categoryProducts.length === 0) {
      setCategoryProductIndex(0);
      return;
    }
    setCategoryProductIndex((prev) =>
      prev >= categoryProducts.length ? categoryProducts.length - 1 : prev,
    );
  }, [categoryProducts.length]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
    };
  }, []);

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

  function toggleVoice() {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRecognitionCtor =
      win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      setVoiceError("Voice input is not supported in this browser");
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
    setVoiceError(null);
    setListening(true);
    recognition.start();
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

  function stepCategoryProduct(delta: number) {
    if (categoryProducts.length === 0) return;
    setCategoryProductIndex(
      (prev) =>
        (prev + delta + categoryProducts.length) % categoryProducts.length,
    );
  }

  async function send(rawText?: string) {
    const text = (rawText ?? draft).trim();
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
        body: JSON.stringify({
          messages: history,
          model,
          shoppingListContext: shoppingListContextRef.current ?? undefined,
          categoriesContext: categoriesContextRef.current ?? undefined,
        }),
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

  function applyAcceptedSideEffects(action: PendingAction) {
    if (action.tool === "set_order_line_category") {
      aiChatFocus?.patchShoppingListLine(action.args.lineIndex, {
        categoryId: action.args.categoryId,
        categoryName: action.args.categoryName,
      });
      return true;
    }
    if (action.tool === "set_order_line_supplier") {
      aiChatFocus?.patchShoppingListLine(action.args.lineIndex, {
        supplierId: action.args.supplierId,
        supplierName: action.args.supplierName,
      });
      return true;
    }
    return false;
  }

  async function postActionDecision(
    action: PendingAction,
    decision: "accept" | "decline",
  ): Promise<string> {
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
    return payload.message || (decision === "accept" ? "Done." : "Cancelled.");
  }

  async function decideAction(
    messageId: string,
    action: PendingAction,
    decision: "accept" | "decline",
  ) {
    if (actionBusyId) return;
    setActionBusyId(action.id);
    try {
      const resultText = await postActionDecision(action, decision);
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
      if (decision === "accept" && applyAcceptedSideEffects(action)) {
        router.refresh();
      }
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

  async function acceptAllActions(messageId: string, actions: PendingAction[]) {
    if (actionBusyId || actions.length < 2) return;
    setActionBusyId("all");
    const accepted: PendingAction[] = [];
    const errors: string[] = [];

    try {
      for (const action of actions) {
        try {
          await postActionDecision(action, "accept");
          accepted.push(action);
          applyAcceptedSideEffects(action);
        } catch (error) {
          const message =
            error instanceof Error ? error.message : "Action failed";
          errors.push(`${action.summary}: ${message}`);
          break;
        }
      }

      const acceptedIds = new Set(accepted.map((action) => action.id));
      const resultText =
        errors.length === 0
          ? `Accepted ${accepted.length} changes.`
          : accepted.length > 0
            ? `Accepted ${accepted.length} changes, then stopped: ${errors[0]}`
            : `Error: ${errors[0]}`;

      setMessages((prev) => {
        const cleared = prev.map((m) =>
          m.id === messageId
            ? {
                ...m,
                pendingActions: m.pendingActions?.filter(
                  (a) => !acceptedIds.has(a.id),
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
      if (accepted.length > 0) router.refresh();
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
              {message.pendingActions && message.pendingActions.length > 0
                ? (() => {
                    const pending = message.pendingActions;
                    const canAcceptAll =
                      pending.length > 1 &&
                      pending.every((action) => action.severity === "edit");
                    const actionsBusy = actionBusyId != null;
                    return (
                      <>
                        {canAcceptAll ? (
                          <div className={styles.aiConsentBatch}>
                            <p className={styles.aiConsentBatchLabel}>
                              {pending.length} proposed changes
                            </p>
                            <button
                              type="button"
                              className={styles.aiConsentAcceptAll}
                              disabled={actionsBusy}
                              onClick={() =>
                                acceptAllActions(message.id, pending)
                              }
                            >
                              {actionBusyId === "all"
                                ? "Working…"
                                : "Accept all"}
                            </button>
                          </div>
                        ) : null}
                        {pending.map((action) => (
                          <div
                            key={action.id}
                            className={`${styles.aiConsent} ${
                              action.affectsHolded
                                ? styles.aiConsentHolded
                                : action.severity === "edit"
                                  ? styles.aiConsentEdit
                                  : styles.aiConsentDanger
                            }`}
                          >
                            <p className={styles.aiConsentEyebrow}>
                              {action.affectsHolded
                                ? "Holded warning — confirmation required"
                                : action.severity === "edit"
                                  ? "Proposed change"
                                  : "Warning — confirmation required"}
                            </p>
                            <p className={styles.aiConsentSummary}>
                              {action.summary}
                            </p>
                            {action.affectsHolded ? (
                              <p className={styles.aiConsentHoldedNote}>
                                This changes Holded permanently (not only Galley
                                Order). Documents already in Holded may keep the
                                old name for display, but the contact itself
                                will be removed.
                              </p>
                            ) : null}
                            <div className={styles.aiConsentActions}>
                              <button
                                type="button"
                                className={styles.aiConsentDecline}
                                disabled={actionsBusy}
                                onClick={() =>
                                  decideAction(message.id, action, "decline")
                                }
                              >
                                Decline
                              </button>
                              <button
                                type="button"
                                className={styles.aiConsentAccept}
                                disabled={actionsBusy}
                                onClick={() =>
                                  decideAction(message.id, action, "accept")
                                }
                              >
                                {actionBusyId === action.id
                                  ? "Working…"
                                  : "Accept"}
                              </button>
                            </div>
                          </div>
                        ))}
                      </>
                    );
                  })()
                : null}
            </div>
          );
        })}
      </div>

      {activeCategoryProduct ? (
        <div
          className={styles.aiProductQueue}
          aria-label="Products needing a category"
        >
          <div className={styles.aiProductQueueHeader}>
            <span className={styles.aiProductQueueTitle}>Needs a category</span>
            <span className={styles.aiProductQueueCount}>
              {safeCategoryProductIndex + 1}/{categoryProducts.length}
            </span>
          </div>
          <div className={styles.aiProductQueueBody}>
            <button
              type="button"
              className={styles.aiProductQueueNav}
              aria-label="Previous product"
              title="Previous"
              disabled={busy}
              onClick={() => stepCategoryProduct(-1)}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M15 18l-6-6 6-6" />
              </svg>
            </button>
            <div className={styles.aiProductQueueMain}>
              <p className={styles.aiProductQueueName}>
                {activeCategoryProduct.name}
              </p>
              {activeCategoryProduct.description ? (
                <p className={styles.aiProductQueueDescription}>
                  {activeCategoryProduct.description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              className={styles.aiProductQueueNav}
              aria-label="Next product"
              title="Next"
              disabled={busy}
              onClick={() => stepCategoryProduct(1)}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>
            <button
              type="button"
              className={styles.aiProductQueueAsk}
              aria-label={`Ask where ${activeCategoryProduct.name} should sit`}
              title="Ask where it should sit"
              disabled={busy}
              onClick={() => {
                void send(
                  `Where should ${activeCategoryProduct.name} sit in the category tree?`,
                );
              }}
            >
              ?
            </button>
          </div>
        </div>
      ) : null}

      <form
        className={styles.aiComposer}
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        {voiceError ? (
          <p className={styles.aiVoiceError} role="alert">
            {voiceError}
          </p>
        ) : null}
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
                className={`${styles.aiVoice}${listening ? ` ${styles.aiVoiceActive}` : ""}`}
                aria-label={listening ? "Stop voice input" : "Voice input"}
                aria-pressed={listening}
                title={listening ? "Listening…" : "Voice input"}
                disabled={busy}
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
