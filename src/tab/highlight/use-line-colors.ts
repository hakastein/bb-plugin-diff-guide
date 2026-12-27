import { useMemo } from "react";
import { createHighlighterCore, type HighlighterCore, type ThemeRegistrationAny } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import { bundledLanguages } from "shiki/langs";
import { experimental_useCodeTheme as useCodeTheme } from "@get-bb/plugin-sdk/app";
import type { FileDiff } from "../diff/file-diff";
import { findLanguage } from "./languages";
import { colorText, LineColors } from "./line-colors";

type CodeTheme = NonNullable<ReturnType<typeof useCodeTheme>["theme"]>;

/** Longer lines are generated code; they stay plain. */
const MAX_LINE_LENGTH = 1000;

let shared: Promise<HighlighterCore> | undefined;
const getHighlighter = () =>
  (shared ??= createHighlighterCore({ engine: createJavaScriptRegexEngine({ forgiving: true }) }));

/** Colors by theme; they live as long as the diff. */
const cache = new WeakMap<FileDiff, Map<string, LineColors>>();

export function useLineColors(diff: FileDiff): LineColors {
  const { theme } = useCodeTheme();
  return useMemo(() => findColors(diff, theme), [diff, theme]);
}

function findColors(diff: FileDiff, theme: CodeTheme | null): LineColors {
  const byTheme = cache.get(diff) ?? new Map<string, LineColors>();
  cache.set(diff, byTheme);
  const name = theme?.name ?? "";
  const known = byTheme.get(name);
  if (known) return known;
  const colors = new LineColors(diff.text, async () => {
    const lang = findLanguage(diff.file.path);
    if (theme === null || lang === null) return null;
    const highlighter = await getHighlighter();
    await Promise.all([
      highlighter.loadTheme(theme as ThemeRegistrationAny),
      highlighter.loadLanguage(bundledLanguages[lang]),
    ]);
    const options = { lang, theme: name, tokenizeMaxLineLength: MAX_LINE_LENGTH };
    return (lines) => colorText(highlighter, lines, options);
  });
  byTheme.set(name, colors);
  return colors;
}
