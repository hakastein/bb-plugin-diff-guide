import { describe, expect, it } from "vitest";
import {
  findMatchesInFile,
  isFindNextShortcut,
  isFindShortcut,
  isSameMatch,
  isSameMatchLine,
  pickInitialMatch,
  stepMatchIndex,
  type DiffMatch,
} from "../../src/tab/files/diff-search";
import { readFile } from "./read-file";

describe("findMatchesInFile", () => {
  // Rows 0..3 and 12..14 are folded around the change at rows 7..8 (3 context lines on each side).
  const diff = readFile(
    [
      " folded token",
      " folded 1",
      " folded 2",
      " folded 3",
      " ctx 1",
      " ctx Token",
      " ctx 3",
      "-old TOKEN and token",
      "+new token",
      " after 1",
      " after 2",
      " after 3",
      " tail 1",
      " tail token",
      " tail 3",
    ],
    { path: "src/app.ts" },
  );

  it("matches case-insensitively on shown rows only, with old/new sides and one match per context row", () => {
    expect(findMatchesInFile(diff, "token")).toEqual([
      { path: "src/app.ts", row: 5, side: "new", start: 4, end: 9 },
      { path: "src/app.ts", row: 7, side: "old", start: 4, end: 9 },
      { path: "src/app.ts", row: 7, side: "old", start: 14, end: 19 },
      { path: "src/app.ts", row: 8, side: "new", start: 4, end: 9 },
    ]);
  });

  it("includes matches inside folds opened by the reader", () => {
    expect(findMatchesInFile(diff, "token", new Set([0, 12, 13, 14]))).toEqual([
      { path: "src/app.ts", row: 0, side: "new", start: 7, end: 12 },
      { path: "src/app.ts", row: 5, side: "new", start: 4, end: 9 },
      { path: "src/app.ts", row: 7, side: "old", start: 4, end: 9 },
      { path: "src/app.ts", row: 7, side: "old", start: 14, end: 19 },
      { path: "src/app.ts", row: 8, side: "new", start: 4, end: 9 },
      { path: "src/app.ts", row: 13, side: "new", start: 5, end: 10 },
    ]);
  });

  it("finds non-overlapping literal substring matches", () => {
    const literal = readFile(["+ababa aaaa a.b(c) axb(c)"]);

    expect(findMatchesInFile(literal, "aba")).toEqual([{ path: "a.ts", row: 0, side: "new", start: 0, end: 3 }]);
    expect(findMatchesInFile(literal, "aa")).toEqual([
      { path: "a.ts", row: 0, side: "new", start: 6, end: 8 },
      { path: "a.ts", row: 0, side: "new", start: 8, end: 10 },
    ]);
    expect(findMatchesInFile(literal, "a.b(c)")).toEqual([{ path: "a.ts", row: 0, side: "new", start: 11, end: 17 }]);
  });

  it("returns no matches for an empty query", () => {
    expect(findMatchesInFile(diff, "")).toEqual([]);
  });

  it("returns accurate matches across repeated queries and openedRows transitions on the same diff", () => {
    const baseToken = [
      { path: "src/app.ts", row: 5, side: "new", start: 4, end: 9 },
      { path: "src/app.ts", row: 7, side: "old", start: 4, end: 9 },
      { path: "src/app.ts", row: 7, side: "old", start: 14, end: 19 },
      { path: "src/app.ts", row: 8, side: "new", start: 4, end: 9 },
    ];
    const row0Match = { path: "src/app.ts", row: 0, side: "new", start: 7, end: 12 };
    const row13Match = { path: "src/app.ts", row: 13, side: "new", start: 5, end: 10 };

    expect(findMatchesInFile(diff, "token")).toEqual(baseToken);
    expect(findMatchesInFile(diff, "ctx")).toEqual([
      { path: "src/app.ts", row: 4, side: "new", start: 0, end: 3 },
      { path: "src/app.ts", row: 5, side: "new", start: 0, end: 3 },
      { path: "src/app.ts", row: 6, side: "new", start: 0, end: 3 },
    ]);
    expect(findMatchesInFile(diff, "TOKEN")).toEqual(baseToken);

    expect(findMatchesInFile(diff, "token", new Set([0, 12, 13, 14]))).toEqual([row0Match, ...baseToken, row13Match]);
    expect(findMatchesInFile(diff, "token", new Set([0]))).toEqual([row0Match, ...baseToken]);
    expect(findMatchesInFile(diff, "token", new Set())).toEqual(baseToken);
    expect(findMatchesInFile(diff, "token")).toEqual(baseToken);

    // Cold diff queried with openedRows first must not cache the opened rows as base visible rows.
    const cold = readFile(
      [
        " folded token",
        " folded 1",
        " folded 2",
        " folded 3",
        " ctx 1",
        " ctx Token",
        " ctx 3",
        "-old TOKEN and token",
        "+new token",
        " after 1",
        " after 2",
        " after 3",
        " tail 1",
        " tail token",
        " tail 3",
      ],
      { path: "src/app.ts" },
    );
    expect(findMatchesInFile(cold, "token", new Set([0, 12, 13, 14]))).toEqual([row0Match, ...baseToken, row13Match]);
    expect(findMatchesInFile(cold, "token")).toEqual(baseToken);
  });
});

