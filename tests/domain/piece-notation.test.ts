import { describe, expect, it } from "vitest";
import { formatPieces, parsePieces } from "../../src/domain/piece-notation";
import { changedFile, diffOf, newFile, newLines, oldLines, wholeFile } from "../builders";

const diff = diffOf(
  changedFile("a.ts", { added: [{ from: 5, to: 6 }], removed: [{ from: 8, to: 9, after: 4 }] }),
  newFile("dir/b:3.ts", 5),
  changedFile("logo.png", { binary: true, oldLines: 0, newLines: 0 }),
);

describe("piece notation", () => {
  it("reads and writes the same pieces", () => {
    const texts = ["a.ts:5-6,40", "a.ts:old:8-9", "dir/b:3.ts", "dir/b:3.ts:2", "logo.png"];
    const pieces = parsePieces(texts, diff);

    expect(pieces).toEqual([
      newLines("a.ts", 5, 6),
      newLines("a.ts", 40, 40),
      oldLines("a.ts", 8, 9),
      wholeFile("dir/b:3.ts"),
      newLines("dir/b:3.ts", 2, 2),
      wholeFile("logo.png"),
    ]);
    expect(formatPieces(pieces)).toEqual(texts);
  });

  it("keeps the author's order when pieces of two files alternate", () => {
    expect(formatPieces([newLines("a.ts", 9, 9), wholeFile("logo.png"), newLines("a.ts", 1, 2)])).toEqual([
      "a.ts:9",
      "logo.png",
      "a.ts:1-2",
    ]);
  });

  it("reports every piece that does not fit the diff", () => {
    expect(() => parsePieces(["a.ts:90-101", "a.ts:6-5", "a.ts:0", "logo.png:1", "other.ts:1-2"], diff)).toThrow(
      [
        "a.ts: 90-101 ends after the last line, 100, of the new side",
        "a.ts: 6-5 is not a line range",
        "a.ts: 0 is not a line range",
        "logo.png has no changed lines; place the whole file as logo.png",
        "other.ts is not changed in this diff",
      ].join("\n"),
    );
  });
});
