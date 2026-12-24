import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import type { FileTreeOptions, GitStatusEntry } from "@pierre/trees";
import { FileTree as Tree, useFileTree } from "@pierre/trees/react";
import { experimental_useCodeTheme as useCodeTheme } from "@get-bb/plugin-sdk/app";
import type { FileLines, ReadLines } from "../domain/read-lines";
import treeStyles from "./file-tree.css" with { type: "text" };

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
  "--trees-status-added-override": "var(--diff-added)",
  "--trees-status-deleted-override": "var(--diff-removed)",
  "--trees-status-modified-override": "var(--subtle-foreground)",
  "--trees-status-renamed-override": "var(--subtle-foreground)",
  "--trees-font-family-override": "var(--font-sans)",
  "--trees-font-size-override": "14px",
  "--trees-padding-inline-override": "8px",
} as CSSProperties;

interface FileTreeProps {
  files: FileLines[];
  current: FileLines;
  read: ReadLines;
  onOpen(path: string): void;
}

export function FileTree({ files, current, read, onOpen }: FileTreeProps) {
  const { mode } = useCodeTheme();
  const byPath = new Map(files.map((item) => [item.file.path, item]));
  const key = JSON.stringify(files.map(({ file }): GitStatusEntry => ({ path: file.path, status: file.kind })));
  const entries = useMemo((): GitStatusEntry[] => JSON.parse(key), [key]);
  const currentPath = current.file.path;
  /** The tree keeps the callbacks it was created with. */
  const latest = useRef({ byPath, read, currentPath, onOpen });
  latest.current = { byPath, read, currentPath, onOpen };
  const closedFolders = useRef(new Set<string>());

  const { model } = useFileTree({
    ...FIXED_OPTIONS,
    paths: entries.map(({ path }) => path),
    onExpandedChange(folder, isOpen) {
      if (isOpen) closedFolders.current.delete(folder);
      else closedFolders.current.add(folder);
    },
    onSelectionChange(selected) {
      const [path = ""] = selected;
      if (selected.length === 1 && latest.current.byPath.has(path)) {
        if (path !== latest.current.currentPath) latest.current.onOpen(path);
      } else {
        model.restoreSelection([latest.current.currentPath], latest.current.currentPath);
      }
    },
    getRowAttributes({ path }) {
      const item = latest.current.byPath.get(path);
      return item && latest.current.read.hasAll([item]) ? { "data-read": "" } : undefined;
    },
    renderRowDecoration({ item: { path } }) {
      const item = latest.current.byPath.get(path);
      if (item === undefined) return null;
      if (latest.current.read.hasAll([item])) return { text: "✓", title: "Прочитано" };
      const lines = latest.current.read.count([item]);
      return lines.total === 0 ? null : { text: `${lines.total - lines.read}`, title: "Не прочитано строк" };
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
    model.restoreSelection([currentPath], currentPath);
    model.scrollToPath(currentPath, { focus: false, offset: "nearest" });
  }, [model, currentPath, entries]);
  useEffect(() => {
    if (model.getFileTreeContainer()) model.render({});
  }, [model, read]);

  return <Tree model={model} className="min-h-0 flex-1 pt-2" style={{ ...COLORS, colorScheme: mode }} />;
}
