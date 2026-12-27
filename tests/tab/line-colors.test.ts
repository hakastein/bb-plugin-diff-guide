import { createHighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import typescript from "shiki/langs/typescript.mjs";
import theme from "shiki/themes/github-dark.mjs";
import { afterEach, expect, it, vi } from "vitest";
import { findLanguage } from "../../src/tab/highlight/languages";
import { colorText, LineColors } from "../../src/tab/highlight/line-colors";

const OPTIONS = { lang: "typescript", theme: "github-dark" };
const highlighter = await createHighlighterCore({
  engine: createJavaScriptRegexEngine(),
  langs: [typescript],
  themes: [theme],
});
const listColors = (lines: readonly (readonly { content: string; color?: string }[])[]) =>
  lines.map((line) => line.map(({ content, color }) => [content, color]));

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("colors a comment and a template that go on in the next slices", () => {
  const code = Array.from({ length: 200 }, (_, i) => `const value${i} = "text"; // ${i}`);
  code[10] = "/* a comment";
  code[60] = "that ends here */ const template = `";
  code[130] = "`;";

  const whole = highlighter.codeToTokensBase(code.join("\n"), OPTIONS);
  expect(listColors([...colorText(highlighter, code, OPTIONS)].flat())).toEqual(listColors(whole));
});

it("colors both sides of a file", async () => {
  const code = Array.from({ length: 60 }, (_, i) => `const value${i} = 1;`);
  const colors = new LineColors(
    { old: code.slice(0, 5), new: code },
    async () => (lines) => colorText(highlighter, lines, OPTIONS),
  );
  const seen: Record<"old" | "new", number> = { old: 0, new: 0 };
  expect(colors.find("new", 1)).toBeUndefined();

  const stop = colors.subscribe((side, { from, to }) => (seen[side] += to - from + 1));
  await vi.waitFor(() => expect(seen).toEqual({ old: 5, new: 60 }));
  stop();

  expect(
    colors
      .find("new", 60)
      ?.map(({ content }) => content)
      .join(""),
  ).toBe(code[59]);
});

it("stops without listeners and goes on with the next one", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  let now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  const start = vi.fn(async () => {
    return function* (lines: readonly string[]) {
      for (const content of lines) {
        now += 1000;
        yield [[{ content, offset: 0 }]];
      }
    };
  });
  const colors = new LineColors({ old: [], new: ["a", "b", "c", "d"] }, start);
  const seen: number[] = [];
  const listen = (last: number) => {
    const stop = colors.subscribe((_, { from }) => {
      seen.push(from);
      if (from === last) stop();
    });
    return vi.runAllTimersAsync();
  };

  await listen(2);
  expect(seen).toEqual([1, 2]);
  expect(colors.find("new", 3)).toBeUndefined();

  await listen(4);
  expect(seen).toEqual([1, 2, 3, 4]);
  expect(colors.find("new", 4)).toMatchObject([{ content: "d" }]);
  expect(start).toHaveBeenCalledOnce();
});

it.each([
  ["src/app.tsx", "tsx"],
  ["Dockerfile", "docker"],
  ["views/page.phtml", "php"],
  [".env", "dotenv"],
  ["LICENSE", null],
])("finds the language of %s", (path, language) => {
  expect(findLanguage(path)).toBe(language);
});
