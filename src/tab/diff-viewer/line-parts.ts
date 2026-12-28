import type { LineTokens } from "../highlight/line-colors";
import type { TextRange } from "./word-marks";

/** Characters of a line that look the same. */
export interface LinePart {
  text: string;
  isMarked: boolean;
  color?: string;
  /** The bits of Shiki: 1 is italic, 2 is bold, 4 is underlined. */
  fontStyle?: number;
}

export function splitLine(text: string, colors: LineTokens | undefined, marks: readonly TextRange[]): LinePart[] {
  const edges = marks.flatMap(({ from, to }) => [from, to]);
  const parts: LinePart[] = [];
  let start = 0;
  for (const { content, color, fontStyle } of colors ?? [{ content: text, color: undefined, fontStyle: undefined }]) {
    const end = start + content.length;
    for (const edge of [...edges.filter((place) => place > start && place < end), end]) {
      if (edge === start) continue;
      const isMarked = marks.some(({ from, to }) => start >= from && start < to);
      parts.push({ text: text.slice(start, edge), isMarked, color, fontStyle });
      start = edge;
    }
  }
  return parts;
}
