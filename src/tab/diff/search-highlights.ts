import { useEffect, useState, type RefObject } from "react";
import type { Side } from "../../domain/piece";
import type { DiffMatch } from "../state/diff-search";

const ALL_MATCHES_HIGHLIGHT = "diff-search";
const ACTIVE_MATCH_HIGHLIGHT = "diff-search-active";
const CODE_LINE_SELECTOR = ".diff-code-line";
const MAX_HIGHLIGHTED_MATCHES = 1000;
const HORIZONTAL_REVEAL_MARGIN = 24;

export function findCodeLine(section: Element, row: number, side: Side): HTMLElement | null {
  return section.querySelector<HTMLElement>(`${CODE_LINE_SELECTOR}[data-row="${row}"][data-side="${side}"]`);
}

function supportsHighlights(): boolean {
  return typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined";
}

/** Builds a DOM range covering character offsets `[start, end)` across the text nodes of a code line. */
export function createLineRange(line: HTMLElement, start: number, end: number): Range | null {
  if (end <= start) return null;
  const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
  let offset = 0;
  let startNode: Node | null = null;
  let startOffset = 0;
  let endNode: Node | null = null;
  let endOffset = 0;
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const { length } = node as Text;
    const nextOffset = offset + length;
    if (startNode === null && start < nextOffset) {
      startNode = node;
      startOffset = start - offset;
    }
    if (end <= nextOffset) {
      endNode = node;
      endOffset = end - offset;
      break;
    }
    offset = nextOffset;
  }
  if (startNode === null || endNode === null) return null;
  const range = document.createRange();
  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset);
  return range;
}

/** Scrolls the line's horizontal scrollbar when wrapping is off and the match lies outside its code cell. */
export function revealMatchHorizontally(line: HTMLElement, match: DiffMatch): void {
  const cell = line.closest(".diff-code");
  const viewer = line.closest(".diff-viewer");
  if (cell === null || viewer === null) return;
  const bar =
    viewer.querySelector<HTMLElement>(`.diff-scroll-bars > [data-column="${match.side}"]`) ??
    viewer.querySelector<HTMLElement>('.diff-scroll-bars > [data-column="unified"]');
  if (bar === null) return;
  const range = createLineRange(line, match.start, match.end);
  if (range === null) return;
  const cellRect = cell.getBoundingClientRect();
  const matchRect = range.getBoundingClientRect();
  if (cellRect.width === 0 || matchRect.width === 0) return;
  if (matchRect.left < cellRect.left) {
    bar.scrollLeft = Math.max(0, bar.scrollLeft + (matchRect.left - cellRect.left) - HORIZONTAL_REVEAL_MARGIN);
  } else if (matchRect.right > cellRect.right) {
    bar.scrollLeft += matchRect.right - cellRect.right + HORIZONTAL_REVEAL_MARGIN;
  }
}

export function useSearchHighlights(
  scroller: HTMLElement | null,
  sections: RefObject<Map<string, HTMLElement>>,
  isOpen: boolean,
  matches: readonly DiffMatch[],
  activeMatch: DiffMatch | null,
): void {
  const [domRevision, setDomRevision] = useState(0);

  // Re-attach ranges after diffs mount or Shiki replaces text nodes with token spans.
  useEffect(() => {
    if (!isOpen || scroller === null || !supportsHighlights()) return;
    let frame = 0;
    const observer = new MutationObserver(() => {
      if (frame !== 0) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setDomRevision((count) => count + 1);
      });
    });
    observer.observe(scroller, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, [isOpen, scroller]);

  useEffect(() => {
    if (!supportsHighlights()) return;
    if (!isOpen || matches.length === 0) {
      CSS.highlights.delete(ALL_MATCHES_HIGHLIGHT);
      return;
    }
    const linesByPath = new Map<string, Map<string, HTMLElement> | null>();
    const ranges: Range[] = [];
    for (const match of matches) {
      let lines = linesByPath.get(match.path);
      if (lines === undefined) {
        const section = sections.current.get(match.path);
        if (section === undefined || section.querySelector(".diff-viewer") === null) {
          lines = null;
        } else {
          lines = new Map();
          for (const element of section.querySelectorAll<HTMLElement>(CODE_LINE_SELECTOR)) {
            lines.set(`${element.dataset.row}\0${element.dataset.side}`, element);
          }
        }
        linesByPath.set(match.path, lines);
      }
      if (lines === null) continue;
      const line = lines.get(`${match.row}\0${match.side}`);
      if (line === undefined) continue;
      const range = createLineRange(line, match.start, match.end);
      if (range === null) continue;
      ranges.push(range);
      if (ranges.length >= MAX_HIGHLIGHTED_MATCHES) break;
    }
    if (ranges.length > 0) CSS.highlights.set(ALL_MATCHES_HIGHLIGHT, new Highlight(...ranges));
    else CSS.highlights.delete(ALL_MATCHES_HIGHLIGHT);
  }, [isOpen, matches, domRevision, sections]);

  useEffect(() => {
    if (!supportsHighlights()) return;
    if (!isOpen || activeMatch === null) {
      CSS.highlights.delete(ACTIVE_MATCH_HIGHLIGHT);
      return;
    }
    const section = sections.current.get(activeMatch.path);
    const line = section ? findCodeLine(section, activeMatch.row, activeMatch.side) : null;
    const range = line ? createLineRange(line, activeMatch.start, activeMatch.end) : null;
    if (range === null) {
      CSS.highlights.delete(ACTIVE_MATCH_HIGHLIGHT);
      return;
    }
    const highlight = new Highlight(range);
    highlight.priority = 1;
    CSS.highlights.set(ACTIVE_MATCH_HIGHLIGHT, highlight);
  }, [isOpen, activeMatch, domRevision, sections]);

  useEffect(
    () => () => {
      if (!supportsHighlights()) return;
      CSS.highlights.delete(ALL_MATCHES_HIGHLIGHT);
      CSS.highlights.delete(ACTIVE_MATCH_HIGHLIGHT);
    },
    [],
  );
}
