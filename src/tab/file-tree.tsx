import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import type { FileTreeOptions, FileTreeRowDecoration, GitStatusEntry } from "@pierre/trees";
import { FileTree as Tree, useFileTree } from "@pierre/trees/react";
import { experimental_useCodeTheme as useCodeTheme } from "@get-bb/plugin-sdk/app";
import type { ReadMarks } from "../domain/read-marks";
import { countDelta } from "../domain/route-files";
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
  "--trees-status-added-override": "var(--diff-added)",
  "--trees-status-deleted-override": "var(--diff-removed)",
  "--trees-status-modified-override": "var(--file-accent)",
  "--trees-status-renamed-override": "var(--file-accent)",
  "--trees-font-family-override": "var(--font-sans)",
  "--trees-font-size-override": "14px",
  "--trees-padding-inline-override": "8px",
} as CSSProperties;

interface FileTreeProps {
  files: PlannedFile[];
  current: PlannedFile;
  read: ReadMarks;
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
      return item && isFileRead(latest.current.read, item) ? { "data-read": "" } : undefined;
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
    model.restoreSelection([currentPath], currentPath);
    model.scrollToPath(currentPath, { focus: false, offset: "nearest" });
  }, [model, currentPath, entries]);
  useEffect(() => {
    if (model.getFileTreeContainer()) model.render({});
  }, [model, read]);

  return <Tree model={model} className="min-h-0 flex-1 pt-2" style={{ ...COLORS, colorScheme: mode }} />;
}

function decorateRow(item: PlannedFile, read: ReadMarks): FileTreeRowDecoration | null {
  const { read: done, total } = read.count(item.parts);
  const { added, removed } = countDelta([item]);
  const segments: { text: string; title: string; color?: string }[] = [];
  if (done > 0) {
    segments.push(
      done === total
        ? { text: "✓", title: "Прочитано" }
        : { text: `${done}/${total}`, title: "Прочитано в части маршрутов" },
    );
  }
  if (added > 0) segments.push({ text: `+${added}`, title: `Добавлено: ${added}`, color: "var(--diff-added)" });
  if (removed > 0) segments.push({ text: `−${removed}`, title: `Удалено: ${removed}`, color: "var(--diff-removed)" });
  if (segments.length === 0) return null;
  return {
    text: segments.map(({ text }) => text).join(" "),
    title: segments.map(({ title }) => title).join(", "),
    parts: segments,
  };
}
