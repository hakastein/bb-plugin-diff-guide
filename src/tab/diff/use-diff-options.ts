import { useMemo, type CSSProperties } from "react";
import type { FileDiffProps } from "@pierre/diffs/react";
import { experimental_useCodeTheme as useCodeTheme } from "@get-bb/plugin-sdk/app";
import type { ChangedLine } from "../../domain/piece";
import type { DiffStyle } from "../state/use-diff-style";
import type { ReadingSession } from "../state/use-reading-session";
import diffStyles from "./diff-view.css" with { type: "text" };
import type { RowId } from "./diff-rows";
import { paintRows } from "./paint-rows";

const LINE_HEIGHT = 22;
export const CODE_FONT = {
  "--diffs-font-size": "14px",
  "--diffs-line-height": `${LINE_HEIGHT}px`,
  "--diffs-overflow-override": "auto",
} as CSSProperties;
export const METRICS = { hunkLineCount: 50, lineHeight: LINE_HEIGHT, diffHeaderHeight: 0, spacing: 0 };

const FIXED_OPTIONS = {
  disableFileHeader: true,
  diffIndicators: "none",
  hunkSeparators: "line-info-basic",
  unsafeCSS: diffStyles,
} as const;

interface DiffOptionsInput {
  session: Pick<ReadingSession, "isWrapped">;
  focus: ReadonlySet<ChangedLine> | null;
  keyRows: ReadonlySet<RowId>;
  diffStyle: DiffStyle;
  onRender(root: ShadowRoot, view: object): void;
}

type DiffOptions = NonNullable<FileDiffProps<undefined, undefined>["options"]>;

export function useDiffOptions({ session: { isWrapped }, focus, keyRows, diffStyle, onRender }: DiffOptionsInput) {
  const { mode } = useCodeTheme();
  return useMemo(
    () =>
      ({
        ...FIXED_OPTIONS,
        themeType: mode,
        diffStyle,
        overflow: isWrapped ? "wrap" : "scroll",
        onPostRender({ shadowRoot }: HTMLElement, view: object) {
          if (shadowRoot === null) return;
          paintRows(shadowRoot, { focus, keyRows, isWrapped });
          onRender(shadowRoot, view);
        },
      }) as const satisfies DiffOptions,
    [mode, focus, keyRows, isWrapped, diffStyle, onRender],
  );
}
