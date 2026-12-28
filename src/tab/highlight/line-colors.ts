import type { HighlighterCore, ThemedToken } from "shiki/core";
import type { LineRange } from "../../domain/line-range";
import type { Side } from "../../domain/piece";
import type { FileText } from "../diff/diff-rows";

export type LineTokens = readonly ThemedToken[];
export type ColorListener = (side: Side, lines: LineRange) => void;

type TokenizeOptions = Parameters<HighlighterCore["codeToTokensBase"]>[1];
type Slices = Iterator<LineTokens[]>;

/** Lines colored at a time: few enough to fit between two frames. */
const SLICE = 25;
/** Milliseconds of work before the page gets a turn. */
const BUDGET = 8;

export function* colorText(
  highlighter: Pick<HighlighterCore, "codeToTokensBase" | "getLastGrammarState">,
  lines: readonly string[],
  options: TokenizeOptions,
): Generator<LineTokens[]> {
  let grammarState: TokenizeOptions["grammarState"];
  for (let start = 0; start < lines.length; start += SLICE) {
    const slice = lines.slice(start, start + SLICE).join("\n");
    const tokens = highlighter.codeToTokensBase(slice, { ...options, grammarState });
    grammarState = highlighter.getLastGrammarState(tokens);
    yield tokens;
  }
}

export class LineColors {
  readonly #lines: Record<Side, LineTokens[]> = { old: [], new: [] };
  readonly #listeners = new Set<ColorListener>();
  readonly #start: () => Promise<((lines: readonly string[]) => Slices) | null>;
  readonly #text: FileText;
  #isStarted = false;
  #isRunning = false;
  #work: { side: Side; slices: Slices }[] = [];

  /** `start` prepares the coloring; null when the file has no colors. */
  constructor(text: FileText, start: () => Promise<((lines: readonly string[]) => Slices) | null>) {
    this.#text = text;
    this.#start = start;
  }

  find(side: Side, line: number): LineTokens | undefined {
    return this.#lines[side][line - 1];
  }

  subscribe(listener: ColorListener): () => void {
    this.#listeners.add(listener);
    void this.#run();
    return () => this.#listeners.delete(listener);
  }

  async #run(): Promise<void> {
    if (this.#isRunning || (this.#isStarted && this.#work.length === 0)) return;
    this.#isRunning = true;
    try {
      // The text is drawn first: the first slice also compiles the grammar.
      await nextTurn();
      if (this.#listeners.size === 0) return;
      if (!this.#isStarted) {
        this.#isStarted = true;
        const color = await this.#start();
        if (color) this.#work = (["new", "old"] as const).map((side) => ({ side, slices: color(this.#text[side]) }));
      }
      while (this.#work.length > 0 && this.#listeners.size > 0) {
        const deadline = performance.now() + BUDGET;
        while (this.#work.length > 0 && this.#listeners.size > 0 && performance.now() < deadline) this.#colorSlice();
        if (this.#work.length > 0 && this.#listeners.size > 0) await nextTurn();
      }
    } catch (error) {
      this.#work = [];
      console.error("[diff-guide] the code is shown without colors", error);
    } finally {
      this.#isRunning = false;
    }
  }

  #colorSlice(): void {
    const next = this.#work.shift();
    if (next === undefined) return;
    const { value, done } = next.slices.next();
    if (done) return;
    this.#work.push(next);
    const lines = this.#lines[next.side];
    const from = lines.length + 1;
    lines.push(...value);
    for (const listener of this.#listeners) listener(next.side, { from, to: lines.length });
  }
}

function nextTurn(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve));
}
