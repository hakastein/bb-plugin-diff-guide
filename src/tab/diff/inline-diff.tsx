import { useCallback, useMemo, useRef } from "react";
import { VirtualizedFileDiff, type FileDiffMetadata } from "@pierre/diffs";
import { FileDiff, useVirtualizer } from "@pierre/diffs/react";
import type { ChangedFile } from "../../domain/diff";
import { parseChangedLine, type ChangedLine } from "../../domain/piece";
import type { DiffStyle } from "../state/use-diff-style";
import type { ReadingRoute } from "../state/reading-plan";
import type { ReadingSession } from "../state/use-reading-session";
import { AddToChat } from "./add-to-chat";
import { renderCodeNotes } from "./code-notes";
import { placeNotes, type CodeNote } from "./place-notes";
import { useCodeSelection } from "./use-code-selection";
import { CODE_FONT, LINE_HEIGHT, useDiffOptions } from "./use-diff-options";

export interface LineAnchor {
  line: ChangedLine;
  top: number;
}

interface InlineDiffProps {
  session: ReadingSession;
  route: ReadingRoute;
  file: ChangedFile;
  diff: FileDiffMetadata;
  diffStyle: DiffStyle;
  focus: ReadonlySet<ChangedLine> | null;
  anchor: LineAnchor | null;
}

const METRICS = { hunkLineCount: 50, lineHeight: LINE_HEIGHT, diffHeaderHeight: 0, spacing: 8 };

export function InlineDiff({ session, route, file, diff, diffStyle, focus, anchor }: InlineDiffProps) {
  const pane = useRef<HTMLDivElement>(null);
  const selected = useCodeSelection(pane);
  const { restore } = selected;
  const page = useVirtualizer();
  const pending = useRef(anchor);
  const onRender = useCallback(
    (root: ShadowRoot, view: object) => {
      restore(root);
      const scroller = page?.getRoot();
      if (pending.current === null || !(scroller instanceof HTMLElement)) return;
      const { line, top } = pending.current;
      const row = findRow(root, line);
      // Rows far from the screen are not in the page yet: their estimated place brings them there first.
      const now = row ? row.getBoundingClientRect().top : estimateTop(root, view, line);
      if (row || now === null) pending.current = null;
      if (now !== null) scroller.scrollTop += now - top;
    },
    [restore, page],
  );
  const { routes } = session.plan;
  const notes = useMemo(() => placeNotes(file, routes, route), [file, routes, route]);
  const options = useDiffOptions({ session, focus, diffStyle, onRender });
  return (
    <div ref={pane} className="overflow-clip rounded-md bg-background">
      <FileDiff<CodeNote[]>
        fileDiff={diff}
        options={options}
        metrics={METRICS}
        style={CODE_FONT}
        lineAnnotations={notes}
        renderAnnotation={renderCodeNotes}
      />
      <AddToChat file={file} diff={diff} selected={selected} pane={pane} />
    </div>
  );
}

function findRow(root: ShadowRoot, line: ChangedLine): Element | null {
  const [side, number] = parseChangedLine(line);
  const type = side === "new" ? "change-addition" : "change-deletion";
  return root.querySelector(`[data-line="${number}"][data-line-type^="${type}"]`);
}

function estimateTop({ host }: ShadowRoot, view: object, line: ChangedLine): number | null {
  if (!(view instanceof VirtualizedFileDiff)) return null;
  const [side, number] = parseChangedLine(line);
  const place = view.getLinePosition(number, side === "new" ? "additions" : "deletions");
  return place ? host.getBoundingClientRect().top + place.top : null;
}
