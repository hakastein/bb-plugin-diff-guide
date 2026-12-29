import { Fragment, memo, useEffect, useLayoutEffect, useReducer, useRef, useState, type CSSProperties } from "react";
import type { Side } from "../../domain/piece";
import { NoteList } from "../components/note-list";
import { useScroller } from "../components/page-scroller";
import type { Column } from "../diff/code-span";
import type { Fold, FoldPart } from "../diff/diff-items";
import { getSide, readRow } from "../diff/diff-rows";
import { isUnterminated, type FileDiff } from "../diff/file-diff";
import { joinNotes, type CodeNote } from "../diff/place-notes";
import type { LineColors } from "../highlight/line-colors";
import { FoldRow } from "./fold-row";
import { splitLine } from "./line-parts";
import type { Entry } from "./screen-lines";
import { markWords } from "./word-marks";

const UNTERMINATED_MARK = " ⊘ нет перевода строки";
const SIDES: readonly Side[] = ["old", "new"];
/** A chunk gets its colors and word marks when it first comes this near the screen. */
const MARGIN = "1500px 0px";

export interface DiffChunkProps {
  entries: readonly Entry[];
  diff: FileDiff;
  colors: LineColors;
  partners: ReadonlyMap<number, number>;
  columns: readonly Column[];
  keyRows: ReadonlySet<number>;
  onOpenFold(fold: Fold, part: FoldPart): void;
  onDraw(chunk: Element): void;
}

export const DiffChunk = memo(function DiffChunk(props: DiffChunkProps) {
  const { entries, diff, colors, partners, columns, keyRows, onOpenFold, onDraw } = props;
  const { rows } = diff;
  const box = useRef<HTMLDivElement>(null!);
  const scroller = useScroller();
  const [isNear, setNear] = useState(false);
  const [, repaint] = useReducer((count: number) => count + 1, 0);
  useEffect(() => {
    if (isNear) return;
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && setNear(true), {
      root: scroller,
      rootMargin: MARGIN,
    });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [isNear, scroller]);
  // We subscribe before the browser gets a turn, because colors that arrive in between would never be drawn.
  useLayoutEffect(() => {
    if (!isNear) return;
    return colors.subscribe((side, { from, to }) => {
      const isHere = entries.some((entry) => {
        const index = "line" in entry ? entry.line[side] : null;
        return index !== null && rows[index]![side] >= from && rows[index]![side] <= to;
      });
      if (isHere) repaint();
    });
  }, [isNear, colors, entries, rows]);
  useLayoutEffect(() => onDraw(box.current));

  const drawText = (index: number, side: Side) => {
    const row = rows[index]!;
    const text = readRow(diff.text, row, side);
    if (!isNear) return text;
    const partner = partners.get(index);
    const other = partner === undefined ? null : readRow(diff.text, rows[partner]!);
    const marks =
      other === null ? [] : markWords(side === "old" ? { old: text, new: other } : { old: other, new: text })[side];
    return splitLine(text, colors.find(side, row[side]), marks).map(
      ({ text: part, isMarked, color, fontStyle = 0 }, key) => (
        <span
          key={key}
          className={isMarked ? "diff-code-mark" : undefined}
          style={{
            color,
            fontStyle: fontStyle & 1 ? "italic" : undefined,
            fontWeight: fontStyle & 2 ? "bold" : undefined,
            textDecoration: fontStyle & 4 ? "underline" : undefined,
          }}
        >
          {part}
        </span>
      ),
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
    const side = column === "unified" ? getSide(row) : column;
    const kind = row.sign === "+" ? "insert" : row.sign === "-" ? "delete" : "normal";
    const isKey = keyRows.has(index) && (row.sign !== " " || column !== "old");
    return (
      <Fragment key={column}>
        <div className={`diff-gutter diff-gutter-${kind}`} data-noted={isKey || undefined}>
          {row[side]}
        </div>
        <div className={`diff-code diff-code-${kind}`}>
          <div
            className="diff-code-line"
            data-row={index}
            data-side={side}
            data-mark={isUnterminated(diff, row, side) ? UNTERMINATED_MARK : undefined}
            style={{ "--indent": measureIndent(readRow(diff.text, row, side)) } as CSSProperties}
          >
            {drawText(index, side)}
          </div>
        </div>
      </Fragment>
    );
  };
  return (
    <div ref={box} className="diff-chunk">
      {entries.map((entry) => {
        if ("line" in entry) {
          const { old, new: added } = entry.line;
          return (
            <div
              key={entry.key}
              className="diff-line"
              data-place={[old, added].filter((row) => row !== null).join(" ")}
            >
              {columns.map((column) => drawCell(column, column === "unified" ? (added ?? old) : entry.line[column]))}
            </div>
          );
        }
        if ("notes" in entry) {
          const { notes } = entry;
          return (
            <div
              key={entry.key}
              className="diff-line diff-notes"
              data-place={`notes-${notes.row}`}
              data-over-fold={"overFold" in notes || undefined}
            >
              {"overFold" in notes
                ? drawNotes("fold", notes.overFold)
                : columns.length === 1
                  ? drawNotes("both", joinNotes([...notes.cells.old, ...notes.cells.new]))
                  : SIDES.map((side) => drawNotes(side, notes.cells[side]))}
            </div>
          );
        }
        const { fold } = entry;
        return (
          <div key={entry.key} className="diff-line diff-decoration" data-place={fold.first}>
            <FoldRow
              fold={fold}
              isFirst={fold.first === 0}
              isLast={fold.last === rows.length - 1}
              onOpen={(part) => onOpenFold(fold, part)}
            />
          </div>
        );
      })}
    </div>
  );
}, isSameChunk);

/**
 * We compare keys, because opening a fold lists all entries anew. We compare partners too, because the fold can hold
 * the partner of a removed line that is already drawn, and the words of that line must then be marked. We compare which
 * lines are key lines, because the fold can bring the note of a line that is already drawn, and that line must then get
 * its stripe.
 */
function isSameChunk({ entries: before, ...a }: DiffChunkProps, { entries: after, ...b }: DiffChunkProps): boolean {
  const isSameKey = (row: number | null) => row === null || a.keyRows.has(row) === b.keyRows.has(row);
  return (
    before.length === after.length &&
    before.every(
      (entry, index) =>
        entry.key === after[index]!.key &&
        a.partners.get(entry.row) === b.partners.get(entry.row) &&
        (!("line" in entry) || (isSameKey(entry.line.old) && isSameKey(entry.line.new))),
    ) &&
    a.diff === b.diff &&
    a.colors === b.colors &&
    a.columns === b.columns
  );
}

function drawNotes(key: string, notes: readonly CodeNote[]) {
  return notes.length === 0 ? (
    <div key={key} className="diff-note-gap" />
  ) : (
    <Fragment key={key}>
      <div className="diff-gutter diff-note" data-noted />
      <div className="diff-note">
        <NoteList notes={notes} className="px-3 py-1.5" />
      </div>
    </Fragment>
  );
}

function measureIndent(text: string): number {
  return /^[ \t]*/.exec(text)![0].replaceAll("\t", "    ").length;
}
