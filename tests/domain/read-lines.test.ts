import { describe, expect, it } from "vitest";
import { ReadLines, selectCurrentMarks, selectFileLines } from "../../src/domain/read-lines";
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

it("drops marks of files that changed or left the diff", () => {
  const mark = (file: string, version: string) => ({ file, version, lines: [] });
  const marks = [mark("a.ts", "1"), mark("logo.png", "0"), mark("gone.ts", "1")];
  expect(selectCurrentMarks(marks, [a, logo])).toEqual([mark("a.ts", "1")]);
});
