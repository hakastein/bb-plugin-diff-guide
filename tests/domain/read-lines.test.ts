import { describe, expect, it } from "vitest";
import type { ChangedLine } from "../../src/domain/piece";
import { moveMarks, ReadLines, selectFileLines } from "../../src/domain/read-lines";
import { VersionEdits } from "../../src/domain/version-edits";
import { changedFile, newFile, newLines, wholeFile } from "../builders";

const a = newFile("a.ts", 10);
const logo = changedFile("logo.png", { binary: true });
const nothing = ReadLines.fromMarks([]);

describe("read lines", () => {
  it("count a line once wherever it appears", () => {
    const start = selectFileLines(a, [newLines("a.ts", 1, 6)]);
    const end = selectFileLines(a, [newLines("a.ts", 4, 10)]);
    const read = nothing.add([start]);

    expect(read.count([start, end])).toEqual({ read: 6, total: 10 });
    expect(read.count([end])).toEqual({ read: 3, total: 7 });
    expect(read.hasAll([start])).toBe(true);
    expect(read.hasAll([start, end])).toBe(false);
  });

  it("include a file without changed lines as a whole", () => {
    const whole = selectFileLines(logo, [wholeFile("logo.png")]);
    const read = nothing.add([whole]);

    expect(nothing.hasAll([whole])).toBe(false);
    expect(read.hasAll([whole])).toBe(true);
    expect(read.count([whole])).toEqual({ read: 0, total: 0 });
    expect(read.remove([whole]).hasAll([whole])).toBe(false);
  });

  it("lose only the lines that are unmarked", () => {
    const all = selectFileLines(a, [wholeFile("a.ts")]);
    const rest = nothing.add([all]).remove([selectFileLines(a, [newLines("a.ts", 2, 3)])]);

    expect(rest.count([all])).toEqual({ read: 8, total: 10 });
    expect(rest.hasLine("a.ts", "+2")).toBe(false);
  });
});

describe("marks after an edit", () => {
  const saved = (file: string, lines: ChangedLine[], edited: ChangedLine[] = []) => ({
    file,
    version: "1",
    lines,
    edited,
  });
  const now = { version: "2" };

  it("stay on unedited lines of both sides", () => {
    const file = changedFile("a.ts", {
      ...now,
      added: [{ from: 1, to: 12 }],
      removed: [{ from: 6, to: 7, after: 12 }],
    });
    const edits = new VersionEdits([
      [
        { from: "1", to: "2" },
        {
          old: [{ start: 1, count: 0, newStart: 1, newCount: 2 }],
          new: [{ start: 3, count: 1, newStart: 3, newCount: 3 }],
        },
      ],
    ]);

    expect(moveMarks([saved("a.ts", ["+1", "+3", "+4", "-4"], ["+9"])], [file], edits)).toEqual([
      { file: "a.ts", version: "2", lines: ["+1", "+6", "-6"], edited: ["+11", "+3", "+4", "+5"] },
    ]);
  });

  it("are dropped when they cannot be moved", () => {
    const files = [a, changedFile("logo.png", { ...now, binary: true }), newFile("lost.ts", 3)];
    files[2] = { ...files[2]!, ...now };
    const kept = saved("a.ts", ["+1"]);
    const marks = [kept, saved("logo.png", []), saved("lost.ts", ["+1"]), saved("gone.ts", ["+1"])];

    expect(moveMarks(marks, files, new VersionEdits([]))).toEqual([kept]);
  });

  it("tell edited lines until they are read", () => {
    const read = ReadLines.fromMarks([saved("a.ts", ["+1"], ["+2"])]);
    const [first, second] = [1, 2].map((line) => selectFileLines(a, [newLines("a.ts", line, line)]));

    expect(read.hasEdited([first!])).toBe(false);
    expect(read.hasEdited([first!, second!])).toBe(true);
    expect(read.add([second!]).hasEdited([second!])).toBe(false);
  });
});