describe("isSameMatch and isSameMatchLine", () => {
  const base: DiffMatch = { path: "src/app.ts", row: 7, side: "old", start: 4, end: 9 };
  const candidates: Record<string, DiffMatch> = {
    identical: { ...base },
    "different start": { ...base, start: 14 },
    "different end": { ...base, end: 10 },
    "different start and end": { ...base, start: 14, end: 19 },
    "different path": { ...base, path: "src/other.ts" },
    "different row": { ...base, row: 8 },
    "different side": { ...base, side: "new" },
  };

  it("isSameMatch compares path, row, side, start and end", () => {
    const matched = Object.entries(candidates)
      .filter(([, candidate]) => isSameMatch(base, candidate))
      .map(([name]) => name);

    expect(matched).toEqual(["identical"]);
  });

  it("isSameMatchLine compares path, row and side while ignoring start and end", () => {
    const matched = Object.entries(candidates)
      .filter(([, candidate]) => isSameMatchLine(base, candidate))
      .map(([name]) => name);

    expect(matched).toEqual(["identical", "different start", "different end", "different start and end"]);
  });
});

describe("stepMatchIndex", () => {
  it.each<[string, number, number, 1 | -1, number]>([
    ["returns -1 when total is 0", 0, 0, 1, -1],
    ["returns -1 when total is negative", -2, 0, -1, -1],
    ["advances forward within bounds", 3, 0, 1, 1],
    ["steps backward within bounds", 3, 2, -1, 1],
    ["wraps forward past the last match", 3, 2, 1, 0],
    ["wraps backward before the first match", 3, 0, -1, 2],
    ["stays on 0 for a single match", 1, 0, -1, 0],
    ["starts at 0 when current is negative and stepping forward", 3, -1, 1, 0],
    ["starts at total - 1 when current is negative and stepping backward", 3, -1, -1, 2],
    ["starts at 0 when current is past the end and stepping forward", 3, 5, 1, 0],
    ["starts at total - 1 when current is past the end and stepping backward", 3, 5, -1, 2],
  ])("%s", (_case, total, current, direction, expected) => {
    expect(stepMatchIndex(total, current, direction)).toBe(expected);
  });
});

describe("pickInitialMatch", () => {
  const match = (path: string, row: number): DiffMatch => ({ path, row, side: "new", start: 0, end: 1 });
  const ordered = ["z.ts", "a.ts", "m.ts", "b.ts"];
  const matches = [match("z.ts", 1), match("m.ts", 2), match("m.ts", 5), match("b.ts", 1)];

  it("returns -1 when there are no matches", () => {
    expect(pickInitialMatch([], ordered, "a.ts")).toBe(-1);
  });

  it.each<[string, string | null, number]>([
    ["the first match in the active file", "m.ts", 1],
    ["the first match in the nearest later file in stream order", "a.ts", 1],
    ["0 when activePath is null", null, 0],
    ["0 when activePath is missing from orderedPaths", "gone.ts", 0],
  ])("picks %s", (_case, activePath, expected) => {
    expect(pickInitialMatch(matches, ordered, activePath)).toBe(expected);
  });

  it("wraps to 0 when all matches lie in files before the active file", () => {
    expect(pickInitialMatch([match("z.ts", 1), match("a.ts", 2)], ordered, "m.ts")).toBe(0);
  });
});

