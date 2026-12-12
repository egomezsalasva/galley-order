"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import { useOptionalAiChatFocus } from "@/components/ai-chat-focus-context";
import { AssistantIcon } from "@/components/AiChatPanel";
import { Button } from "@/components/ui";
import sticky from "@/components/sticky-list.module.css";
import type { CategoriesAiContext } from "@/lib/categories-ai";
import { flattenCategoryTree } from "@/lib/categories-store";
import type { ProductCategory, ProductCategoryTreeNode } from "@/lib/types";
import { SupplierAutocomplete } from "../orders/SupplierAutocomplete";
import {
  createCategory,
  moveCategory,
  removeCategory,
  renameCategory,
  setCategoryDefaultSupplier,
} from "./actions";
import styles from "./categories.module.css";

type ProviderOption = { id: string; name: string };
type ParentOption = ProductCategory & { depth: number; pathLabel: string };
type ProductOption = {
  id: string;
  name: string;
  description: string | null;
};

type DraftMode =
  | { kind: "create"; parentId: string | null }
  | { kind: "rename"; id: string; name: string }
  | null;

function ancestorIdsFor(
  categoryId: string,
  parentById: Map<string, string | null>,
): string[] {
  const ancestors: string[] = [];
  let current = parentById.get(categoryId) ?? null;
  while (current) {
    ancestors.push(current);
    current = parentById.get(current) ?? null;
  }
  return ancestors;
}

function highlightName(name: string, query: string) {
  const trimmed = query.trim();
  if (!trimmed) return name;
  const lowerName = name.toLocaleLowerCase("es");
  const lowerQuery = trimmed.toLocaleLowerCase("es");
  const index = lowerName.indexOf(lowerQuery);
  if (index < 0) return name;
  const before = name.slice(0, index);
  const match = name.slice(index, index + trimmed.length);
  const after = name.slice(index + trimmed.length);
  return (
    <>
      {before}
      <mark className={styles.findMark}>{match}</mark>
      {after}
    </>
  );
}

