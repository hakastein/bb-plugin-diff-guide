import { useMemo, useRef, type CSSProperties, type MouseEvent, type ReactElement } from "react";
import { Decoration, Diff, Hunk, type ChangeData, type HunkData, type RenderGutter } from "react-diff-view";
import type { ChangedFile } from "../../domain/diff";
import { useScroller } from "../components/page-scroller";
import type { Column } from "../diff/code-span";
import type { DiffItem, Fold, FoldPart } from "../diff/diff-items";
import { readRow } from "../diff/diff-rows";
import type { FileDiff } from "../diff/file-diff";
import type { LineColors } from "../highlight/line-colors";
import { useCodePalette } from "../highlight/use-code-palette";
import type { DiffStyle } from "../state/use-diff-style";
import "./diff-viewer.css";
import { FoldRow } from "./fold-row";
import type { RowAnchor } from "./reading-place";
import { layOutLines, type ScreenLine } from "./screen-lines";
import { useCodeSelection, type CodeSelection } from "./use-code-selection";
import { renderLine, useLineTokens } from "./use-line-tokens";
import { useReadingPlace } from "./use-reading-place";
import { useSideScroll } from "./use-side-scroll";
import { useWindow } from "./use-window";

export type { RowAnchor } from "./reading-place";

interface DiffViewerProps {
  diff: FileDiff;
  items: readonly DiffItem[];
  colors: LineColors;
  layout: DiffStyle;
  isWrapped: boolean;
  size?: "normal" | "small";
  /** A row to put at this height of the screen when the diff appears. */
  anchor?: RowAnchor | null;
  onOpenFold?(fold: Fold, part: FoldPart): void;
  /** Null when the selection is dropped. */
  onSelect(selection: CodeSelection | null): void;
  /** A click that selects nothing; the anchor is the clicked row. */
  onPress?(anchor: RowAnchor | null): void;
}

const FONTS = { normal: { size: 14, line: 22 }, small: { size: 13, line: 20 } };
const DIFF_TYPES = { added: "add", deleted: "delete", modified: "modify", renamed: "modify" } as const;

/** Draws a diff inside a `PageScroller`. Only the lines of a long diff that are near the screen are in the page. */
export function DiffViewer(props: DiffViewerProps) {
  const scroller = useScroller();
  return scroller && <Viewer {...props} scroller={scroller} />;
}

