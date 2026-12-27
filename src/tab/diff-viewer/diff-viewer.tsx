import {
  Fragment,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";
import type { ChangedFile } from "../../domain/diff";
import type { Side } from "../../domain/piece";
import { useScrollAnchor } from "../components/page-scroller";
import type { ScrollAnchor, ViewerRows } from "../components/scroll-anchor";
import type { Column } from "../diff/code-span";
import type { DiffItem, Fold, FoldPart } from "../diff/diff-items";
import { getSide, readRow } from "../diff/diff-rows";
import type { FileDiff } from "../diff/file-diff";
import type { LineColors } from "../highlight/line-colors";
import { useCodePalette } from "../highlight/use-code-palette";
import type { DiffStyle } from "../state/use-diff-style";
import { CodeLine, UNTERMINATED_MARK, type Wrapping } from "./code-line";
import "./diff-viewer.css";
import { FoldRow } from "./fold-row";
import {
  FOLD_HEIGHT,
  findEntryAt,
  findRow,
  layOut,
  limitHang,
  measureColumns,
  wrapLine,
  type Layout,
} from "./line-layout";
import { layOutLines, type ScreenLine } from "./screen-lines";
import { useCodeSelection, type CodeSelection } from "./use-code-selection";
import { isUnterminated, useLineTokens } from "./use-line-tokens";
import { useSideScroll } from "./use-side-scroll";
import { useVisibleRange } from "./use-visible-range";

/** A row's vertical place: `offset` is its distance from the scroller's top edge. */
export interface RowAnchor {
  row: number;
  offset: number;
}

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

/** The width of the code font and of the viewer, in px. */
interface Metrics {
  width: number;
  character: number;
}

const FONTS = { normal: { size: 14, line: 22 }, small: { size: 13, line: 20 } };
const RULER = "0".repeat(100);
/** Columns of a gutter besides the digits of a number: `--number-width` + 3ch in the CSS. */
const GUTTER_PADDING = 3;
/** Columns of a code cell around its text: the padding of `.diff-code`. */
const CODE_PADDING = 2;
const UNWRAPPED: Wrapping = { breaks: [], hang: 0 };

/** Draws a diff inside a `PageScroller`. Only the entries near the screen are in the page. */
export function DiffViewer(props: DiffViewerProps) {
  const scrollAnchor = useScrollAnchor();
  return scrollAnchor && <Viewer {...props} scrollAnchor={scrollAnchor} />;
}

function Viewer({ scrollAnchor, ...props }: DiffViewerProps & { scrollAnchor: ScrollAnchor }) {
  const { diff, items, colors, layout, isWrapped, size = "normal", anchor = null } = props;
  const { file, rows, text } = diff;
  const { scroller } = scrollAnchor;
  const root = useRef<HTMLDivElement>(null!);
  const ruler = useRef<HTMLSpanElement>(null!);
  const pinned = useRef<readonly number[]>([]);
  const palette = useCodePalette();
  const font = FONTS[size];
  const metrics = useMetrics(root, ruler);

  const columns = useMemo(() => listColumns(layout, file), [layout, file]);
  const digits = Math.max(String(Math.max(file.oldLines, file.newLines)).length, 2);
  // Wrapped lines wait for the width of the viewer; unwrapped ones are laid out at once.
  const isReady = !isWrapped || metrics !== null;
  const wrapColumns = isWrapped && metrics ? fitText(metrics, columns.length, digits) : null;
  const { entries, partners } = useMemo(() => layOutLines(rows, items, layout), [rows, items, layout]);
  const wrapping = useMemo(() => createWrapping(diff, wrapColumns), [diff, wrapColumns]);
  const placed = useMemo(
    () =>
      layOut(isReady ? entries : [], (row) => {
        const lines = 1 + wrapping(row, getSide(rows[row]!)).breaks.length;
        return lines * font.line;
      }),
    [isReady, entries, wrapping, rows, font.line],
  );
  useAnchoredRows(scrollAnchor, root, placed, isReady ? anchor : null);

  const range = useVisibleRange(root, scrollAnchor, placed);
  const shown = new Set(pinned.current.map((row) => findRow(placed, row)).filter((index) => index >= 0));
  for (let index = range.from; index < Math.min(range.to, placed.entries.length); index++) shown.add(index);
  const drawn = [...shown].sort((a, b) => a - b);
  const lines = drawn.flatMap((index): ScreenLine[] => {
    const entry = placed.entries[index]!;
    return "line" in entry ? [entry.line] : [];
  });
  const findToken = useLineTokens({ diff, colors, partners, lines });
  const { scrollBy, onScroll, register } = useSideScroll(root, columns, !isWrapped);
  useCodeSelection({ root, scroller, diff, items, columns, pinned, scrollBy, onSelect: props.onSelect });

  const widths = useMemo(
    () => (isWrapped ? null : { old: measureWidth(text.old), new: measureWidth(text.new) }),
    [isWrapped, text],
  );
  const press = ({ target }: MouseEvent) => {
    if (props.onPress === undefined || document.getSelection()?.isCollapsed === false) return;
    const line =
      target instanceof Element ? target.closest(".diff-line")?.querySelector<HTMLElement>("[data-row]") : null;
    props.onPress(
      line
        ? {
            row: Number(line.dataset.row),
            offset: line.getBoundingClientRect().top - scroller.getBoundingClientRect().top,
          }
        : null,
    );
  };

  const drawCell = (column: Column, index: number | null) => {
    if (index === null) {
      return (
        <Fragment key={column}>
          <div className="diff-gutter diff-gutter-omit" />
          <div className="diff-code diff-code-omit" />
        </Fragment>
      );
    }
    const row = rows[index]!;
    const side: Side = column === "unified" ? getSide(row) : column;
    const kind = row.sign === "+" ? "insert" : row.sign === "-" ? "delete" : "normal";
    return (
      <Fragment key={column}>
        <div className={`diff-gutter diff-gutter-${kind}`}>{row[side]}</div>
        <div className={`diff-code diff-code-${kind}`}>
          <CodeLine token={findToken(index, side)} wrapping={wrapping(index, side)} />
        </div>
      </Fragment>
    );
  };
  const body = drawn.map((index) => {
    const entry = placed.entries[index]!;
    const top = placed.tops[index];
    if ("line" in entry) {
      const { line } = entry;
      return (
        <div key={entry.key} className="diff-line" style={{ top }}>
          {columns.map((column) => drawCell(column, column === "unified" ? (line.new ?? line.old) : line[column]))}
        </div>
      );
    }
    if ("notes" in entry) return null;
    const { fold } = entry;
    return (
      <div key={entry.key} className="diff-line diff-decoration" style={{ top, height: FOLD_HEIGHT }}>
        <FoldRow
          fold={fold}
          isFirst={fold.first === 0}
          isLast={fold.last === rows.length - 1}
          onOpen={(opened) => props.onOpenFold?.(fold, opened)}
        />
      </div>
    );
  });
  const style = {
    ...palette,
    "--font-size": `${font.size}px`,
    "--line-height": `${font.line}px`,
    "--number-width": `${digits}ch`,
    "--columns": columns.length,
  } as CSSProperties;
  return (
    <div ref={root} className="diff-viewer" style={style} data-wrapped={isWrapped || undefined} onClick={press}>
      <div className="diff-ruler" aria-hidden>
        <span ref={ruler}>{RULER}</span>
      </div>
      <div className={`diff-body diff-${layout}`} style={{ height: placed.height }}>
        {body}
      </div>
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

/** The width of the viewer and of a character of its font; null until the viewer is shown. A hidden viewer keeps the last. */
function useMetrics(root: RefObject<HTMLElement>, ruler: RefObject<HTMLElement>): Metrics | null {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  useLayoutEffect(() => {
    const read = () => {
      const width = root.current.getBoundingClientRect().width;
      const character = ruler.current.getBoundingClientRect().width / RULER.length;
      if (width === 0 || character === 0) return;
      setMetrics((known) => (known?.width === width && known.character === character ? known : { width, character }));
    };
    read();
    // The run of characters also changes its width when the code font arrives late or the page is zoomed.
    const observer = new ResizeObserver(() => flushSync(read));
    observer.observe(root.current);
    observer.observe(ruler.current);
    return () => observer.disconnect();
  }, [root, ruler]);
  return metrics;
}

/** The characters that fit in the text of a code cell. */
function fitText({ width, character }: Metrics, columns: number, digits: number): number {
  const perColumn = width / character / columns - digits - GUTTER_PADDING - CODE_PADDING;
  return Math.max(1, Math.floor(perColumn));
}

/** Wraps the cells of `diff` at `columns` characters, each once; null leaves them unwrapped. */
function createWrapping(diff: FileDiff, columns: number | null): (index: number, side: Side) => Wrapping {
  const known = new Map<string, Wrapping>();
  return (index, side) => {
    if (columns === null) return UNWRAPPED;
    const key = `${side} ${index}`;
    let found = known.get(key);
    if (found === undefined) {
      const row = diff.rows[index]!;
      const text = readRow(diff.text, row, side) + (isUnterminated(diff, row, side) ? UNTERMINATED_MARK : "");
      found = { breaks: wrapLine(text, columns), hang: limitHang(text, columns) };
      known.set(key, found);
    }
    return found;
  };
}

/** Keeps the scroll anchor on the rows of `placed`, and puts `anchor` at its height when it is given. */
function useAnchoredRows(
  scrollAnchor: ScrollAnchor,
  root: RefObject<HTMLElement>,
  placed: Layout,
  anchor: RowAnchor | null,
): void {
  const latest = useRef(placed);
  useLayoutEffect(() => scrollAnchor.register(root.current, readRows(latest)), [scrollAnchor, root]);
  // Updates `latest` before restoring, and restores before the jump, so both read the new layout.
  useLayoutEffect(() => {
    latest.current = placed;
    scrollAnchor.restore();
  }, [scrollAnchor, placed]);
  useLayoutEffect(() => {
    if (anchor !== null) scrollAnchor.jump(root.current, anchor.row, anchor.offset);
  }, [scrollAnchor, root, anchor]);
}

/** The rows of the latest layout, for the scroll anchor. */
function readRows(latest: RefObject<Layout>): ViewerRows {
  return {
    rowAt(y) {
      const layout = latest.current;
      let index = findEntryAt(layout, y);
      if (index < 0) return null;
      if (layout.tops[index]! < y && index + 1 < layout.entries.length) index++;
      const entry = layout.entries[index]!;
      if ("notes" in entry) return { row: entry.notes.row, top: layout.tops[index]! };
      const row = "fold" in entry ? entry.fold.first : (entry.line.old ?? entry.line.new)!;
      return { row, top: layout.tops[index]! };
    },
    topOf(row) {
      const index = findRow(latest.current, row);
      return index < 0 ? null : latest.current.tops[index]!;
    },
  };
}

/** A new or a deleted file has one column in either layout. */
function listColumns(layout: DiffStyle, { kind }: ChangedFile): Column[] {
  if (layout === "unified") return ["unified"];
  if (kind === "added") return ["new"];
  return kind === "deleted" ? ["old"] : ["old", "new"];
}

/** The width of the longest line in characters of the code font, with the padding of the code cell. */
function measureWidth(lines: readonly string[]): number {
  return lines.reduce((widest, line) => Math.max(widest, measureColumns(line) + CODE_PADDING), 0);
}
