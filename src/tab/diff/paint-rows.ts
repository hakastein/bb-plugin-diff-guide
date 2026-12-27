import type { ChangedLine } from "../../domain/piece";
import { formatLineCount } from "../labels";
import type { RowId } from "./diff-rows";

export interface PaintOptions {
  focus: ReadonlySet<ChangedLine> | null;
  keyRows: ReadonlySet<RowId>;
  isWrapped: boolean;
}

interface RowLine {
  /** The old number of a removed line, the new number of any other. */
  number: number;
  /** Null for an unchanged line. */
  changed: ChangedLine | null;
}

/** Above this share of changed characters a line is shown without marks inside it. */
const REWRITTEN_SHARE = 0.45;

export function paintRows(root: ShadowRoot, options: PaintOptions): void {
  for (const code of root.querySelectorAll("[data-code]")) paintCode(code, options);
  for (const separator of root.querySelectorAll("[data-unmodified-lines]")) translateSeparator(separator);
}

function paintCode(code: Element, { focus, keyRows, isWrapped }: PaintOptions): void {
  setFlag(code, "data-focused", focus !== null);
  const gutter = code.querySelector("[data-gutter]")?.children ?? [];
  const rows = code.querySelector("[data-content]")?.children ?? [];
  for (const [index, row] of [...rows].entries()) {
    const line = readRowLine(row);
    if (row.hasAttribute("data-line-annotation")) {
      const hasNote = row.querySelector("slot") !== null;
      for (const element of [row, gutter[index]]) if (element) setFlag(element, "data-noted", hasNote);
    }
    if (line === null || !(row instanceof HTMLElement)) continue;
    const isKey =
      line.changed === null
        ? !code.hasAttribute("data-deletions") && keyRows.has(` ${line.number}`)
        : keyRows.has(line.changed);
    const isFocused = focus !== null && (line.changed === null || focus.has(line.changed));
    for (const element of [row, gutter[index]]) {
      if (element === undefined) continue;
      setFlag(element, "data-focus", isFocused);
      setFlag(element, "data-noted", isKey);
    }
    setFlag(row, "data-rewritten", isRewritten(row));
    setHangingIndent(row, isWrapped);
  }
}

export function readRowLine(row: Element): RowLine | null {
  const number = Number(row.getAttribute("data-line") ?? 0);
  if (number === 0) return null;
  const type = row.getAttribute("data-line-type") ?? "";
  if (type.startsWith("change-addition")) return { number, changed: `+${number}` };
  if (type.startsWith("change-deletion")) return { number, changed: `-${number}` };
  const isOldSide = row.closest("[data-deletions]") !== null;
  return { number: isOldSide ? Number(row.getAttribute("data-alt-line")) : number, changed: null };
}

function isRewritten(row: Element): boolean {
  const length = (element: Element) => (element.textContent ?? "").trim().length;
  const changed = [...row.querySelectorAll("[data-diff-span]")].reduce((sum, span) => sum + length(span), 0);
  return changed > length(row) * REWRITTEN_SHARE;
}

function setHangingIndent(row: HTMLElement, isWrapped: boolean): void {
  const [spaces = ""] = /^[ \t]*/.exec(row.textContent ?? "") ?? [];
  const indent = spaces.replaceAll("\t", "    ").length + 2;
  const textIndent = isWrapped ? `-${indent}ch` : "";
  if (row.style.textIndent === textIndent) return;
  row.style.textIndent = textIndent;
  row.style.paddingLeft = isWrapped ? `calc(${indent + 1}ch + 4px)` : "";
}

function translateSeparator(separator: Element): void {
  const [, count] = /^(\d+) unmodified/.exec(separator.textContent ?? "") ?? [];
  if (count !== undefined) separator.textContent = `${formatLineCount(Number(count))} без изменений`;
}

/** Writes only a real change: the rows are painted again after every render. */
function setFlag(element: Element, name: string, isOn: boolean): void {
  if (element.hasAttribute(name) !== isOn) element.toggleAttribute(name, isOn);
}
