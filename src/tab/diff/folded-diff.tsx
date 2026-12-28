import { useMemo, useState } from "react";
import type { ChangedLine } from "../../domain/piece";
import type { RowAnchor } from "../diff-viewer/diff-viewer";
import { listOwners } from "../state/reading-plan";
import type { DiffStyle } from "../state/use-diff-style";
import type { ReadingSession } from "../state/use-reading-session";
import { listChangedRows, listOpenedRows, listRouteRows, toDiffItems } from "./diff-items";
import { DiffPane } from "./diff-pane";
import type { FileDiff } from "./file-diff";
import type { FileNotes } from "./place-notes";

interface FoldedDiffProps {
  session: ReadingSession;
  diff: FileDiff;
  layout: DiffStyle;
  notes?: FileNotes;
  /** The changed lines of the open route; without them the changes of all routes are shown. */
  routeLines?: readonly ChangedLine[];
  anchor?: RowAnchor | null;
}

/** The changes of a file or of one route in it; a click opens the lines folded around them. */
export function FoldedDiff({ session, diff, layout, notes, routeLines, anchor }: FoldedDiffProps) {
  const { rows, file } = diff;
  const { routes } = session.plan;
  const [opened, setOpened] = useState<ReadonlySet<number>>(new Set());
  const shown = useMemo(
    () => (routeLines ? listRouteRows(rows, routeLines) : listChangedRows(rows)),
    [rows, routeLines],
  );
  const owned = useMemo(() => listOwners(routes, file.path).map(({ item }) => item.lines), [routes, file]);
  const items = useMemo(() => toDiffItems(rows, shown.union(opened), owned), [rows, shown, opened, owned]);
  return (
    <DiffPane
      diff={diff}
      items={items}
      layout={layout}
      notes={notes}
      isWrapped={session.isWrapped}
      anchor={anchor}
      onOpenFold={(fold, part) => setOpened((known) => known.union(new Set(listOpenedRows(rows, fold, part))))}
    />
  );
}
