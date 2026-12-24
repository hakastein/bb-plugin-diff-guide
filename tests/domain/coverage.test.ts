import { describe, expect, it } from "vitest";
import { countChangedLines, findUnplaced } from "../../src/domain/coverage";
import type { WorktreeDiff } from "../../src/domain/diff";
import type { PlacedPiece } from "../../src/domain/piece";
import { formatPieces } from "../../src/domain/piece-notation";
import { changedFile, createGuide, diffOf, newFile, newLines, oldLines, wholeFile } from "../builders";

function unplacedAfter(diff: WorktreeDiff, ...pieces: PlacedPiece[]) {
  const guide = createGuide();
  guide.addRoute({ id: "r", title: "Route", kind: "main" });
  if (pieces.length > 0) guide.route("r").addStep({ title: "Step", pieces });
  const { lines, pieces: left } = findUnplaced(guide, diff);
  return { lines, pieces: formatPieces(left) };
}

describe("unplaced changes", () => {
  const replaced = changedFile("a.ts", { added: [{ from: 10, to: 12 }], removed: [{ from: 10, to: 11, after: 9 }] });
  const cut = changedFile("b.ts", { removed: [{ from: 20, to: 22, after: 19 }] });

  it("lists the changed lines no step contains", () => {
    const diff = diffOf(replaced, cut, changedFile("moved.ts", { kind: "renamed", oldLines: 0, newLines: 0 }));

    expect(unplacedAfter(diff)).toEqual({ lines: 8, pieces: ["a.ts:10-12", "b.ts:old:20-22", "moved.ts"] });
    expect(unplacedAfter(diff, newLines("a.ts", 11, 11), wholeFile("moved.ts"))).toEqual({
      lines: 7,
      pieces: ["a.ts:10,12", "b.ts:old:20-22"],
    });
    expect(unplacedAfter(diff, wholeFile("a.ts"), wholeFile("b.ts"), wholeFile("moved.ts"))).toEqual({
      lines: 0,
      pieces: [],
    });
  });

  it.each([
    ["inside", newLines("b.ts", 1, 50), 0],
    ["right after the piece", newLines("b.ts", 15, 19), 0],
    ["right before the piece", newLines("b.ts", 20, 25), 0],
    ["one line away", newLines("b.ts", 21, 25), 3],
  ])("counts removed lines %s", (_, piece, left) => {
    expect(unplacedAfter(diffOf(cut), piece).lines).toBe(left);
  });

  it("does not place added lines with a piece of the old side", () => {
    expect(unplacedAfter(diffOf(replaced), oldLines("a.ts", 10, 11))).toEqual({ lines: 3, pieces: ["a.ts:10-12"] });
  });
});

it("counts a line in several pieces once", () => {
  const diff = diffOf(newFile("a.ts", 10), newFile("b.ts", 3));
  expect(
    countChangedLines([newLines("a.ts", 1, 6), newLines("a.ts", 4, 8), wholeFile("b.ts"), wholeFile("gone.ts")], diff),
  ).toBe(11);
});
