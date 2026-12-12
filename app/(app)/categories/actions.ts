"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth/session";
import {
  addCategory,
  collectDescendantIds,
  getCategories,
  getCategoryById,
  newLocalCategoryId,
  nextSortOrder,
  removeCategoryById,
  updateCategory,
} from "@/lib/categories-store";
import { supplierById } from "@/lib/suppliers-store";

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
  await addCategory({
    id,
    name,
    parentId,
    defaultSupplierId: null,
    sortOrder,
  });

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

export async function setCategoryDefaultSupplier(
  id: string,
  supplierId: string | null,
): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireSession();

  const existing = await getCategoryById(id);
  if (!existing) return { ok: false, error: "Category not found" };

  if (supplierId) {
    const supplier = await supplierById(supplierId);
    if (!supplier) return { ok: false, error: "Provider not found" };
  }

  await updateCategory({
    ...existing,
    defaultSupplierId: supplierId,
  });

  revalidatePath("/categories");
  return { ok: true };
}

export async function moveCategory(
  id: string,
  parentId: string | null,
): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireSession();

  const existing = await getCategoryById(id);
  if (!existing) return { ok: false, error: "Category not found" };

  const nextParentId = parentId?.trim() ? parentId.trim() : null;
  if (nextParentId === id) {
    return { ok: false, error: "A category cannot be its own parent" };
  }

  if (nextParentId === (existing.parentId ?? null)) {
    return { ok: true };
  }

  if (nextParentId) {
    const parent = await getCategoryById(nextParentId);
    if (!parent) return { ok: false, error: "Parent category not found" };
    const all = await getCategories();
    const descendants = collectDescendantIds(all, id);
    if (descendants.has(nextParentId)) {
      return {
        ok: false,
        error: "Cannot move a category under one of its subcategories",
      };
    }
  }

  const sortOrder = await nextSortOrder(nextParentId);
  await updateCategory({
    ...existing,
    parentId: nextParentId,
    sortOrder,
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
