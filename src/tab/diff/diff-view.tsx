import { useMemo, useRef } from "react";
import type { FileDiffMetadata } from "@pierre/diffs";
import { CodeView } from "@pierre/diffs/react";
import type { ChangedFile } from "../../domain/diff";
import type { DiffStyle } from "../state/use-diff-style";
import type { ReadingSession } from "../state/use-reading-session";
import { AddToChat } from "./add-to-chat";
import { renderCodeNotes } from "./code-notes";
import { listNotedLines, placeNotes, type CodeNote } from "./place-notes";
import { useCodeSelection } from "./use-code-selection";
import { CODE_FONT, METRICS, useDiffOptions } from "./use-diff-options";

const LAYOUT = {
  layout: { paddingTop: 0, paddingBottom: 96, gap: 0 },
  itemMetrics: METRICS,
} as const;

interface DiffViewProps {
  session: ReadingSession;
  file: ChangedFile;
  diff: FileDiffMetadata;
  diffStyle: DiffStyle;
}

/** One changed file in a pane of its own that scrolls. */
export function DiffView({ session, file, diff, diffStyle }: DiffViewProps) {
  const pane = useRef<HTMLDivElement>(null);
  const selected = useCodeSelection(pane);
  const { routes } = session.plan;
  const items = useMemo(
    () => [{ id: file.path, type: "diff" as const, fileDiff: diff, annotations: placeNotes(file, routes) }],
    [file, diff, routes],
  );
  const noted = useMemo(() => listNotedLines(file, routes), [file, routes]);
  const shared = useDiffOptions({ session, focus: null, noted, diffStyle, onRender: selected.restore });
  const options = useMemo(() => ({ ...LAYOUT, ...shared }), [shared]);
  return (
    <>
      <CodeView<CodeNote[]>
        containerRef={pane}
        items={items}
        className="min-h-0 flex-1 overflow-y-auto"
        style={CODE_FONT}
        options={options}
        renderAnnotation={(...[annotation]) => ("side" in annotation ? renderCodeNotes(annotation) : null)}
      />
      <AddToChat file={file} diff={diff} selected={selected} pane={pane} />
    </>
  );
}