type ShortcutEvent = Parameters<typeof isFindShortcut>[0];

function key(overrides: Partial<ShortcutEvent>): ShortcutEvent {
  return {
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    code: "",
    key: "",
    ...overrides,
  };
}

describe("isFindShortcut", () => {
  it("matches only Ctrl+F, Cmd+F and non-Latin KeyF without extra modifiers", () => {
    const chords: Record<string, ShortcutEvent> = {
      "Ctrl+F": key({ ctrlKey: true, code: "KeyF", key: "f" }),
      "Cmd+F": key({ metaKey: true, code: "KeyF", key: "f" }),
      "Ctrl+KeyF (non-Latin)": key({ ctrlKey: true, code: "KeyF", key: "а" }),
      "Ctrl+F (remapped key)": key({ ctrlKey: true, code: "KeyU", key: "F" }),
      "plain F": key({ code: "KeyF", key: "f" }),
      "Ctrl+Shift+F": key({ ctrlKey: true, shiftKey: true, code: "KeyF", key: "F" }),
      "Ctrl+Alt+F": key({ ctrlKey: true, altKey: true, code: "KeyF", key: "f" }),
      "Ctrl+G": key({ ctrlKey: true, code: "KeyG", key: "g" }),
    };

    const matched = Object.entries(chords)
      .filter(([, event]) => isFindShortcut(event))
      .map(([name]) => name);

    expect(matched).toEqual(["Ctrl+F", "Cmd+F", "Ctrl+KeyF (non-Latin)", "Ctrl+F (remapped key)"]);
  });
});

describe("isFindNextShortcut", () => {
  it("matches F3, Shift+F3, Ctrl/Cmd+(Shift+)G and non-Latin KeyG without conflicting modifiers", () => {
    const chords: Record<string, ShortcutEvent> = {
      F3: key({ code: "F3", key: "F3" }),
      "Shift+F3": key({ shiftKey: true, code: "F3", key: "F3" }),
      "Ctrl+G": key({ ctrlKey: true, code: "KeyG", key: "g" }),
      "Cmd+G": key({ metaKey: true, code: "KeyG", key: "g" }),
      "Ctrl+Shift+G": key({ ctrlKey: true, shiftKey: true, code: "KeyG", key: "G" }),
      "Cmd+Shift+G": key({ metaKey: true, shiftKey: true, code: "KeyG", key: "G" }),
      "Ctrl+KeyG (non-Latin)": key({ ctrlKey: true, code: "KeyG", key: "п" }),
      "Ctrl+G (remapped key)": key({ ctrlKey: true, code: "KeyU", key: "G" }),
      "Ctrl+F3": key({ ctrlKey: true, code: "F3", key: "F3" }),
      "Cmd+F3": key({ metaKey: true, code: "F3", key: "F3" }),
      "Alt+F3": key({ altKey: true, code: "F3", key: "F3" }),
      "Ctrl+Alt+G": key({ ctrlKey: true, altKey: true, code: "KeyG", key: "g" }),
      "plain G": key({ code: "KeyG", key: "g" }),
      "Ctrl+F": key({ ctrlKey: true, code: "KeyF", key: "f" }),
    };

    const matched = Object.entries(chords)
      .filter(([, event]) => isFindNextShortcut(event))
      .map(([name]) => name);

    expect(matched).toEqual([
      "F3",
      "Shift+F3",
      "Ctrl+G",
      "Cmd+G",
      "Ctrl+Shift+G",
      "Cmd+Shift+G",
      "Ctrl+KeyG (non-Latin)",
      "Ctrl+G (remapped key)",
    ]);
  });
});
