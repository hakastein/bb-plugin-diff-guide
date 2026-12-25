import { useEffect, useMemo, useRef, type CSSProperties, type RefObject } from "react";
import type { FileDiffProps } from "@pierre/diffs/react";
import { experimental_useCodeTheme as useCodeTheme } from "@get-bb/plugin-sdk/app";
import type { ChangedFile } from "../../domain/diff";
import type { DiffStyle } from "../state/use-diff-style";
import type { ReadingSession } from "../state/use-reading-session";
import diffStyles from "./diff-view.css" with { type: "text" };
import { paintRows } from "./paint-rows";
import { useSeenLines } from "./use-seen-lines";

export const LINE_HEIGHT = 22;
export const CODE_FONT = { "--diffs-font-size": "14px", "--diffs-line-height": `${LINE_HEIGHT}px` } as CSSProperties;

const FIXED_OPTIONS = {
  disableFileHeader: true,
  diffIndicators: "none",
  hunkSeparators: "line-info",
  unsafeCSS: diffStyles,
} as const;

interface DiffOptionsInput {
  pane: RefObject<HTMLElement | null>;
  session: ReadingSession;
  file: ChangedFile;
  diffStyle: DiffStyle;
  onRender(root: ShadowRoot, view: object): void;
}

type DiffOptions = NonNullable<FileDiffProps<undefined, undefined>["options"]>;

/** Options of a diff that follows what the reader has read: `pane` holds the diff. */
export function useDiffOptions({ pane, session, file, diffStyle, onRender }: DiffOptionsInput) {
  const { mode } = useCodeTheme();
  const { read, isWrapped } = session;
  useSeenLines(pane, file, session);

  /** Reading goes on all the time: it repaints the rows and leaves the options, which would render the diff again. */
  const latest = useRef(read);
  latest.current = read;
  useEffect(() => {
    const root = pane.current?.querySelector("diffs-container")?.shadowRoot;
    if (root) paintRows(root, { isWrapped, isRead: (changed) => read.hasLine(file.path, changed) });
  }, [pane, file, isWrapped, read]);

  return useMemo(
    () =>
      ({
        ...FIXED_OPTIONS,
        themeType: mode,
        diffStyle,
        overflow: isWrapped ? "wrap" : "scroll",
        onPostRender({ shadowRoot }: HTMLElement, view: object) {
          if (shadowRoot === null) return;
          paintRows(shadowRoot, { isWrapped, isRead: (changed) => latest.current.hasLine(file.path, changed) });
          onRender(shadowRoot, view);
        },
      }) as const satisfies DiffOptions,
    [mode, file, isWrapped, diffStyle, onRender],
  );
}
