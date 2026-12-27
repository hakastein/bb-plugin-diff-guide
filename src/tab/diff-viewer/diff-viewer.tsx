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
import { NoteList } from "../components/note-list";
import { useScrollAnchor } from "../components/page-scroller";
import type { ScrollAnchor } from "../components/scroll-anchor";
import type { Column } from "../diff/code-span";
import type { DiffItem, Fold, FoldPart } from "../diff/diff-items";
import { getSide, readRow } from "../diff/diff-rows";
import type { FileDiff } from "../diff/file-diff";
import { joinNotes, type CodeNote, type FileNotes } from "../diff/place-notes";
import type { LineColors } from "../highlight/line-colors";
import { useCodePalette } from "../highlight/use-code-palette";
import type { DiffStyle } from "../state/use-diff-style";
import { CodeLine, UNTERMINATED_MARK, type Wrapping } from "./code-line";
import "./diff-viewer.css";
import { FoldRow } from "./fold-row";
import { FOLD_HEIGHT, findRow, layOut, limitHang, measureColumns, wrapLine, type WidthOf } from "./line-layout";
import { findSpot, findSpotTop, type SpotLayout } from "./reading-spot";
import { layOutLines, type Entry, type ScreenLine } from "./screen-lines";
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
  notes?: Pick<FileNotes, "placed" | "keyRows">;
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

interface Metrics {
  width: number;
  /** The width of `0` in the code font in px. */
  character: number;
  widthOf: WidthOf;
}

const FONTS = { normal: { size: 14, line: 22 }, small: { size: 13, line: 20 } };
const RULER = "0".repeat(100);
/** Columns of a gutter besides the digits of a number: `--number-width` + 3ch in the CSS. */
const GUTTER_PADDING = 3;
/** Columns of a code cell around its text: the padding of `.diff-code`. */
const CODE_PADDING = 2;
const NO_NOTES: Pick<FileNotes, "placed" | "keyRows"> = { placed: [], keyRows: new Set() };
const SIDES: readonly Side[] = ["old", "new"];
const UNWRAPPED: Wrapping = { breaks: [], hang: 0 };
/** Stands in for the widths of the code font until the viewer is shown. */
const ONE_COLUMN: WidthOf = () => 1;

/** Draws a diff inside a `PageScroller`. Only the entries near the screen and all the notes are in the page. */
export function DiffViewer(props: DiffViewerProps) {
  const scrollAnchor = useScrollAnchor();
  return scrollAnchor && <Viewer {...props} scrollAnchor={scrollAnchor} />;
}

