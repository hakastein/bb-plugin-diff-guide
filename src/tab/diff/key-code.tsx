import { useMemo } from "react";
import { countShownLines } from "../../domain/piece";
import type { RowAnchor } from "../diff-viewer/diff-viewer";
import { describeError } from "../labels";
import type { KeyCodePiece } from "../state/reading-plan";
import { useFileDiff } from "../state/use-file-diff";
import type { ReadingSession } from "../state/use-reading-session";
import { listPieceItems } from "./diff-items";
import { DiffPane } from "./diff-pane";

const LINE_HEIGHT = 20;

interface KeyCodeProps {
  session: ReadingSession;
  piece: KeyCodePiece;
  onPress(anchor: RowAnchor | null): void;
}

/** A few lines of the diff, as they are now. */
export function KeyCode({ session, piece, onPress }: KeyCodeProps) {
  const { file, lines } = piece;
  const { data: diff, error } = useFileDiff(session.plan.guide.id, file);
  const items = useMemo(() => (diff ? listPieceItems(diff.rows, lines) : []), [diff, lines]);
  if (error !== null) return <p className="text-[13px] leading-5 text-destructive">{describeError(error)}</p>;
  return (
    <div
      className="overflow-hidden rounded-md bg-background py-1"
      style={{ minHeight: countShownLines(file, { file: file.path, lines }) * LINE_HEIGHT }}
    >
      {diff ? <DiffPane diff={diff} items={items} layout="unified" isWrapped size="small" onPress={onPress} /> : null}
    </div>
  );
}
