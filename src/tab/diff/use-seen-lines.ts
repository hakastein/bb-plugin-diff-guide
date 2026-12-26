import { useRef, type RefObject } from "react";
import { experimental_useTabVisible as useTabVisible } from "@get-bb/plugin-sdk/app";
import { useInterval } from "usehooks-ts";
import type { ChangedFile } from "../../domain/diff";
import type { ChangedLine } from "../../domain/piece";
import type { ReadingSession } from "../state/use-reading-session";
import { readRowLine } from "./paint-rows";

/** Scrolling past a line faster than this does not count as reading it. */
const READING_TIME = 1000;
const CHECK_INTERVAL = 250;

/** Marks changed lines of a diff inside a pane as read once they have stayed on the screen. */
export function useSeenLines(
  pane: RefObject<HTMLElement | null>,
  file: ChangedFile,
  { read, mark }: Pick<ReadingSession, "read" | "mark">,
): void {
  const isVisible = useTabVisible();
  const seenSince = useRef<ReadonlyMap<ChangedLine, number>>(new Map());
  useInterval(
    () => {
      const now = performance.now();
      const shown = pane.current ? listLinesOnScreen(pane.current) : [];
      seenSince.current = new Map(shown.map((line) => [line, seenSince.current.get(line) ?? now]));
      const lines = shown.filter(
        (line) => now - (seenSince.current.get(line) ?? now) >= READING_TIME && !read.hasLine(file.path, line),
      );
      if (lines.length > 0) mark([{ file, lines }]);
    },
    isVisible ? CHECK_INTERVAL : null,
  );
}

function listLinesOnScreen(pane: HTMLElement): ChangedLine[] {
  const root = pane.querySelector("diffs-container")?.shadowRoot;
  if (!root || document.hidden || !pane.checkVisibility({ visibilityProperty: true })) return [];
  const area = findVisibleArea(pane);
  return [...root.querySelectorAll("[data-line]")].flatMap((row) => {
    const { top, height } = row.getBoundingClientRect();
    const middle = top + height / 2;
    return height > 0 && middle > area.top && middle < area.bottom ? (readRowLine(row)?.changed ?? []) : [];
  });
}

function findVisibleArea(pane: HTMLElement): { top: number; bottom: number } {
  let [top, bottom] = [0, window.innerHeight];
  for (let element: Element | null = pane; element !== null; element = element.parentElement) {
    if (getComputedStyle(element).overflowY === "visible") continue;
    const rect = element.getBoundingClientRect();
    top = Math.max(top, rect.top);
    bottom = Math.min(bottom, rect.bottom);
  }
  return { top, bottom };
}
