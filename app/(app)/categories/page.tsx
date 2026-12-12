import { Suspense } from "react";
import { connection } from "next/server";
import { EmptyState } from "@/components/ui";
import {
  buildCategoryTree,
  flattenCategoryTree,
  getCategories,
} from "@/lib/categories-store";
import { displayClientName } from "@/lib/format";
import { getSuppliers } from "@/lib/suppliers-store";
import { CategoriesView } from "./CategoriesView";

async function CategoriesContent() {
  await connection();
  const [categories, suppliers] = await Promise.all([
    getCategories(),
    getSuppliers(),
  ]);
  const tree = buildCategoryTree(categories);
  const parentOptions = flattenCategoryTree(tree);
  const countLabel =
    categories.length === 1 ? "1 category" : `${categories.length} categories`;
  const providerOptions = suppliers.map((supplier) => ({
    id: supplier.id,
    name: displayClientName(supplier.name),
  }));

  return (
    <CategoriesView
      tree={tree}
      countLabel={countLabel}
      providers={providerOptions}
      parentOptions={parentOptions}
    />
  );
}

export default function CategoriesPage() {
  return (
    <Suspense fallback={<EmptyState>Loading categories…</EmptyState>}>
      <CategoriesContent />
    </Suspense>
  );
}