function Viewer({ scroller, ...props }: DiffViewerProps & { scroller: HTMLElement }) {
  const { diff, items, colors, layout, isWrapped, size = "normal", anchor = null } = props;
  const { file, rows, text } = diff;
  const root = useRef<HTMLDivElement>(null!);
  const pinned = useRef<readonly number[]>([]);
  const palette = useCodePalette();
  const font = FONTS[size];

  const columns = useMemo(() => listColumns(layout, file), [layout, file]);
  const { segments, partners } = useMemo(() => layOutLines(rows, items, layout), [rows, items, layout]);
  const hunks = useMemo(
    () => segments.map((segment) => ("lines" in segment ? toHunkData(diff, segment.lines) : null)),
    [diff, segments],
  );
  const { shown, isWindowed, locateRow } = useWindow({
    root,
    scroller,
    segments,
    lineHeight: font.line,
    isWrapped,
    pinned,
  });
  useReadingPlace({ root, scroller, anchor, layout, isWrapped, locateRow });
  const lines = shown.flatMap((part) => {
    const segment = "index" in part ? segments[part.index] : undefined;
    return segment && "lines" in segment ? segment.lines : [];
  });
  const tokens = useLineTokens({ diff, colors, partners, layout, lines });
  const { scrollBy, onScroll, register } = useSideScroll(root, columns, !isWrapped);
  useCodeSelection({ root, scroller, diff, items, columns, pinned, scrollBy, onSelect: props.onSelect });

  const widths = useMemo(
    () => (isWrapped ? null : { old: measureWidth(text.old), new: measureWidth(text.new) }),
    [isWrapped, text],
  );
  const press = ({ target }: MouseEvent) => {
    if (props.onPress === undefined || document.getSelection()?.isCollapsed === false) return;
    const line = target instanceof Element ? target.closest("tr")?.querySelector<HTMLElement>("[data-row]") : null;
    props.onPress(
      line
        ? {
            row: Number(line.dataset.row),
            offset: line.getBoundingClientRect().top - scroller.getBoundingClientRect().top,
          }
        : null,
    );
  };

  const body = shown.map((part): ReactElement => {
    if ("gap" in part) {
      return (
        <Decoration key={`gap ${part.before}`}>
          <div style={{ height: part.gap }} />
        </Decoration>
      );
    }
    const segment = segments[part.index]!;
    if (!("fold" in segment)) return <Hunk key={segment.key} hunk={hunks[part.index]!} />;
    const { fold } = segment;
    return (
      <Decoration key={segment.key}>
        <FoldRow
          fold={fold}
          isFirst={fold.first === 0}
          isLast={fold.last === rows.length - 1}
          onOpen={(opened) => props.onOpenFold?.(fold, opened)}
        />
      </Decoration>
    );
  });
  const digits = String(Math.max(file.oldLines, file.newLines)).length;
  const style = {
    ...palette,
    "--font-size": `${font.size}px`,
    "--line-height": `${font.line}px`,
    "--number-width": `${Math.max(digits, 2)}ch`,
  } as CSSProperties;
  return (
    <div
      ref={root}
      className="diff-viewer"
      style={style}
      data-wrapped={isWrapped || undefined}
      data-windowed={isWindowed || undefined}
      onClick={press}
    >
      <Diff
        viewType={layout}
        diffType={DIFF_TYPES[file.kind]}
        hunks={[]}
        tokens={tokens}
        renderToken={renderLine}
        renderGutter={layout === "unified" ? renderNumber : undefined}
      >
        {() => body}
      </Diff>
      {widths ? (
        <div className="diff-scroll-bars">
          {columns.map((column) => (
            <div key={column} ref={register(column)} onScroll={(event) => onScroll(column, event.currentTarget)}>
              <div style={{ width: `${column === "unified" ? Math.max(widths.old, widths.new) : widths[column]}ch` }} />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** The library draws a new or a deleted file in one column. */
function listColumns(layout: DiffStyle, { kind }: ChangedFile): Column[] {
  if (layout === "unified") return ["unified"];
  if (kind === "added") return ["new"];
  return kind === "deleted" ? ["old"] : ["old", "new"];
}

/** One column of numbers for both sides: the old number of a removed line, the new number of any other. */
const renderNumber: RenderGutter = ({ change, side }) => {
  if (side === "old") return null;
  return change.type === "normal" ? change.newLineNumber : change.lineNumber;
};

function toHunkData(diff: FileDiff, lines: readonly ScreenLine[]): HunkData {
  const changes = lines.flatMap((line) =>
    [...new Set([line.old, line.new])].flatMap((row) => toChange(diff, row) ?? []),
  );
  return { content: "", oldStart: 0, newStart: 0, oldLines: 0, newLines: 0, changes };
}

function toChange({ rows, text }: FileDiff, index: number | null): ChangeData | null {
  if (index === null) return null;
  const row = rows[index]!;
  const content = readRow(text, row);
  if (row.sign === "+") return { type: "insert", isInsert: true, lineNumber: row.new, content };
  if (row.sign === "-") return { type: "delete", isDelete: true, lineNumber: row.old, content };
  return { type: "normal", isNormal: true, oldLineNumber: row.old, newLineNumber: row.new, content };
}

const WIDE =
  /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]|\p{Extended_Pictographic}/gu;

/** The width of the longest line in characters of the code font. */
function measureWidth(lines: readonly string[]): number {
  return lines.reduce(
    (widest, line) => Math.max(widest, line.replaceAll("\t", "    ").replace(WIDE, "  ").length + 2),
    0,
  );
}
