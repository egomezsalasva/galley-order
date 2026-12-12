"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth/session";
import {
  addCategory,
  getCategoryById,
  newLocalCategoryId,
  nextSortOrder,
  removeCategoryById,
  updateCategory,
} from "@/lib/categories-store";

function formText(formData: FormData, key: string): string | null {
  const raw = formData.get(key);
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseParentId(raw: string | null): string | null {
  if (!raw || raw === "") return null;
  return raw;
}

export async function createCategory(
  formData: FormData,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  await requireSession();

  const name = formText(formData, "name");
  if (!name) return { ok: false, error: "Name is required" };

  const parentId = parseParentId(formText(formData, "parentId"));
  if (parentId) {
    const parent = await getCategoryById(parentId);
    if (!parent) return { ok: false, error: "Parent category not found" };
  }

  const id = newLocalCategoryId();
  const sortOrder = await nextSortOrder(parentId);
  await addCategory({ id, name, parentId, sortOrder });

  revalidatePath("/categories");
  return { ok: true, id };
}

export async function renameCategory(
  id: string,
  nameRaw: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireSession();

  const existing = await getCategoryById(id);
  if (!existing) return { ok: false, error: "Category not found" };

  const name = nameRaw.trim();
  if (!name) return { ok: false, error: "Name is required" };

  await updateCategory({
    ...existing,
    name,
  });

  revalidatePath("/categories");
  return { ok: true };
}

export async function removeCategory(
  id: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireSession();
  try {
    await removeCategoryById(id);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete category";
    return { ok: false, error: message };
  }
  revalidatePath("/categories");
  return { ok: true };
}
