import { useMemo, type CSSProperties } from "react";
import type { OnDiffLineClickProps, OnLineClickProps } from "@pierre/diffs";
import type { FileDiffProps } from "@pierre/diffs/react";
import { experimental_useCodeTheme as useCodeTheme } from "@get-bb/plugin-sdk/app";
import type { ChangedFile } from "../../domain/diff";
import type { ChangedLine } from "../../domain/piece";
import type { DiffStyle } from "../state/use-diff-style";
import type { ReadingSession } from "../state/use-reading-session";
import { listBlockLines } from "./changed-block";
import diffStyles from "./diff-view.css" with { type: "text" };
import { paintRows } from "./paint-rows";

export const LINE_HEIGHT = 22;
export const CODE_FONT = { "--diffs-font-size": "14px", "--diffs-line-height": `${LINE_HEIGHT}px` } as CSSProperties;

const FIXED_OPTIONS = {
  disableFileHeader: true,
  diffIndicators: "none",
  hunkSeparators: "line-info",
  unsafeCSS: diffStyles,
} as const;

interface DiffOptionsInput {
  session: ReadingSession;
  file: ChangedFile;
  diffStyle: DiffStyle;
  onRender(root: ShadowRoot, view: object): void;
}

type DiffOptions = NonNullable<FileDiffProps<undefined, undefined>["options"]>;

export function useDiffOptions({ session, file, diffStyle, onRender }: DiffOptionsInput) {
  const { mode } = useCodeTheme();
  const { read, mark, isWrapped } = session;
  return useMemo(() => {
    const toggleBlock = (clicked: ChangedLine) => {
      const lines = listBlockLines(file, clicked);
      mark([{ file, lines }], !read.hasAll([{ file, lines }]));
    };
    return {
      ...FIXED_OPTIONS,
      themeType: mode,
      diffStyle,
      overflow: isWrapped ? "wrap" : "scroll",
      onPostRender({ shadowRoot }: HTMLElement, view: object) {
        if (shadowRoot === null) return;
        paintRows(shadowRoot, { isWrapped, isRead: (changed) => read.hasLine(file.path, changed) });
        onRender(shadowRoot, view);
      },
      onLineNumberClick(clicked: OnLineClickProps | OnDiffLineClickProps) {
        if (!("lineType" in clicked)) return;
        if (clicked.lineType === "change-addition") toggleBlock(`+${clicked.lineNumber}`);
        if (clicked.lineType === "change-deletion") toggleBlock(`-${clicked.lineNumber}`);
      },
    } as const satisfies DiffOptions;
  }, [mode, file, isWrapped, diffStyle, read, mark, onRender]);
}
