import { memo, useEffect, useMemo, useRef, type CSSProperties, type MouseEvent } from "react";
import type { FileTreeOptions, FileTreeRowDecoration, GitStatusEntry } from "@pierre/trees";
import { FileTree as Tree, useFileTree } from "@pierre/trees/react";
import { experimental_useCodeTheme as useCodeTheme } from "@get-bb/plugin-sdk/app";
import type { ReadMarks } from "../domain/read-marks";
import { countDelta } from "../domain/route-files";
import { FILE_COLORS } from "./labels";
import treeStyles from "./file-tree.css" with { type: "text" };
import type { PlannedFile } from "./state/reading-plan";
import { isFileRead } from "./state/use-reading-session";

const FIXED_OPTIONS = {
  flattenEmptyDirectories: true,
  initialExpansion: "open",
  stickyFolders: true,
  icons: { set: "standard", colored: false },
  itemHeight: 28,
  density: 0.8,
  search: true,
  searchBlurBehavior: "keep",
  fileTreeSearchMode: "hide-non-matches",
  labels: {
    searchPlaceholder: "Найти файл",
    gitStatusTitles: { added: "Новый", deleted: "Удалён", modified: "Изменён", renamed: "Переименован" },
  },
  unsafeCSS: treeStyles,
} as const satisfies Partial<FileTreeOptions>;

const COLORS = {
  "--trees-bg-override": "var(--sidebar)",
  "--trees-bg-muted-override": "var(--accent)",
  "--trees-fg-override": "var(--foreground)",
  "--trees-fg-muted-override": "var(--subtle-foreground)",
  "--trees-selected-bg-override": "var(--accent)",
  "--trees-selected-fg-override": "var(--foreground)",
  "--trees-selected-focused-border-color-override": "var(--ring)",
  "--trees-focus-ring-color-override": "var(--ring)",
  "--trees-border-color-override": "var(--border)",
  "--trees-search-bg-override": "var(--background)",
  "--trees-search-font-weight-override": "400",
  "--trees-status-added-override": FILE_COLORS.added,
  "--trees-status-deleted-override": FILE_COLORS.deleted,
  "--trees-status-modified-override": FILE_COLORS.modified,
  "--trees-status-renamed-override": FILE_COLORS.renamed,
  "--trees-font-family-override": "var(--font-sans)",
  "--trees-font-size-override": "14px",
  "--trees-padding-inline-override": "8px",
} as CSSProperties;

interface FileTreeProps {
  files: PlannedFile[];
  activePath: string | null;
  read: ReadMarks;
  onOpen(path: string): void;
}

function sameEntries(prev: readonly GitStatusEntry[], files: readonly PlannedFile[]): boolean {
  return (
    prev.length === files.length &&
    files.every(({ file }, index) => prev[index]!.path === file.path && prev[index]!.status === file.kind)
  );
}

function useStableEntries(files: readonly PlannedFile[]): GitStatusEntry[] {
  const prevRef = useRef<GitStatusEntry[]>([]);
  const entries = useMemo(
    () =>
      sameEntries(prevRef.current, files)
        ? prevRef.current
        : files.map(({ file }): GitStatusEntry => ({ path: file.path, status: file.kind })),
    [files],
  );
  useEffect(() => {
    prevRef.current = entries;
  }, [entries]);
  return entries;
}

export const FileTree = memo(function FileTree({ files, activePath, read, onOpen }: FileTreeProps) {
  const { mode } = useCodeTheme();
  const byPath = useMemo(() => new Map(files.map((item) => [item.file.path, item])), [files]);
  const entries = useStableEntries(files);
  const visibleActivePath = activePath !== null && byPath.has(activePath) ? activePath : null;
  /** The tree keeps the callbacks it was created with. */
  const latest = useRef({ byPath, read, visibleActivePath, onOpen });
  latest.current = { byPath, read, visibleActivePath, onOpen };
  const closedFolders = useRef(new Set<string>());

  const { model } = useFileTree({
    ...FIXED_OPTIONS,
    paths: entries.map(({ path }) => path),
    getRowAttributes(row) {
      return row.kind === "file" ? { "data-file": row.path } : null;
    },
    onExpandedChange(folder, isOpen) {
      if (isOpen) closedFolders.current.delete(folder);
      else closedFolders.current.add(folder);
    },
    onSelectionChange(selected) {
      const [path = ""] = selected;
      if (selected.length === 1 && latest.current.byPath.has(path)) {
        if (path !== latest.current.visibleActivePath) latest.current.onOpen(path);
      } else {
        const active = latest.current.visibleActivePath;
        model.restoreSelection(active === null ? [] : [active], active);
      }
    },
    renderRowDecoration({ item: { path } }) {
      const item = latest.current.byPath.get(path);
      if (item === undefined) return null;
      return decorateRow(item, latest.current.read);
    },
  });

  useEffect(() => {
    model.resetPaths(entries.map(({ path }) => path));
    for (const folder of [...closedFolders.current]) {
      const item = model.getItem(folder);
      if (item && "collapse" in item) item.collapse();
    }
    model.setGitStatus(entries);
  }, [model, entries]);
  useEffect(() => {
    if (visibleActivePath === null) {
      model.restoreSelection([], null);
    } else {
      model.restoreSelection([visibleActivePath], visibleActivePath);
      model.scrollToPath(visibleActivePath, { focus: false, offset: "nearest" });
    }
  }, [model, visibleActivePath, entries]);
  useEffect(() => {
    if (model.getFileTreeContainer()) model.render({});
  }, [model, read]);

  // Re-clicking an already-selected file does not emit `onSelectionChange`, so capture it before the shadow-DOM click.
  const reopenSelected = (event: MouseEvent<HTMLElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const row = event.nativeEvent
      .composedPath()
      .find((node): node is Element => node instanceof Element && node.hasAttribute("data-file"));
    const path = row?.getAttribute("data-file");
    if (!path) return;
    const selected = model.getSelectedPaths();
    if (selected.length === 1 && selected[0] === path) onOpen(path);
  };

  return (
    <Tree
      model={model}
      onClickCapture={reopenSelected}
      className="min-h-0 flex-1 pt-2"
      style={{ ...COLORS, colorScheme: mode }}
    />
  );
});

function decorateRow(item: PlannedFile, read: ReadMarks): FileTreeRowDecoration | null {
  const { read: done, total } = read.count(item.parts);
  const { added, removed } = countDelta([item]);
  const segments: { text: string; title: string; color?: string }[] = [];
  if (isFileRead(read, item)) segments.push({ text: "✓", title: "Прочитано" });
  else if (done > 0) segments.push({ text: `${done}/${total}`, title: "Прочитано в части маршрутов" });
  if (added > 0) segments.push({ text: `+${added}`, title: `Добавлено: ${added}`, color: "var(--diff-added)" });
  if (removed > 0) segments.push({ text: `−${removed}`, title: `Удалено: ${removed}`, color: "var(--diff-removed)" });
  if (segments.length === 0) return null;
  return {
    text: segments.map(({ text }) => text).join(" "),
    title: segments.map(({ title }) => title).join(", "),
    parts: segments,
  };
}
