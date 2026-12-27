import { useState } from "react";
import { useScroller } from "../components/page-scroller";
import { SelectionMenu } from "../components/selection-menu";
import { DiffViewer, type RowAnchor } from "../diff-viewer/diff-viewer";
import type { CodeSelection } from "../diff-viewer/use-code-selection";
import { useLineColors } from "../highlight/use-line-colors";
import type { DiffStyle } from "../state/use-diff-style";
import type { DiffItem, Fold, FoldPart } from "./diff-items";
import type { FileDiff } from "./file-diff";
import type { FileNotes } from "./place-notes";
import { quoteLines } from "./quote-lines";

interface DiffPaneProps {
  diff: FileDiff;
  items: readonly DiffItem[];
  layout: DiffStyle;
  notes?: FileNotes;
  isWrapped: boolean;
  size?: "normal" | "small";
  anchor?: RowAnchor | null;
  onOpenFold?(fold: Fold, part: FoldPart): void;
  onPress?(anchor: RowAnchor | null): void;
}

/** A diff whose code can be quoted in the chat. */
export function DiffPane(props: DiffPaneProps) {
  const { diff, items } = props;
  const colors = useLineColors(diff);
  const scroller = useScroller();
  const [selection, setSelection] = useState<CodeSelection | null>(null);
  return (
    <>
      <DiffViewer {...props} colors={colors} onSelect={setSelection} />
      {selection ? (
        <SelectionMenu
          anchor={selection.anchor}
          side={selection.side}
          boundary={scroller}
          readQuote={() => quoteLines(diff, items, selection)}
          onClose={() => {
            setSelection(null);
            document.getSelection()?.removeAllRanges();
          }}
        />
      ) : null}
    </>
  );
}
