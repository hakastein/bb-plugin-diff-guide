import { useMemo, useRef, type CSSProperties } from "react";
import { FileDiff } from "@pierre/diffs/react";
import { experimental_useCodeTheme as useCodeTheme } from "@get-bb/plugin-sdk/app";
import { countShownLines } from "../../domain/piece";
import { describeError } from "../labels";
import type { KeyCodePiece } from "../state/reading-plan";
import type { ReadingSession } from "../state/use-reading-session";
import { useFileDiff } from "../state/use-file-diff";
import { AddToChat } from "./add-to-chat";
import { cutPiece } from "./cut-piece";
import diffStyles from "./diff-view.css" with { type: "text" };
import { useCodeSelection } from "./use-code-selection";
import { useSeenLines } from "./use-seen-lines";

const LINE_HEIGHT = 20;
const CODE_FONT = {
  "--diffs-font-size": "13px",
  "--diffs-line-height": `${LINE_HEIGHT}px`,
  "--diffs-gap-block": "4px",
  "--diffs-overflow-override": "hidden",
  "--diffs-scrollbar-gutter-override": "0px",
} as CSSProperties;

const METRICS = { hunkLineCount: 50, lineHeight: LINE_HEIGHT, diffHeaderHeight: 0, spacing: 4 };

/** A few lines of the diff, as they are now. */
export function KeyCode({ session, piece }: { session: ReadingSession; piece: KeyCodePiece }) {
  const { file, lines } = piece;
  const pane = useRef<HTMLDivElement>(null);
  useSeenLines(pane, file, session);
  const selected = useCodeSelection(pane);
  const { mode } = useCodeTheme();
  const { data, error } = useFileDiff(session.plan.guide.id, file);
  const diff = useMemo(() => data && cutPiece(file, data, lines), [data, file, lines]);
  const options = useMemo(
    () =>
      ({
        themeType: mode,
        diffStyle: "unified",
        disableFileHeader: true,
        diffIndicators: "none",
        hunkSeparators: "simple",
        overflow: "wrap",
        unsafeCSS: diffStyles,
      }) as const,
    [mode],
  );
  if (error !== null) return <p className="text-[13px] leading-5 text-destructive">{describeError(error)}</p>;
  return (
    <div
      ref={pane}
      className="overflow-hidden rounded-md bg-background"
      style={{ minHeight: countShownLines(file, { file: file.path, lines }) * LINE_HEIGHT }}
    >
      {diff ? <FileDiff fileDiff={diff} options={options} metrics={METRICS} style={CODE_FONT} /> : null}
      {data ? <AddToChat file={file} diff={data} selected={selected} /> : null}
    </div>
  );
}