function Viewer({ scrollAnchor, ...props }: DiffViewerProps & { scrollAnchor: ScrollAnchor }) {
  const { diff, items, colors, layout, isWrapped, size = "normal", anchor = null, notes = NO_NOTES } = props;
  const { file, rows } = diff;
  const { scroller } = scrollAnchor;
  const root = useRef<HTMLDivElement>(null!);
  const ruler = useRef<HTMLSpanElement>(null!);
  const pinned = useRef<readonly number[]>([]);
  const palette = useCodePalette();
  const font = FONTS[size];
  const metrics = useMetrics(root, ruler);
  const widthOf = metrics?.widthOf ?? ONE_COLUMN;

  const columns = useMemo(() => listColumns(layout, file), [layout, file]);
  const digits = Math.max(String(Math.max(file.oldLines, file.newLines)).length, 2);
  // Wrapped lines wait for the width of the viewer; unwrapped ones are laid out at once.
  const isReady = !isWrapped || metrics !== null;
  const wrapColumns = isWrapped && metrics ? fitText(metrics, columns.length, digits) : null;
  const { entries, partners } = useMemo(
    () => layOutLines(rows, items, layout, notes.placed),
    [rows, items, layout, notes],
  );
  const noteHeights = useNoteHeights(root, entries, columns, metrics?.width);
  const wrapping = useMemo(() => createWrapping(diff, wrapColumns, widthOf), [diff, wrapColumns, widthOf]);
  const placed = useMemo((): SpotLayout => {
    const breaksOf = (row: number) => wrapping(row, getSide(rows[row]!)).breaks;
    const heightOf = (row: number) => (1 + breaksOf(row).length) * font.line;
    return { ...layOut(isReady ? entries : [], heightOf, noteHeights), lineHeight: font.line, breaksOf };
  }, [isReady, entries, wrapping, rows, font.line, noteHeights]);
  const noteIndexes = useMemo(
    () => placed.entries.flatMap((entry, index) => ("notes" in entry ? [index] : [])),
    [placed.entries],
  );
  useAnchoredRows(scrollAnchor, root, placed, isReady ? anchor : null);

  const range = useVisibleRange(root, scrollAnchor, placed);
  const shown = new Set(pinned.current.map((row) => findRow(placed, row)).filter((index) => index >= 0));
  for (let index = range.from; index < Math.min(range.to, placed.entries.length); index++) shown.add(index);
  // Notes are measured in the page, so all of them stay there.
  for (const index of noteIndexes) shown.add(index);
  const drawn = [...shown].sort((a, b) => a - b);
  const lines = drawn.flatMap((index): ScreenLine[] => {
    const entry = placed.entries[index]!;
    return "line" in entry ? [entry.line] : [];
  });
  const findToken = useLineTokens({ diff, colors, partners, lines });
  const { scrollBy, onScroll, register } = useSideScroll(root, columns, !isWrapped);
  useCodeSelection({ root, scroller, diff, items, columns, pinned, scrollBy, onSelect: props.onSelect });

  const widths = useMemo(
    () => (isWrapped ? null : { old: measureWidth(diff, "old", widthOf), new: measureWidth(diff, "new", widthOf) }),
    [isWrapped, diff, widthOf],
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
    const isKey = notes.keyRows.has(index) && (row.sign !== " " || column !== "old");
    return (
      <Fragment key={column}>
        <div className={`diff-gutter diff-gutter-${kind}`} data-noted={isKey || undefined}>
          {row[side]}
        </div>
        <div className={`diff-code diff-code-${kind}`}>
          <CodeLine token={findToken(index, side)} wrapping={wrapping(index, side)} />
        </div>
      </Fragment>
    );
  };
  const drawNotes = (key: string, shownNotes: readonly CodeNote[]) =>
    shownNotes.length === 0 ? (
      <div key={key} className="diff-note-gap" />
    ) : (
      <Fragment key={key}>
        <div className="diff-gutter diff-note" data-noted />
        <div className="diff-note">
          <NoteList notes={shownNotes} className="px-3 py-1.5" />
        </div>
      </Fragment>
    );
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
    if ("notes" in entry) {
      const { notes: above } = entry;
      const isOverFold = "overFold" in above;
      return (
        <div
          key={entry.key}
          className="diff-line diff-notes"
          data-key={entry.key}
          data-over-fold={isOverFold || undefined}
          style={{ top }}
        >
          {isOverFold
            ? drawNotes("fold", above.overFold)
            : columns.length === 1
              ? drawNotes("both", joinNotes([...above.cells.old, ...above.cells.new]))
              : SIDES.map((side) => drawNotes(side, above.cells[side]))}
        </div>
      );
    }
    const { fold } = entry;
    return (
      <div key={entry.key} className="diff-line diff-decoration" style={{ top, height: FOLD_HEIGHT }}>
        <FoldRow
          fold={fold}
          isFirst={fold.first === 0}
          isLast={fold.last === rows.length - 1}
          onOpen={(opened) => {
            scrollAnchor.holdAbove(root.current, { row: fold.first, start: 0 });
            props.onOpenFold?.(fold, opened);
          }}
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

function useMetrics(root: RefObject<HTMLElement>, ruler: RefObject<HTMLElement>): Metrics | null {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  useLayoutEffect(() => {
    const read = () => {
      const width = root.current.getBoundingClientRect().width;
      const character = ruler.current.getBoundingClientRect().width / RULER.length;
      // A hidden viewer has no width; it keeps the last one, so that it is shown again without a new layout.
      if (width === 0 || character === 0) return;
      setMetrics((known) => {
        if (known?.character !== character) return { width, character, widthOf: createWidthOf(root.current) };
        return known.width === width ? known : { ...known, width };
      });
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

/** Asks the code font of `root`, or the font the browser falls back to, for the width of each character once. */
function createWidthOf(root: HTMLElement): WidthOf {
  const canvas = document.createElement("canvas").getContext("2d")!;
  const { fontSize, fontFamily } = getComputedStyle(root);
  canvas.font = `${fontSize} ${fontFamily}`;
  const column = canvas.measureText("0").width;
  const known = new Map<string, number>();
  return (char) => {
    if (char.length === 1 && char >= " " && char <= "~") return 1;
    let width = known.get(char);
    if (width === undefined) {
      width = canvas.measureText(char).width / column;
      known.set(char, width);
    }
    return width;
  };
}

function fitText({ width, character }: Metrics, columns: number, digits: number): number {
  const perColumn = width / character / columns - digits - GUTTER_PADDING - CODE_PADDING;
  return Math.max(1, Math.floor(perColumn));
}

function createWrapping(
  diff: FileDiff,
  columns: number | null,
  widthOf: WidthOf,
): (index: number, side: Side) => Wrapping {
  const known = new Map<string, Wrapping>();
  return (index, side) => {
    if (columns === null) return UNWRAPPED;
    const key = `${side} ${index}`;
    let found = known.get(key);
    if (found === undefined) {
      const row = diff.rows[index]!;
      const text = readRow(diff.text, row, side) + (isUnterminated(diff, row, side) ? UNTERMINATED_MARK : "");
      found = { breaks: wrapLine(text, columns, widthOf), hang: limitHang(text, columns) };
      known.set(key, found);
    }
    return found;
  };
}

/** The heights of the drawn notes in px by the keys of their entries. A hidden viewer keeps the last. */
function useNoteHeights(
  root: RefObject<HTMLElement>,
  entries: readonly Entry[],
  columns: readonly Column[],
  width: number | undefined,
): ReadonlyMap<string, number> {
  const [heights, setHeights] = useState<ReadonlyMap<string, number>>(new Map());
  useLayoutEffect(() => {
    const notes = [...root.current.querySelectorAll<HTMLElement>(".diff-notes")];
    const read = () => {
      const measured = notes
        .map((note) => [note.dataset.key!, note.getBoundingClientRect().height] as const)
        .filter(([, height]) => height > 0);
      setHeights((known) =>
        measured.every(([key, height]) => known.get(key) === height) ? known : new Map([...known, ...measured]),
      );
    };
    // We measure here too, because the observer reports after `scroll`: the anchor would record a place by old heights.
    read();
    const observer = new ResizeObserver(() => flushSync(read));
    for (const note of notes) observer.observe(note);
    return () => observer.disconnect();
  }, [root, entries, columns, width]);
  return heights;
}

/** Keeps the scroll anchor on the rows of `placed`, and puts `anchor` at its height when it is given. */
function useAnchoredRows(
  scrollAnchor: ScrollAnchor,
  root: RefObject<HTMLElement>,
  placed: SpotLayout,
  anchor: RowAnchor | null,
): void {
  const latest = useRef(placed);
  useLayoutEffect(
    () =>
      scrollAnchor.register(root.current, {
        spotAt: (y, limit) => findSpot(latest.current, y, limit),
        topOf: (spot) => findSpotTop(latest.current, spot),
      }),
    [scrollAnchor, root],
  );
  // Updates `latest` before restoring, and restores before the jump, so both read the new layout.
  useLayoutEffect(() => {
    latest.current = placed;
    scrollAnchor.restore();
  }, [scrollAnchor, placed]);
  useLayoutEffect(() => {
    if (anchor !== null) scrollAnchor.jump(root.current, { row: anchor.row, start: 0 }, anchor.offset);
  }, [scrollAnchor, root, anchor]);
}

/** A new or a deleted file has one column in either layout. */
function listColumns(layout: DiffStyle, { kind }: ChangedFile): Column[] {
  if (layout === "unified") return ["unified"];
  if (kind === "added") return ["new"];
  return kind === "deleted" ? ["old"] : ["old", "new"];
}

function measureWidth({ text, unterminated }: FileDiff, side: Side, widthOf: WidthOf): number {
  const lines = text[side];
  const last = unterminated.has(side) ? measureColumns((lines.at(-1) ?? "") + UNTERMINATED_MARK, widthOf) : 0;
  return lines.reduce((widest, line) => Math.max(widest, measureColumns(line, widthOf)), last) + CODE_PADDING;
}
