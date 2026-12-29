import { useCallback, useLayoutEffect, useMemo, useRef, type CSSProperties, type MouseEvent } from "react";
import type { ChangedFile } from "../../domain/diff";
import { useScrollAnchor } from "../components/page-scroller";
import type { ScrollAnchor } from "../components/scroll-anchor";
import type { Column } from "../diff/code-span";
import { findFold, type DiffItem, type Fold, type FoldPart } from "../diff/diff-items";
import type { FileDiff } from "../diff/file-diff";
import { listKeyRows, type FileNotes } from "../diff/place-notes";
import type { LineColors } from "../highlight/line-colors";
import { useCodePalette } from "../highlight/use-code-palette";
import type { DiffStyle } from "../state/use-diff-style";
import { DiffChunk } from "./diff-chunk";
import "./diff-viewer.css";
import { groupEntries, layOutLines } from "./screen-lines";
import { useCodeSelection, type CodeSelection } from "./use-code-selection";
import { useSideScroll } from "./use-side-scroll";

/** A row's vertical place: `offset` is its distance from the scroller's top edge. */
export interface RowAnchor {
  row: number;
  offset: number;
}

type ViewerNotes = Omit<FileNotes, "unplaced">;

interface DiffViewerProps {
  diff: FileDiff;
  items: readonly DiffItem[];
  colors: LineColors;
  notes?: ViewerNotes;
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
const NO_NOTES: ViewerNotes = { placed: [], keyRows: new Set(), waitingKeyRows: [] };

export function DiffViewer(props: DiffViewerProps) {
  const scrollAnchor = useScrollAnchor();
  return scrollAnchor && <Viewer {...props} scrollAnchor={scrollAnchor} />;
}

function Viewer({ scrollAnchor, ...props }: DiffViewerProps & { scrollAnchor: ScrollAnchor }) {
  const { diff, items, colors, layout, isWrapped, size = "normal", anchor = null, notes = NO_NOTES } = props;
  const { file, rows } = diff;
  const { scroller } = scrollAnchor;
  const root = useRef<HTMLDivElement>(null!);
  const palette = useCodePalette();
  const font = FONTS[size];
  const columns = useMemo(() => listColumns(layout, file), [layout, file]);
  const { entries, partners } = useMemo(
    () => layOutLines(rows, items, layout, notes.placed),
    [rows, items, layout, notes],
  );
  const chunks = useMemo(() => groupEntries(entries), [entries]);
  const keyRows = useMemo(() => listKeyRows(notes, items), [notes, items]);
  const { widths, widen, scrollBy, onScroll, register } = useSideScroll(root, columns, !isWrapped);
  const { reselect } = useCodeSelection({ root, scroller, diff, items, columns, scrollBy, onSelect: props.onSelect });

  // A chunk that is not drawn again keeps the callbacks it has, so they reach the latest handlers through a ref.
  const handlers = { widen, reselect, onOpenFold: props.onOpenFold };
  const latest = useRef(handlers);
  latest.current = handlers;
  const drawChunk = useCallback((chunk: Element) => {
    latest.current.widen(chunk);
    latest.current.reselect();
  }, []);
  const openFold = useCallback(
    (fold: Fold, part: FoldPart) => {
      scrollAnchor.holdAbove(root.current.querySelector(`[data-place="${fold.first}"]`)!);
      latest.current.onOpenFold?.(fold, part);
    },
    [scrollAnchor],
  );
  useLayoutEffect(() => {
    if (anchor !== null) scrollAnchor.jump(root.current, String(findShownRow(items, anchor.row)), anchor.offset);
    // The row is where the reader clicked before the diff appeared; it is not looked for again.
  }, [scrollAnchor, anchor]);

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
  const style = {
    ...palette,
    "--font-size": `${font.size}px`,
    "--line-height": `${font.line}px`,
    "--number-width": `${Math.max(String(Math.max(file.oldLines, file.newLines)).length, 2)}ch`,
    "--columns": columns.length,
  } as CSSProperties;
  return (
    <div
      ref={root}
      className="diff-viewer"
      style={style}
      data-wrapped={isWrapped || undefined}
      data-places
      onClick={press}
    >
      <div className={`diff-${layout}`}>
        {[...chunks].map(([key, list]) => (
          <DiffChunk
            key={`${layout} ${key}`}
            entries={list}
            diff={diff}
            colors={colors}
            partners={partners}
            columns={columns}
            keyRows={keyRows}
            onOpenFold={openFold}
            onDraw={drawChunk}
          />
        ))}
      </div>
      {isWrapped ? null : (
        <div className="diff-scroll-bars">
          {columns.map((column) => (
            <div
              key={column}
              data-column={column}
              ref={register(column)}
              onScroll={(event) => onScroll(column, event.currentTarget)}
            >
              <div style={{ width: `calc(${widths[column] ?? 0}px + 2ch)` }} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function findShownRow(items: readonly DiffItem[], row: number): number {
  return findFold(items, row)?.first ?? row;
}

/** A new or a deleted file has one column in either layout. */
function listColumns(layout: DiffStyle, { kind }: ChangedFile): Column[] {
  if (layout === "unified") return ["unified"];
  if (kind === "added") return ["new"];
  return kind === "deleted" ? ["old"] : ["old", "new"];
}
