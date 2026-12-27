import { memo } from "react";
import { wrapParts } from "./line-parts";
import type { LineToken } from "./use-line-tokens";

/** Follows the last line of a side that has no line break; it is wrapped with the line. */
export const UNTERMINATED_MARK = " ⊘ нет перевода строки";

/** Where a line goes on in the next screen line, offsets counted in the line and its mark, and the indent of the rest in columns. */
export interface Wrapping {
  breaks: readonly number[];
  hang: number;
}

/** A line of code, one block of the line height per screen line. */
export const CodeLine = memo(function CodeLine({ token, wrapping }: { token: LineToken; wrapping: Wrapping }) {
  const { row, side, isUnterminated, parts } = token;
  const { breaks, hang } = wrapping;
  const length = parts.reduce((sum, { text }) => sum + text.length, 0);
  const mark = isUnterminated ? UNTERMINATED_MARK : "";
  const lines = wrapParts(
    parts,
    breaks.filter((place) => place < length),
  );
  return (
    <div className="diff-code-line" data-row={row} data-side={side}>
      {[...breaks, length + mark.length].map((end, index) => {
        const start = breaks[index - 1] ?? 0;
        // The mark is drawn by CSS, so the offsets of a selection count only the characters of the line.
        const markPart = mark.slice(Math.max(start - length, 0), Math.max(end - length, 0));
        return (
          <div
            key={index}
            className="diff-wrapped-line"
            data-mark={markPart || undefined}
            style={index > 0 ? { paddingLeft: `${hang}ch` } : undefined}
          >
            {(lines[index] ?? []).map(({ text, isMarked, color, fontStyle = 0 }, part) => (
              <span
                key={part}
                className={isMarked ? "diff-code-mark" : undefined}
                style={{
                  color,
                  fontStyle: fontStyle & 1 ? "italic" : undefined,
                  fontWeight: fontStyle & 2 ? "bold" : undefined,
                  textDecoration: fontStyle & 4 ? "underline" : undefined,
                }}
              >
                {text}
              </span>
            ))}
          </div>
        );
      })}
    </div>
  );
});
