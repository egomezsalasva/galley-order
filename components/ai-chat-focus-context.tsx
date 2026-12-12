"use client";

import { createContext, useContext } from "react";
import type { CategoriesAiContext } from "@/lib/categories-ai";
import type { ShoppingListAiContext } from "@/lib/shopping-list-ai";

export type ShoppingListLinePatch = {
  categoryId?: string | null;
  categoryName?: string | null;
  supplierId?: string | null;
  supplierName?: string | null;
};

export type AiChatFocusContextValue = {
  shoppingListContext: ShoppingListAiContext | null;
  shoppingListFocusKey: number;
  openShoppingListBoss: (context: ShoppingListAiContext) => void;
  patchShoppingListLine: (
    lineIndex: number,
    patch: ShoppingListLinePatch,
  ) => void;
  clearShoppingListFocus: () => void;
  categoriesContext: CategoriesAiContext | null;
  categoriesFocusKey: number;
  openCategoriesBoss: (context: CategoriesAiContext) => void;
  /** Refresh tree/products without re-seeding the chat thread. */
  updateCategoriesContext: (context: CategoriesAiContext) => void;
  clearCategoriesFocus: () => void;
};

export const AiChatFocusContext = createContext<AiChatFocusContextValue | null>(
  null,
);

export function useAiChatFocus(): AiChatFocusContextValue {
  const ctx = useContext(AiChatFocusContext);
  if (!ctx) {
    throw new Error("useAiChatFocus must be used within AiChatFocusContext");
  }
  return ctx;
}

/** Safe for components that may render outside the shell. */
export function useOptionalAiChatFocus(): AiChatFocusContextValue | null {
  return useContext(AiChatFocusContext);
}
