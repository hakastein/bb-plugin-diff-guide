import { useMemo, useState } from "react";
import type { RowAnchor } from "../diff-viewer/use-window";
import type { DiffStyle } from "../state/use-diff-style";
import type { ReadingSession } from "../state/use-reading-session";
import { listChangedRows, listOpenedRows, toDiffItems } from "./diff-items";
import { DiffPane } from "./diff-pane";
import type { FileDiff } from "./file-diff";

interface FoldedDiffProps {
  session: ReadingSession;
  diff: FileDiff;
  layout: DiffStyle;
  anchor?: RowAnchor | null;
}

/** The changes of a file; a click opens the lines folded between them. */
export function FoldedDiff({ session, diff, layout, anchor }: FoldedDiffProps) {
  const { rows } = diff;
  const [opened, setOpened] = useState<ReadonlySet<number>>(new Set());
  const shown = useMemo(() => listChangedRows(rows), [rows]);
  const items = useMemo(() => toDiffItems(rows, shown.union(opened)), [rows, shown, opened]);
  return (
    <DiffPane
      diff={diff}
      items={items}
      layout={layout}
      isWrapped={session.isWrapped}
      anchor={anchor}
      onOpenFold={(fold, part) => setOpened((known) => known.union(new Set(listOpenedRows(fold, part))))}
    />
  );
}
