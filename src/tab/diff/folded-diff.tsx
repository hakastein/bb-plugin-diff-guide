import { useCallback, useMemo, useState } from "react";
import type { ChangedLine } from "../../domain/piece";
import type { RowAnchor } from "../diff-viewer/diff-viewer";
import { listOwners, type ReadingRoute } from "../state/reading-plan";
import type { DiffStyle } from "../state/use-diff-style";
import { listChangedRows, listOpenedRows, listRouteRows, toDiffItems, type Fold, type FoldPart } from "./diff-items";
import { DiffPane } from "./diff-pane";
import type { FileDiff } from "./file-diff";
import type { FileNotes } from "./place-notes";

interface FoldedDiffProps {
  routes: readonly ReadingRoute[];
  isWrapped: boolean;
  diff: FileDiff;
  layout: DiffStyle;
  notes?: FileNotes;
  /** The changed lines of the open route; without them the changes of all routes are shown. */
  routeLines?: readonly ChangedLine[];
  anchor?: RowAnchor | null;
  opened?: ReadonlySet<number>;
  onOpenRows?(rows: readonly number[]): void;
}

const EMPTY_ROWS: ReadonlySet<number> = new Set();

/** The changes of a file or of one route in it; a click opens the lines folded around them. */
export function FoldedDiff({
  routes,
  isWrapped,
  diff,
  layout,
  notes,
  routeLines,
  anchor,
  opened: controlledOpened,
  onOpenRows,
}: FoldedDiffProps) {
  const { rows, file } = diff;
  const [localOpened, setLocalOpened] = useState<ReadonlySet<number>>(EMPTY_ROWS);
  const opened = controlledOpened ?? localOpened;
  const shown = useMemo(
    () => (routeLines ? listRouteRows(rows, routeLines) : listChangedRows(rows)),
    [rows, routeLines],
  );
  const owned = useMemo(() => listOwners(routes, file.path).map(({ item }) => item.lines), [routes, file]);
  const items = useMemo(() => toDiffItems(rows, shown.union(opened), owned), [rows, shown, opened, owned]);
  const openFold = useCallback(
    (fold: Fold, part: FoldPart) => {
      const added = listOpenedRows(rows, fold, part);
      if (onOpenRows) onOpenRows(added);
      else setLocalOpened((known) => known.union(new Set(added)));
    },
    [rows, onOpenRows],
  );
  return (
    <DiffPane
      diff={diff}
      items={items}
      layout={layout}
      notes={notes}
      isWrapped={isWrapped}
      anchor={anchor}
      onOpenFold={openFold}
    />
  );
}
