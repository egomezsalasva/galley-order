import { Suspense } from "react";
import { connection } from "next/server";
import { EmptyState } from "@/components/ui";
import {
  buildCategoryTree,
  flattenCategoryTree,
  getCategories,
} from "@/lib/categories-store";
import { displayClientName } from "@/lib/format";
import { getProducts } from "@/lib/products-store";
import { getSuppliers } from "@/lib/suppliers-store";
import { CategoriesView } from "./CategoriesView";

async function CategoriesContent() {
  await connection();
  const [categories, suppliers, products] = await Promise.all([
    getCategories(),
    getSuppliers(),
    getProducts(),
  ]);
  const tree = buildCategoryTree(categories);
  const parentOptions = flattenCategoryTree(tree);
  const providerOptions = suppliers.map((supplier) => ({
    id: supplier.id,
    name: displayClientName(supplier.name),
  }));
  const productOptions = products.map((product) => ({
    id: product.id,
    name: product.name,
    description: product.description,
  }));

  return (
    <CategoriesView
      tree={tree}
      providers={providerOptions}
      parentOptions={parentOptions}
      products={productOptions}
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
