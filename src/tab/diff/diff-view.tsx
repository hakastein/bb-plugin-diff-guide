import { useMemo, useRef } from "react";
import type { FileDiffMetadata } from "@pierre/diffs";
import { CodeView } from "@pierre/diffs/react";
import type { ChangedFile } from "../../domain/diff";
import type { DiffStyle } from "../state/use-diff-style";
import type { ReadingSession } from "../state/use-reading-session";
import { AddToChat } from "./add-to-chat";
import { useCodeSelection } from "./use-code-selection";
import { CODE_FONT, LINE_HEIGHT, useDiffOptions } from "./use-diff-options";

const LAYOUT = {
  layout: { paddingTop: 8, paddingBottom: 96, gap: 0 },
  itemMetrics: { lineHeight: LINE_HEIGHT },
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
  const items = useMemo(() => [{ id: file.path, type: "diff" as const, fileDiff: diff }], [file.path, diff]);
  const shared = useDiffOptions({ session, focus: null, diffStyle, onRender: selected.restore });
  const options = useMemo(() => ({ ...LAYOUT, ...shared }), [shared]);
  return (
    <>
      <CodeView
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
