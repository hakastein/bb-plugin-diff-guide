import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { FileDiffMetadata, OnDiffLineClickProps, OnLineClickProps } from "@pierre/diffs";
import { CodeView, type CodeViewHandle, type CodeViewReactOptions } from "@pierre/diffs/react";
import { experimental_useCodeTheme as useCodeTheme } from "@get-bb/plugin-sdk/app";
import { hasChangedLines, type ChangedFile } from "../../domain/diff";
import type { ChangedLine } from "../../domain/piece";
import { Notice } from "../components/notice";
import { describeError, describeUnchangedFile } from "../labels";
import type { Place, Stop } from "../state/reading-plan";
import { getDiffKey, useFileDiff } from "../state/use-file-diff";
import type { ReadingSession } from "../state/use-reading-session";
import { AddToChat } from "./add-to-chat";
import { listBlockLines } from "./changed-block";
import diffStyles from "./diff-view.css" with { type: "text" };
import { reachesHiddenLines } from "./hidden-lines";
import { paintRows, type Highlight } from "./paint-rows";
import { SHOWN_CONTEXT } from "./parse-file-patch";
import { useCodeSelection } from "./use-code-selection";

const LINE_HEIGHT = 22;
const CODE_FONT = { "--diffs-font-size": "14px", "--diffs-line-height": `${LINE_HEIGHT}px` } as CSSProperties;
const FIXED_OPTIONS = {
  layout: { paddingTop: 8, paddingBottom: 96, gap: 0 },
  itemMetrics: { lineHeight: LINE_HEIGHT },
  disableFileHeader: true,
  diffIndicators: "none",
  hunkSeparators: "line-info",
  unsafeCSS: diffStyles,
} as const;

/** Space left above the code the pane scrolls to. */
const SCROLL_MARGIN = 44;

interface DiffViewProps {
  session: ReadingSession;
  file: ChangedFile;
  /** The place being read: the code of its step stands out and the pane scrolls to its stop. */
  place: Place | null;
}

/** One changed file in a pane of its own that scrolls. */
export function DiffView(props: DiffViewProps) {
  if (!hasChangedLines(props.file)) return <Notice>{describeUnchangedFile(props.file)}</Notice>;
  return <LoadedDiff key={getDiffKey(props.session.plan.guide.id, props.file)} {...props} />;
}

function LoadedDiff(props: DiffViewProps) {
  const { data, error } = useFileDiff(props.session.plan.guide.id, props.file);
  if (error !== null) return <Notice isError>{describeError(error)}</Notice>;
  if (data === null) return <Notice>Загрузка…</Notice>;
  return <DiffPane {...props} diff={data} />;
}

function DiffPane({ session, file, place, diff }: DiffViewProps & { diff: FileDiffMetadata }) {
  const { mode } = useCodeTheme();
  const pane = useRef<HTMLDivElement>(null);
  const view = useRef<CodeViewHandle<undefined, undefined>>(null);
  const selected = useCodeSelection(pane);
  const { restore } = selected;
  const { read, mark, isWrapped, diffStyle } = session;
  const items = useMemo(() => [{ id: file.path, type: "diff" as const, fileDiff: diff }], [file.path, diff]);
  const ownStops = useMemo(() => place?.step.stops.filter((stop) => stop.file === file) ?? [], [place, file]);
  const step = useMemo(() => place && highlight(ownStops), [place, ownStops]);
  const stop = place?.stop ?? null;

  const start = stop && findStart(stop);
  const lineNumber = start?.lineNumber;
  const side = start?.side;
  /** The viewer drops a request to scroll that comes before its first render. */
  const [isRendered, setRendered] = useState(false);
  useEffect(() => {
    if (lineNumber === undefined || side === undefined || !isRendered) return;
    const line = { type: "line", id: file.path, lineNumber, side } as const;
    view.current?.scrollTo({ ...line, align: "start", offset: SCROLL_MARGIN, behavior: "instant" });
  }, [file.path, lineNumber, side, isRendered]);

  const options = useMemo((): CodeViewReactOptions<undefined, undefined> => {
    /** Marks the changed block around a line; in a step, only the part that belongs to the clicked stop. */
    const toggleBlock = (line: ChangedLine) => {
      const own = ownStops.find((candidate) => candidate.lines.includes(line));
      const lines = listBlockLines(file, line).filter((other) => own?.lines.includes(other) ?? true);
      mark([{ file, lines }], !read.hasAll([{ file, lines }]));
    };
    return {
      ...FIXED_OPTIONS,
      themeType: mode,
      diffStyle,
      expandUnchanged: step !== null && reachesHiddenLines(file, step.pieces, SHOWN_CONTEXT),
      overflow: isWrapped ? "wrap" : "scroll",
      onPostRender(node: HTMLElement) {
        if (node.shadowRoot === null) return;
        setRendered(true);
        paintRows(node.shadowRoot, { step, isWrapped, isRead: (line) => read.hasLine(file.path, line) });
        restore(node.shadowRoot);
      },
      onLineNumberClick(line: OnLineClickProps | OnDiffLineClickProps) {
        if (!("lineType" in line)) return;
        if (line.lineType === "change-addition") toggleBlock(`+${line.lineNumber}`);
        if (line.lineType === "change-deletion") toggleBlock(`-${line.lineNumber}`);
      },
    };
  }, [mode, file, step, ownStops, isWrapped, diffStyle, read, mark, restore]);
  return (
    <>
      <CodeView
        ref={view}
        containerRef={pane}
        items={items}
        className="min-h-0 flex-1 overflow-y-auto"
        style={CODE_FONT}
        options={options}
      />
      <AddToChat file={file} diff={diff} selected={selected} pane={pane} />
    </>
  );
}

function highlight(stops: readonly Stop[]): Highlight {
  return { pieces: stops.flatMap((stop) => stop.pieces), lines: new Set(stops.flatMap((stop) => stop.lines)) };
}

interface LineTarget {
  lineNumber: number;
  side: "additions" | "deletions";
}

/** The first line of a stop; a whole file starts with its first change. */
function findStart({ pieces, lines }: Stop): LineTarget | null {
  const range = pieces[0]?.lines;
  if (range) return { lineNumber: range.from, side: range.side === "new" ? "additions" : "deletions" };
  const [first] = lines;
  if (first === undefined) return null;
  return { lineNumber: Number(first.slice(1)), side: first.startsWith("+") ? "additions" : "deletions" };
}
