"use client";

import {
  Suspense,
  useCallback,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { CategoriesAiContext } from "@/lib/categories-ai";
import type { ShoppingListAiContext } from "@/lib/shopping-list-ai";
import {
  AiChatFocusContext,
  type ShoppingListLinePatch,
} from "./ai-chat-focus-context";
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
  const [shoppingListContext, setShoppingListContext] =
    useState<ShoppingListAiContext | null>(null);
  const [shoppingListFocusKey, setShoppingListFocusKey] = useState(0);
  const [categoriesContext, setCategoriesContext] =
    useState<CategoriesAiContext | null>(null);
  const [categoriesFocusKey, setCategoriesFocusKey] = useState(0);

  const clearShoppingListFocus = useCallback(() => {
    setShoppingListContext(null);
  }, []);

  const clearCategoriesFocus = useCallback(() => {
    setCategoriesContext(null);
  }, []);

  const closeChat = useCallback(() => {
    setChatOpen(false);
    setShoppingListContext(null);
    setCategoriesContext(null);
    onChatClose?.();
  }, [onChatClose]);

  const openChat = useCallback(() => {
    onChatOpen?.();
    setChatOpen(true);
  }, [onChatOpen]);

  const openShoppingListBoss = useCallback(
    (context: ShoppingListAiContext) => {
      setCategoriesContext(null);
      setShoppingListContext(context);
      setShoppingListFocusKey((key) => key + 1);
      openChat();
    },
    [openChat],
  );

  const openCategoriesBoss = useCallback(
    (context: CategoriesAiContext) => {
      setShoppingListContext(null);
      setCategoriesContext(context);
      setCategoriesFocusKey((key) => key + 1);
      openChat();
    },
    [openChat],
  );

  const updateCategoriesContext = useCallback(
    (context: CategoriesAiContext) => {
      setCategoriesContext((prev) => {
        if (!prev) return prev;
        const focusId = prev.focusProduct?.id ?? null;
        const focusProduct =
          focusId == null
            ? (context.focusProduct ?? null)
            : (context.products?.find((row) => row.id === focusId) ??
              context.focusProduct ??
              prev.focusProduct ??
              null);
        return {
          ...context,
          focusProduct,
        };
      });
    },
    [],
  );

  const patchShoppingListLine = useCallback(
    (lineIndex: number, patch: ShoppingListLinePatch) => {
      setShoppingListContext((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          lines: prev.lines.map((line) =>
            line.lineIndex === lineIndex ? { ...line, ...patch } : line,
          ),
        };
      });
    },
    [],
  );

  const toggleChat = useCallback(() => {
    if (chatOpen) {
      closeChat();
      return;
    }
    setShoppingListContext(null);
    setCategoriesContext(null);
    openChat();
  }, [chatOpen, closeChat, openChat]);

  const focusValue = useMemo(
    () => ({
      shoppingListContext,
      shoppingListFocusKey,
      openShoppingListBoss,
      patchShoppingListLine,
      clearShoppingListFocus,
      categoriesContext,
      categoriesFocusKey,
      openCategoriesBoss,
      updateCategoriesContext,
      clearCategoriesFocus,
    }),
    [
      shoppingListContext,
      shoppingListFocusKey,
      openShoppingListBoss,
      patchShoppingListLine,
      clearShoppingListFocus,
      categoriesContext,
      categoriesFocusKey,
      openCategoriesBoss,
      updateCategoriesContext,
      clearCategoriesFocus,
    ],
  );

  return (
    <AiChatFocusContext.Provider value={focusValue}>
      <div className={styles.workspace}>
        <Suspense
          fallback={
            <ShellTopBarFallback
              chatOpen={chatOpen}
              onToggleChat={toggleChat}
            />
          }
        >
          <ShellTopBar chatOpen={chatOpen} onToggleChat={toggleChat} />
        </Suspense>
        <div className={styles.contentRow}>
          <main className={styles.main}>{children}</main>
          <AiChatPanel
            open={chatOpen}
            onClose={closeChat}
            shoppingListContext={shoppingListContext}
            shoppingListFocusKey={shoppingListFocusKey}
            categoriesContext={categoriesContext}
            categoriesFocusKey={categoriesFocusKey}
          />
        </div>
      </div>
    </AiChatFocusContext.Provider>
  );
}