export function CategoriesView({
  tree,
  providers,
  parentOptions,
  products,
}: {
  tree: ProductCategoryTreeNode[];
  providers: ProviderOption[];
  parentOptions: ParentOption[];
  products: ProductOption[];
}) {
  const router = useRouter();
  const aiChatFocus = useOptionalAiChatFocus();
  const [draft, setDraft] = useState<DraftMode>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    name: string;
    hasChildren: boolean;
  } | null>(null);
  const [moveTarget, setMoveTarget] = useState<{
    id: string;
    name: string;
    parentId: string | null;
  } | null>(null);
  const [providerTarget, setProviderTarget] = useState<{
    id: string;
    name: string;
    defaultSupplierId: string | null;
  } | null>(null);
  const [findQuery, setFindQuery] = useState("");
  const [activeMatchIndex, setActiveMatchIndex] = useState(-1);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(
    () => new Set(),
  );
  /** Manual expand/collapse overrides while a find query is active. */
  const [searchExpandedIds, setSearchExpandedIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [searchCollapsedIds, setSearchCollapsedIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const findInputRef = useRef<HTMLInputElement>(null);

  const flatRows = useMemo(() => flattenCategoryTree(tree), [tree]);
  const parentById = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const row of flatRows) map.set(row.id, row.parentId);
    return map;
  }, [flatRows]);

  const providerNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const provider of providers) map.set(provider.id, provider.name);
    return map;
  }, [providers]);

  const categoriesAiContext = useMemo((): CategoriesAiContext => {
    return {
      categories: flatRows.map((row) => ({
        id: row.id,
        name: row.name,
        path: row.pathLabel,
        defaultSupplierName: row.defaultSupplierId
          ? (providerNameById.get(row.defaultSupplierId) ?? null)
          : null,
      })),
      products,
    };
  }, [flatRows, providerNameById, products]);

  const categoriesFocusActive = aiChatFocus?.categoriesContext != null;
  const updateCategoriesContextRef = useRef(
    aiChatFocus?.updateCategoriesContext,
  );
  updateCategoriesContextRef.current = aiChatFocus?.updateCategoriesContext;

  useEffect(() => {
    if (!categoriesFocusActive) return;
    updateCategoriesContextRef.current?.(categoriesAiContext);
  }, [categoriesAiContext, categoriesFocusActive]);

  const matchIds = useMemo(() => {
    const q = findQuery.trim().toLocaleLowerCase("es");
    if (!q) return [] as string[];
    return flatRows
      .filter((row) => row.name.toLocaleLowerCase("es").includes(q))
      .map((row) => row.id);
  }, [flatRows, findQuery]);

  const activeMatchId =
    activeMatchIndex >= 0 && activeMatchIndex < matchIds.length
      ? matchIds[activeMatchIndex]!
      : null;

  const searching = findQuery.trim().length > 0;

  /** While searching, only keep paths to matches expanded. */
  const searchOpenIds = useMemo(() => {
    const ids = new Set<string>();
    if (!searching) return ids;
    for (const matchId of matchIds) {
      for (const id of ancestorIdsFor(matchId, parentById)) {
        ids.add(id);
      }
    }
    return ids;
  }, [searching, matchIds, parentById]);

  useEffect(() => {
    if (matchIds.length === 0) {
      setActiveMatchIndex(-1);
      return;
    }
    setActiveMatchIndex((prev) =>
      prev >= 0 && prev < matchIds.length ? prev : 0,
    );
  }, [matchIds]);

  useEffect(() => {
    setSearchExpandedIds(new Set());
    setSearchCollapsedIds(new Set());
  }, [findQuery]);

  useEffect(() => {
    if (!activeMatchId) return;
    const row = document.querySelector<HTMLElement>(
      `[data-category-id="${CSS.escape(activeMatchId)}"]`,
    );
    row?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeMatchId]);

  function goToMatch(delta: number) {
    if (matchIds.length === 0) return;
    setActiveMatchIndex((prev) => {
      const current = prev < 0 ? 0 : prev;
      return (current + delta + matchIds.length) % matchIds.length;
    });
  }

  function isSearchOpen(id: string) {
    return (
      (searchOpenIds.has(id) || searchExpandedIds.has(id)) &&
      !searchCollapsedIds.has(id)
    );
  }

  function toggleCollapsed(id: string) {
    if (searching) {
      const currentlyOpen = isSearchOpen(id);
      if (currentlyOpen) {
        setSearchExpandedIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        if (searchOpenIds.has(id)) {
          setSearchCollapsedIds((prev) => new Set(prev).add(id));
        }
      } else {
        setSearchCollapsedIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        if (!searchOpenIds.has(id)) {
          setSearchExpandedIds((prev) => new Set(prev).add(id));
        }
      }
      return;
    }
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function refresh() {
    router.refresh();
  }

  function submitDraft(name: string) {
    if (!draft) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Name is required");
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        if (draft.kind === "create") {
          const formData = new FormData();
          formData.set("name", trimmed);
          if (draft.parentId) formData.set("parentId", draft.parentId);
          const result = await createCategory(formData);
          if (!result.ok) {
            setError(result.error);
            return;
          }
        } else {
          const result = await renameCategory(draft.id, trimmed);
          if (!result.ok) {
            setError(result.error);
            return;
          }
        }
        setDraft(null);
        refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  return (
    <div className={sticky.page}>
      <div className={sticky.stickyHeader}>
        <div className={sticky.stickyRow}>
          <div className={sticky.titleGroup}>
            <h1 className={sticky.title}>Categories</h1>
            {aiChatFocus ? (
              <button
                type="button"
                className={styles.categoriesBoss}
                aria-label="Ask Hello Boss about categories"
                title="Ask Hello Boss"
                onClick={() =>
                  aiChatFocus.openCategoriesBoss(categoriesAiContext)
                }
              >
                <AssistantIcon />
              </button>
            ) : null}
          </div>
          <div
            className={`${styles.findBar} ${sticky.centerSearch}`}
            role="search"
          >
            <input
              ref={findInputRef}
              type="search"
              className={styles.findInput}
              placeholder="Find category…"
              value={findQuery}
              aria-label="Find category"
              onChange={(event) => setFindQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  setFindQuery("");
                  setActiveMatchIndex(-1);
                  return;
                }
                if (event.key === "Enter") {
                  event.preventDefault();
                  goToMatch(event.shiftKey ? -1 : 1);
                  return;
                }
                if (event.key === "ArrowDown") {
                  event.preventDefault();
                  goToMatch(1);
                  return;
                }
                if (event.key === "ArrowUp") {
                  event.preventDefault();
                  goToMatch(-1);
                }
              }}
            />
            <span className={styles.findCount} aria-live="polite">
              {findQuery.trim()
                ? matchIds.length === 0
                  ? "0"
                  : `${activeMatchIndex + 1}/${matchIds.length}`
                : ""}
            </span>
            <button
              type="button"
              className={styles.findNavButton}
              aria-label="Previous match"
              title="Previous match"
              disabled={matchIds.length === 0}
              onClick={() => goToMatch(-1)}
            >
              <FindChevron direction="up" />
            </button>
            <button
              type="button"
              className={styles.findNavButton}
              aria-label="Next match"
              title="Next match"
              disabled={matchIds.length === 0}
              onClick={() => goToMatch(1)}
            >
              <FindChevron direction="down" />
            </button>
          </div>
          <div className={sticky.headerEnd}>
            <button
              type="button"
              className={styles.addButton}
              onClick={() => {
                setError(null);
                setDraft({ kind: "create", parentId: null });
              }}
            >
              <PlusIcon />
              Add category
            </button>
          </div>
        </div>
      </div>

      <div className={styles.bodyScroll}>
        {error && !draft ? <p className={styles.error}>{error}</p> : null}

        <div className={styles.treePanel}>
          {draft?.kind === "create" && draft.parentId === null ? (
            <InlineNameForm
              label="New top-level category"
              pending={pending}
              error={error}
              onCancel={() => {
                setDraft(null);
                setError(null);
              }}
              onSubmit={submitDraft}
            />
          ) : null}

          {tree.length === 0 &&
          !(draft?.kind === "create" && draft.parentId === null) ? (
            <p className={styles.empty}>
              No categories yet. Add a top-level one.
            </p>
          ) : tree.length > 0 ? (
            <ul className={styles.tree}>
              {tree.map((node) => (
                <CategoryNode
                  key={node.id}
                  node={node}
                  depth={0}
                  draft={draft}
                  pending={pending}
                  error={error}
                  providers={providers}
                  findQuery={findQuery}
                  matchIds={matchIds}
                  activeMatchId={activeMatchId}
                  collapsedIds={collapsedIds}
                  searchExpandedIds={searchExpandedIds}
                  searchCollapsedIds={searchCollapsedIds}
                  searchOpenIds={searchOpenIds}
                  searching={searching}
                  menuOpenId={menuOpenId}
                  onMenuOpenChange={setMenuOpenId}
                  onToggleCollapsed={toggleCollapsed}
                  onStartCreate={(parentId) => {
                    setError(null);
                    setMenuOpenId(null);
                    setDraft({ kind: "create", parentId });
                  }}
                  onStartRename={(id, name) => {
                    setError(null);
                    setMenuOpenId(null);
                    setDraft({ kind: "rename", id, name });
                  }}
                  onStartMove={(target) => {
                    setError(null);
                    setMenuOpenId(null);
                    setMoveTarget(target);
                  }}
                  onStartPickProvider={(target) => {
                    setError(null);
                    setMenuOpenId(null);
                    setProviderTarget(target);
                  }}
                  onCancelDraft={() => {
                    setDraft(null);
                    setError(null);
                  }}
                  onSubmitDraft={submitDraft}
                  onDelete={(target) => {
                    setMenuOpenId(null);
                    setDeleteTarget(target);
                  }}
                />
              ))}
            </ul>
          ) : null}
        </div>
      </div>

      {moveTarget ? (
        <MoveCategoryModal
          target={moveTarget}
          parentOptions={parentOptions}
          onClose={() => setMoveTarget(null)}
          onMoved={() => {
            setMoveTarget(null);
            refresh();
          }}
        />
      ) : null}

      {providerTarget ? (
        <PickCategoryProviderModal
          target={providerTarget}
          providers={providers}
          onClose={() => setProviderTarget(null)}
          onAssigned={() => {
            setProviderTarget(null);
            refresh();
          }}
        />
      ) : null}

      {deleteTarget ? (
        <DeleteCategoryModal
          target={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={() => {
            setDeleteTarget(null);
            refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function CategoryNode({
  node,
  depth,
  draft,
  pending,
  error,
  providers,
  findQuery,
  matchIds,
  activeMatchId,
  collapsedIds,
  searchExpandedIds,
  searchCollapsedIds,
  searchOpenIds,
  searching,
  menuOpenId,
  onMenuOpenChange,
  onToggleCollapsed,
  onStartCreate,
  onStartRename,
  onStartMove,
  onStartPickProvider,
  onCancelDraft,
  onSubmitDraft,
  onDelete,
}: {
  node: ProductCategoryTreeNode;
  depth: number;
  draft: DraftMode;
  pending: boolean;
  error: string | null;
  providers: ProviderOption[];
  findQuery: string;
  matchIds: string[];
  activeMatchId: string | null;
  collapsedIds: Set<string>;
  searchExpandedIds: Set<string>;
  searchCollapsedIds: Set<string>;
  searchOpenIds: Set<string>;
  searching: boolean;
  menuOpenId: string | null;
  onMenuOpenChange: (id: string | null) => void;
  onToggleCollapsed: (id: string) => void;
  onStartCreate: (parentId: string) => void;
  onStartRename: (id: string, name: string) => void;
  onStartMove: (target: {
    id: string;
    name: string;
    parentId: string | null;
  }) => void;
  onStartPickProvider: (target: {
    id: string;
    name: string;
    defaultSupplierId: string | null;
  }) => void;
  onCancelDraft: () => void;
  onSubmitDraft: (name: string) => void;
  onDelete: (target: {
    id: string;
    name: string;
    hasChildren: boolean;
  }) => void;
}) {
  const hasChildren = node.children.length > 0;
  const open = searching
    ? (searchOpenIds.has(node.id) || searchExpandedIds.has(node.id)) &&
      !searchCollapsedIds.has(node.id)
    : !collapsedIds.has(node.id);
  const isRenaming = draft?.kind === "rename" && draft.id === node.id;
  const isAddingChild = draft?.kind === "create" && draft.parentId === node.id;
  const isMatch = matchIds.includes(node.id);
  const isActiveMatch = activeMatchId === node.id;
  const menuOpen = menuOpenId === node.id;
  const menuId = useId();
  const menuRef = useRef<HTMLDivElement>(null);
  const providerName =
    providers.find((provider) => provider.id === node.defaultSupplierId)
      ?.name ?? null;

  function openProviderPicker() {
    onStartPickProvider({
      id: node.id,
      name: node.name,
      defaultSupplierId: node.defaultSupplierId,
    });
  }

  useEffect(() => {
    if (!menuOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) {
        onMenuOpenChange(null);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onMenuOpenChange(null);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen, onMenuOpenChange]);

  const stickyParent = hasChildren && open;

  return (
    <li className={styles.node}>
      <div
        className={`${styles.row}${isMatch ? ` ${styles.rowMatch}` : ""}${
          isActiveMatch ? ` ${styles.rowMatchActive}` : ""
        }${stickyParent ? ` ${styles.rowSticky}` : ""}`}
        data-category-id={node.id}
        style={{
          paddingLeft: `${0.85 + depth * 1.15}rem`,
          ...(stickyParent
            ? {
                /* Stack under higher parents; parents must paint above children. */
                top: depth === 0 ? "1px" : `calc(1px + ${depth} * 2.65rem)`,
                zIndex: 30 - depth,
              }
            : null),
        }}
      >
        {hasChildren ? (
          <button
            type="button"
            className={styles.twist}
            aria-expanded={open}
            aria-label={open ? "Collapse" : "Expand"}
            onClick={() => onToggleCollapsed(node.id)}
          >
            <Chevron open={open} />
          </button>
        ) : (
          <span className={styles.twistSpacer} aria-hidden="true" />
        )}

        {isRenaming ? (
          <InlineNameForm
            compact
            label="Rename category"
            initialValue={draft.name}
            pending={pending}
            error={error}
            onCancel={onCancelDraft}
            onSubmit={onSubmitDraft}
          />
        ) : (
          <>
            <div className={styles.treeLabel}>
              <span className={styles.treeName}>
                {highlightName(node.name, findQuery)}
              </span>
              <div className={styles.rowHoverActions}>
                <button
                  type="button"
                  className={`${styles.rowIconButton} ${styles.providerActionButton}${
                    providerName ? ` ${styles.rowIconButtonPinned}` : ""
                  }`}
                  aria-label={
                    providerName
                      ? `Provider ${providerName}. Change provider for ${node.name}`
                      : `Set provider for ${node.name}`
                  }
                  title={
                    providerName ? `Provider: ${providerName}` : "Set provider"
                  }
                  onClick={openProviderPicker}
                >
                  <SupplierIcon />
                  {providerName ? (
                    <span className={styles.providerActionLabel}>
                      <span className={styles.providerActionLabelInner}>
                        {providerName}
                      </span>
                    </span>
                  ) : null}
                </button>
                <div className={styles.rowMenu} ref={menuRef}>
                  <button
                    type="button"
                    className={styles.rowIconButton}
                    aria-label={`Actions for ${node.name}`}
                    title="Actions"
                    aria-expanded={menuOpen}
                    aria-controls={menuId}
                    onClick={() => onMenuOpenChange(menuOpen ? null : node.id)}
                  >
                    <MoreIcon />
                  </button>
                  {menuOpen ? (
                    <div
                      id={menuId}
                      className={styles.rowMenuPanel}
                      role="menu"
                      aria-label={`Actions for ${node.name}`}
                    >
                      <button
                        type="button"
                        className={styles.rowMenuItem}
                        role="menuitem"
                        onClick={() => {
                          if (!open) onToggleCollapsed(node.id);
                          onStartCreate(node.id);
                        }}
                      >
                        Add subcategory
                      </button>
                      <button
                        type="button"
                        className={styles.rowMenuItem}
                        role="menuitem"
                        onClick={() => onStartRename(node.id, node.name)}
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        className={styles.rowMenuItem}
                        role="menuitem"
                        onClick={() =>
                          onStartMove({
                            id: node.id,
                            name: node.name,
                            parentId: node.parentId,
                          })
                        }
                      >
                        Move
                      </button>
                      <button
                        type="button"
                        className={`${styles.rowMenuItem} ${styles.rowMenuItemDanger}`}
                        role="menuitem"
                        disabled={hasChildren}
                        title={
                          hasChildren ? "Remove subcategories first" : undefined
                        }
                        onClick={() =>
                          onDelete({
                            id: node.id,
                            name: node.name,
                            hasChildren,
                          })
                        }
                      >
                        Delete
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {(open && hasChildren) || isAddingChild ? (
        <ul className={styles.treeNested}>
          {open
            ? node.children.map((child) => (
                <CategoryNode
                  key={child.id}
                  node={child}
                  depth={depth + 1}
                  draft={draft}
                  pending={pending}
                  error={error}
                  providers={providers}
                  findQuery={findQuery}
                  matchIds={matchIds}
                  activeMatchId={activeMatchId}
                  collapsedIds={collapsedIds}
                  searchExpandedIds={searchExpandedIds}
                  searchCollapsedIds={searchCollapsedIds}
                  searchOpenIds={searchOpenIds}
                  searching={searching}
                  menuOpenId={menuOpenId}
                  onMenuOpenChange={onMenuOpenChange}
                  onToggleCollapsed={onToggleCollapsed}
                  onStartCreate={onStartCreate}
                  onStartRename={onStartRename}
                  onStartMove={onStartMove}
                  onStartPickProvider={onStartPickProvider}
                  onCancelDraft={onCancelDraft}
                  onSubmitDraft={onSubmitDraft}
                  onDelete={onDelete}
                />
              ))
            : null}
          {isAddingChild ? (
            <li className={styles.node}>
              <div
                className={styles.row}
                style={{ paddingLeft: `${0.85 + (depth + 1) * 1.15}rem` }}
              >
                <span className={styles.twistSpacer} aria-hidden="true" />
                <InlineNameForm
                  compact
                  label="New subcategory"
                  pending={pending}
                  error={error}
                  onCancel={onCancelDraft}
                  onSubmit={onSubmitDraft}
                />
              </div>
            </li>
          ) : null}
        </ul>
      ) : null}
    </li>
  );
}

function InlineNameForm({
  label,
  initialValue = "",
  compact = false,
  pending,
  error,
  onCancel,
  onSubmit,
}: {
  label: string;
  initialValue?: string;
  compact?: boolean;
  pending: boolean;
  error: string | null;
  onCancel: () => void;
  onSubmit: (name: string) => void;
}) {
  const [value, setValue] = useState(initialValue);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  return (
    <form
      className={compact ? styles.inlineFormCompact : styles.inlineForm}
      aria-label={label}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(value);
      }}
    >
      <input
        ref={inputRef}
        className={styles.inlineInput}
        value={value}
        placeholder={label}
        disabled={pending}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") onCancel();
        }}
      />
      <div className={styles.inlineActions}>
        <Button type="submit" disabled={pending}>
          {pending ? "…" : "Save"}
        </Button>
        <Button type="button" disabled={pending} onClick={onCancel}>
          Cancel
        </Button>
      </div>
      {error ? <p className={styles.inlineError}>{error}</p> : null}
    </form>
  );
}

function PickCategoryProviderModal({
  target,
  providers,
  onClose,
  onAssigned,
}: {
  target: { id: string; name: string; defaultSupplierId: string | null };
  providers: ProviderOption[];
  onClose: () => void;
  onAssigned: () => void;
}) {
  const [supplierId, setSupplierId] = useState(target.defaultSupplierId ?? "");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const unchanged = (supplierId || null) === (target.defaultSupplierId ?? null);

  useEffect(() => {
    setSupplierId(target.defaultSupplierId ?? "");
    setError(null);
  }, [target.defaultSupplierId, target.id]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose, pending]);

  function assign(nextId: string | null) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await setCategoryDefaultSupplier(target.id, nextId);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        onAssigned();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to set provider");
      }
    });
  }

  return (
    <div className={styles.modalBackdrop} onClick={onClose} role="presentation">
      <div
        className={`${styles.modal} ${styles.modalAutocomplete}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.modalHeader}>
          <h2 id={titleId} className={styles.modalTitle}>
            Pick provider
          </h2>
          <button
            ref={closeRef}
            type="button"
            className={styles.modalClose}
            aria-label="Close"
            disabled={pending}
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div className={styles.modalBody}>
          <p className={styles.modalHint}>
            Default provider for <strong>{target.name}</strong>.
          </p>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Provider</span>
            <SupplierAutocomplete
              suppliers={providers}
              value={supplierId}
              onChange={(id) => {
                setSupplierId(id);
                setError(null);
              }}
              disabled={pending}
              emptyLabel="Type to search providers"
              embedList
              inputClassName={styles.select}
            />
          </label>
          {error ? <p className={styles.error}>{error}</p> : null}
          <div className={styles.modalActions}>
            {target.defaultSupplierId ? (
              <Button
                type="button"
                disabled={pending}
                onClick={() => assign(null)}
              >
                {pending ? "Saving…" : "Clear"}
              </Button>
            ) : null}
            <Button type="button" disabled={pending} onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={pending || !supplierId || unchanged}
              onClick={() => assign(supplierId)}
            >
              {pending ? "Saving…" : "Assign"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function MoveCategoryModal({
  target,
  parentOptions,
  onClose,
  onMoved,
}: {
  target: { id: string; name: string; parentId: string | null };
  parentOptions: ParentOption[];
  onClose: () => void;
  onMoved: () => void;
}) {
  const targetPath =
    parentOptions.find((row) => row.id === target.id)?.pathLabel ?? target.name;
  const blocked = new Set(
    parentOptions
      .filter(
        (option) =>
          option.id === target.id ||
          option.pathLabel === targetPath ||
          option.pathLabel.startsWith(`${targetPath} /`),
      )
      .map((option) => option.id),
  );

  const [parentId, setParentId] = useState(target.parentId ?? "");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const unchanged = (parentId || null) === (target.parentId ?? null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose, pending]);

  return (
    <div className={styles.modalBackdrop} onClick={onClose} role="presentation">
      <div
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.modalHeader}>
          <h2 id={titleId} className={styles.modalTitle}>
            Move {target.name}
          </h2>
          <button
            ref={closeRef}
            type="button"
            className={styles.modalClose}
            aria-label="Close"
            disabled={pending}
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div className={styles.modalBody}>
          <p className={styles.modalHint}>Choose a new parent, or top level.</p>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Parent</span>
            <select
              className={styles.select}
              value={parentId}
              disabled={pending}
              onChange={(event) => setParentId(event.target.value)}
              autoFocus
            >
              <option value="">Top level</option>
              {parentOptions
                .filter((option) => !blocked.has(option.id))
                .map((option) => (
                  <option key={option.id} value={option.id}>
                    {"—".repeat(option.depth)}
                    {option.depth > 0 ? " " : ""}
                    {option.name}
                  </option>
                ))}
            </select>
          </label>
          {error ? <p className={styles.error}>{error}</p> : null}
          <div className={styles.modalActions}>
            <Button type="button" disabled={pending} onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={pending || unchanged}
              onClick={() => {
                setError(null);
                startTransition(async () => {
                  try {
                    const result = await moveCategory(
                      target.id,
                      parentId.trim() ? parentId : null,
                    );
                    if (!result.ok) {
                      setError(result.error);
                      return;
                    }
                    onMoved();
                  } catch (err) {
                    setError(
                      err instanceof Error ? err.message : "Failed to move",
                    );
                  }
                });
              }}
            >
              {pending ? "Moving…" : "Move"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function DeleteCategoryModal({
  target,
  onClose,
  onDeleted,
}: {
  target: { id: string; name: string; hasChildren: boolean };
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [typed, setTyped] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const confirmed = typed.trim() === target.name.trim();

  useEffect(() => {
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose, pending]);

  return (
    <div className={styles.modalBackdrop} onClick={onClose} role="presentation">
      <div
        className={`${styles.modal} ${styles.modalDanger}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.modalHeader}>
          <h2
            id={titleId}
            className={`${styles.modalTitle} ${styles.modalTitleDanger}`}
          >
            Delete category
          </h2>
          <button
            ref={closeRef}
            type="button"
            className={styles.modalClose}
            aria-label="Close"
            disabled={pending}
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div className={styles.modalBody}>
          {target.hasChildren ? (
            <p className={styles.modalHint}>
              Remove or move subcategories before deleting this one.
            </p>
          ) : (
            <>
              <p className={styles.modalHint}>
                Type <strong>{target.name}</strong> to confirm deletion.
              </p>
              <input
                className={styles.dangerInput}
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                placeholder={target.name}
                disabled={pending}
                autoFocus
              />
              {error ? <p className={styles.error}>{error}</p> : null}
              <div className={styles.modalActions}>
                <Button type="button" disabled={pending} onClick={onClose}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  disabled={!confirmed || pending}
                  onClick={() => {
                    setError(null);
                    startTransition(async () => {
                      try {
                        const result = await removeCategory(target.id);
                        if (!result.ok) {
                          setError(result.error);
                          return;
                        }
                        onDeleted();
                      } catch (err) {
                        setError(
                          err instanceof Error
                            ? err.message
                            : "Failed to delete",
                        );
                      }
                    });
                  }}
                >
                  {pending ? "Deleting…" : "Delete permanently"}
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function PlusIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function MoreIcon() {
  return (
    <svg
      className={styles.rowMenuIcon}
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <circle cx="5" cy="12" r="1.75" />
      <circle cx="12" cy="12" r="1.75" />
      <circle cx="19" cy="12" r="1.75" />
    </svg>
  );
}

function SupplierIcon() {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 21h18" />
      <path d="M5 21V7l7-4 7 4v14" />
      <path d="M9 21v-6h6v6" />
      <path d="M9 10h.01" />
      <path d="M15 10h.01" />
    </svg>
  );
}

function FindChevron({
  direction,
}: {
  direction: "up" | "down" | "left" | "right";
}) {
  const rotation =
    direction === "up"
      ? "rotate(-90deg)"
      : direction === "down"
        ? "rotate(90deg)"
        : direction === "left"
          ? "rotate(180deg)"
          : "rotate(0deg)";
  return (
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
      style={{ transform: rotation }}
    >
      <path d="M9 18l6-6-6-6" />
    </svg>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{
        transform: open ? "rotate(90deg)" : "rotate(0deg)",
        transition: "transform 0.15s ease",
      }}
    >
      <path d="M9 18l6-6-6-6" />
    </svg>
  );
}
