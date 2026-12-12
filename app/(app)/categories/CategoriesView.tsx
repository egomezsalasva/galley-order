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
import { Button, PageHeader } from "@/components/ui";
import { flattenCategoryTree } from "@/lib/categories-store";
import type { ProductCategory, ProductCategoryTreeNode } from "@/lib/types";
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
}: {
  tree: ProductCategoryTreeNode[];
  providers: ProviderOption[];
  parentOptions: ParentOption[];
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<DraftMode>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [providerPendingId, setProviderPendingId] = useState<string | null>(
    null,
  );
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
  const findInputRef = useRef<HTMLInputElement>(null);

  const flatRows = useMemo(() => flattenCategoryTree(tree), [tree]);
  const parentById = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const row of flatRows) map.set(row.id, row.parentId);
    return map;
  }, [flatRows]);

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

  function setProvider(categoryId: string, supplierId: string | null) {
    setError(null);
    setProviderPendingId(categoryId);
    startTransition(async () => {
      try {
        const result = await setCategoryDefaultSupplier(categoryId, supplierId);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to set provider");
      } finally {
        setProviderPendingId(null);
      }
    });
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
    <>
      <PageHeader
        title="Categories"
        actions={
          <>
            <div className={styles.findBar} role="search">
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
          </>
        }
      />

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
                providerPendingId={providerPendingId}
                findQuery={findQuery}
                matchIds={matchIds}
                activeMatchId={activeMatchId}
                collapsedIds={collapsedIds}
                searchExpandedIds={searchExpandedIds}
                searchCollapsedIds={searchCollapsedIds}
                searchOpenIds={searchOpenIds}
                searching={searching}
                onToggleCollapsed={toggleCollapsed}
                onSetProvider={setProvider}
                onStartCreate={(parentId) => {
                  setError(null);
                  setDraft({ kind: "create", parentId });
                }}
                onStartRename={(id, name) => {
                  setError(null);
                  setDraft({ kind: "rename", id, name });
                }}
                onStartMove={(target) => {
                  setError(null);
                  setMoveTarget(target);
                }}
                onCancelDraft={() => {
                  setDraft(null);
                  setError(null);
                }}
                onSubmitDraft={submitDraft}
                onDelete={(target) => setDeleteTarget(target)}
              />
            ))}
          </ul>
        ) : null}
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
    </>
  );
}

function CategoryNode({
  node,
  depth,
  draft,
  pending,
  error,
  providers,
  providerPendingId,
  findQuery,
  matchIds,
  activeMatchId,
  collapsedIds,
  searchExpandedIds,
  searchCollapsedIds,
  searchOpenIds,
  searching,
  onToggleCollapsed,
  onSetProvider,
  onStartCreate,
  onStartRename,
  onStartMove,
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
  providerPendingId: string | null;
  findQuery: string;
  matchIds: string[];
  activeMatchId: string | null;
  collapsedIds: Set<string>;
  searchExpandedIds: Set<string>;
  searchCollapsedIds: Set<string>;
  searchOpenIds: Set<string>;
  searching: boolean;
  onToggleCollapsed: (id: string) => void;
  onSetProvider: (categoryId: string, supplierId: string | null) => void;
  onStartCreate: (parentId: string) => void;
  onStartRename: (id: string, name: string) => void;
  onStartMove: (target: {
    id: string;
    name: string;
    parentId: string | null;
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
  const providerBusy = providerPendingId === node.id;
  const isMatch = matchIds.includes(node.id);
  const isActiveMatch = activeMatchId === node.id;

  return (
    <li className={styles.node}>
      <div
        className={`${styles.row}${isMatch ? ` ${styles.rowMatch}` : ""}${
          isActiveMatch ? ` ${styles.rowMatchActive}` : ""
        }`}
        data-category-id={node.id}
        style={{ paddingLeft: `${0.85 + depth * 1.15}rem` }}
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
            <span className={styles.treeName}>
              {highlightName(node.name, findQuery)}
            </span>
            <label className={styles.providerField}>
              <span className={styles.providerLabel}>Provider</span>
              <select
                className={styles.providerSelect}
                aria-label={`Default provider for ${node.name}`}
                value={node.defaultSupplierId ?? ""}
                disabled={providerBusy || providers.length === 0}
                onChange={(event) => {
                  const next = event.target.value.trim();
                  onSetProvider(node.id, next.length > 0 ? next : null);
                }}
              >
                <option value="">
                  {providers.length === 0 ? "No providers" : "None"}
                </option>
                {providers.map((provider) => (
                  <option key={provider.id} value={provider.id}>
                    {provider.name}
                  </option>
                ))}
              </select>
            </label>
            <div className={styles.rowActions}>
              <button
                type="button"
                className={styles.iconAction}
                title="Add subcategory"
                aria-label={`Add subcategory under ${node.name}`}
                onClick={() => {
                  if (!open) onToggleCollapsed(node.id);
                  onStartCreate(node.id);
                }}
              >
                <PlusIcon />
              </button>
              <button
                type="button"
                className={styles.iconAction}
                title="Rename"
                aria-label={`Rename ${node.name}`}
                onClick={() => onStartRename(node.id, node.name)}
              >
                <PencilIcon />
              </button>
              <button
                type="button"
                className={styles.iconAction}
                title="Move"
                aria-label={`Move ${node.name}`}
                onClick={() =>
                  onStartMove({
                    id: node.id,
                    name: node.name,
                    parentId: node.parentId,
                  })
                }
              >
                <MoveIcon />
              </button>
              <button
                type="button"
                className={`${styles.iconAction} ${styles.iconActionDanger}`}
                title={hasChildren ? "Remove subcategories first" : "Delete"}
                aria-label={`Delete ${node.name}`}
                disabled={hasChildren}
                onClick={() =>
                  onDelete({
                    id: node.id,
                    name: node.name,
                    hasChildren,
                  })
                }
              >
                <TrashIcon />
              </button>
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
                  providerPendingId={providerPendingId}
                  findQuery={findQuery}
                  matchIds={matchIds}
                  activeMatchId={activeMatchId}
                  collapsedIds={collapsedIds}
                  searchExpandedIds={searchExpandedIds}
                  searchCollapsedIds={searchCollapsedIds}
                  searchOpenIds={searchOpenIds}
                  searching={searching}
                  onToggleCollapsed={onToggleCollapsed}
                  onSetProvider={onSetProvider}
                  onStartCreate={onStartCreate}
                  onStartRename={onStartRename}
                  onStartMove={onStartMove}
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

function PencilIcon() {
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
    >
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function MoveIcon() {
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
    >
      <path d="M5 9l-3 3 3 3" />
      <path d="M9 5l3-3 3 3" />
      <path d="M15 19l-3 3-3-3" />
      <path d="M19 9l3 3-3 3" />
      <path d="M2 12h20" />
      <path d="M12 2v20" />
    </svg>
  );
}

function TrashIcon() {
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
    >
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M19 6l-1 14H6L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  );
}

function FindChevron({ direction }: { direction: "up" | "down" }) {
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
      style={{
        transform: direction === "up" ? "rotate(-90deg)" : "rotate(90deg)",
      }}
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
