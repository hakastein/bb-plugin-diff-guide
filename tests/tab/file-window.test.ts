import { describe, expect, it, vi } from "vitest";
import {
  estimateDiffHeight,
  findActiveFile,
  resolveFilePath,
  resolveReservedHeight,
  selectMountedFiles,
  type FileSectionBounds,
  type ReservedHeight,
} from "../../src/tab/files/file-window";
import { changedFile, newFile } from "../builders";

const fileItems = (...paths: string[]) => paths.map((path) => ({ file: { path } }));

describe("resolveFilePath", () => {
  it.each<[string, { file: { path: string } }[], string | null, string | null]>([
    ["keeps an existing path", fileItems("a.ts", "b.ts"), "b.ts", "b.ts"],
    ["falls back to the first file when path is null", fileItems("a.ts", "b.ts"), null, "a.ts"],
    ["falls back to the first file when path is absent", fileItems("a.ts", "b.ts"), "gone.ts", "a.ts"],
    ["returns null for an empty file list", [], "a.ts", null],
  ])("%s", (_case, files, path, expected) => {
    expect(resolveFilePath(files, path)).toBe(expected);
  });
});

describe("findActiveFile", () => {
  it("returns null when there are no files", () => {
    expect(findActiveFile([])).toBeNull();
  });

  it.each<[string, FileSectionBounds[], string]>([
    [
      "the first file when it extends below the top edge",
      [
        { path: "a.ts", top: 0, bottom: 200 },
        { path: "b.ts", top: 200, bottom: 500 },
      ],
      "a.ts",
    ],
    [
      "the first file still visible after earlier files scrolled past",
      [
        { path: "a.ts", top: -300, bottom: -40 },
        { path: "b.ts", top: -40, bottom: 120 },
        { path: "c.ts", top: 120, bottom: 400 },
      ],
      "b.ts",
    ],
    [
      "past subpixel remnants at or within 1 px of the top edge",
      [
        { path: "a.ts", top: -100, bottom: 0.5 },
        { path: "b.ts", top: 0.5, bottom: 1 },
        { path: "c.ts", top: 1, bottom: 1.1 },
      ],
      "c.ts",
    ],
    [
      "the last file when every section has scrolled past the top edge",
      [
        { path: "a.ts", top: -300, bottom: -100 },
        { path: "b.ts", top: -100, bottom: 1 },
      ],
      "b.ts",
    ],
  ])("picks %s", (_case, sections, expected) => {
    expect(findActiveFile(sections)).toBe(expected);
  });
});

describe("selectMountedFiles", () => {
  const viewportHeight = 800;

  it("mounts sections within 1200 px of the viewport and leaves farther ones unmounted", () => {
    const sections: FileSectionBounds[] = [
      { path: "above-out.ts", top: -1600, bottom: -1201 },
      { path: "above-edge.ts", top: -1500, bottom: -1200 },
      { path: "visible.ts", top: 100, bottom: 500 },
      { path: "below-edge.ts", top: 2000, bottom: 2500 },
      { path: "below-out.ts", top: 2001, bottom: 2500 },
    ];

    expect(selectMountedFiles(sections, viewportHeight, new Set())).toEqual(
      new Set(["above-edge.ts", "visible.ts", "below-edge.ts"]),
    );
  });

  it("keeps already-mounted sections within 2400 px hysteresis and unmounts beyond 2400 px", () => {
    const sections: FileSectionBounds[] = [
      { path: "above-drop.ts", top: -2800, bottom: -2401 },
      { path: "above-keep.ts", top: -2800, bottom: -2400 },
      { path: "above-unmounted-band.ts", top: -2000, bottom: -1500 },
      { path: "visible.ts", top: 0, bottom: 600 },
      { path: "below-unmounted-band.ts", top: 2200, bottom: 2600 },
      { path: "below-keep.ts", top: 3200, bottom: 3600 },
      { path: "below-drop.ts", top: 3201, bottom: 3600 },
    ];
    const mounted = new Set(["above-drop.ts", "above-keep.ts", "visible.ts", "below-keep.ts", "below-drop.ts"]);

    expect(selectMountedFiles(sections, viewportHeight, mounted)).toEqual(
      new Set(["above-keep.ts", "visible.ts", "below-keep.ts"]),
    );
  });

  it("mounts a far pinned file only when present in sections and drops gone mounted files", () => {
    const sections: FileSectionBounds[] = [
      { path: "visible.ts", top: 0, bottom: 500 },
      { path: "far.ts", top: 40000, bottom: 41000 },
    ];
    const mounted = new Set(["visible.ts", "collapsed.ts"]);

    expect(selectMountedFiles(sections, viewportHeight, mounted, "far.ts")).toEqual(new Set(["visible.ts", "far.ts"]));
    expect(selectMountedFiles(sections, viewportHeight, mounted, "missing.ts")).toEqual(new Set(["visible.ts"]));
  });

  it("returns the same mounted set reference when membership does not change", () => {
    const sections: FileSectionBounds[] = [
      { path: "visible.ts", top: 0, bottom: 500 },
      { path: "far.ts", top: 5000, bottom: 6000 },
    ];
    const mounted = new Set(["visible.ts"]);

    expect(selectMountedFiles(sections, viewportHeight, mounted)).toBe(mounted);
  });
});

describe("estimateDiffHeight", () => {
  // 30 old / 29 new lines: 10 unchanged, 3 removed + 2 added replacement hunk, 17 unchanged.
  // Shown by default: fold 0..6, rows 7..17 (3 ctx + 3 rem + 2 add + 3 ctx), fold 18..31.
  const modified = changedFile("a.ts", {
    oldLines: 30,
    newLines: 29,
    removed: [{ from: 11, to: 13, after: 10 }],
    added: [{ from: 11, to: 12 }],
  });

  it("counts folded hunks and pairs removed/added runs in split only for modified and renamed files", () => {
    const renamed = { ...modified, kind: "renamed" as const, oldPath: "old.ts" };
    // unified: 11 lines * 22 + 2 folds * 38 = 318
    expect(estimateDiffHeight(modified, "unified")).toBe(318);
    // split: (3 ctx + max(3, 2) + 3 ctx = 9 lines) * 22 + 2 folds * 38 = 274
    expect(estimateDiffHeight(modified, "split")).toBe(274);
    expect(estimateDiffHeight(renamed, "split")).toBe(274);
  });

  it("counts single-column rows for added and deleted files in both layouts", () => {
    const added = newFile("add.ts", 10);
    const deleted = changedFile("del.ts", {
      kind: "deleted",
      oldLines: 10,
      newLines: 0,
      removed: [{ from: 1, to: 10, after: 0 }],
    });

    expect(estimateDiffHeight(added, "unified")).toBe(220);
    expect(estimateDiffHeight(added, "split")).toBe(220);
    expect(estimateDiffHeight(deleted, "unified")).toBe(220);
    expect(estimateDiffHeight(deleted, "split")).toBe(220);
  });

  it("adds placed note rows and accounts for opened fold rows", () => {
    // 318 + 2 note rows * 34 = 386
    expect(estimateDiffHeight(modified, "unified", 2)).toBe(386);
    // Opening rows 18..21 from fold 18..31 keeps fold 22..31: (11 + 4) * 22 + 2 * 38 = 406
    expect(estimateDiffHeight(modified, "unified", 0, new Set([18, 19, 20, 21]))).toBe(406);
    // Opening rows 0..4 leaves only 5..6 (< 3 rows), collapsing the top fold: 18 * 22 + 1 * 38 = 434
    expect(estimateDiffHeight(modified, "unified", 0, new Set([0, 1, 2, 3, 4]))).toBe(434);
  });

  it("returns 0 for a file with no changed lines", () => {
    const empty = changedFile("rename.ts", { kind: "renamed", oldPath: "was.ts", oldLines: 0, newLines: 0 });
    expect(estimateDiffHeight(empty, "unified")).toBe(0);
  });
});

describe("resolveReservedHeight", () => {
  const previous: ReservedHeight = { version: "v1", height: 300 };

  it.each<[string, { isCollapsed: boolean; needsDiff: boolean; isMounted: boolean }]>([
    ["the file is collapsed", { isCollapsed: true, needsDiff: true, isMounted: false }],
    ["the file has no changed lines", { isCollapsed: false, needsDiff: false, isMounted: true }],
  ])("returns null without calling estimate when %s", (_case, flags) => {
    const estimate = vi.fn(() => 280);

    expect(
      resolveReservedHeight({
        version: "v1",
        ...flags,
        measuredHeight: 420,
        previous,
        estimate,
      }),
    ).toBeNull();
    expect(estimate).not.toHaveBeenCalled();
  });

  it.each<[string, number]>([
    ["a positive height", 420],
    ["zero", 0],
  ])("prefers measuredHeight (%s) over previous and skips estimate", (_case, measuredHeight) => {
    const estimate = vi.fn(() => 280);

    expect(
      resolveReservedHeight({
        version: "v1",
        isCollapsed: false,
        needsDiff: true,
        isMounted: false,
        measuredHeight,
        previous,
        estimate,
      }),
    ).toEqual({ version: "v1", height: measuredHeight });
    expect(estimate).not.toHaveBeenCalled();
  });

  it("freezes previous without calling estimate when offscreen with the same version", () => {
    const estimate = vi.fn(() => 280);

    const result = resolveReservedHeight({
      version: "v1",
      isCollapsed: false,
      needsDiff: true,
      isMounted: false,
      measuredHeight: undefined,
      previous,
      estimate,
    });

    expect(result).toBe(previous);
    expect(estimate).not.toHaveBeenCalled();
  });

  it.each<[string, { version: string; isMounted: boolean; previous: ReservedHeight | null }]>([
    ["first open with no previous height", { version: "v1", isMounted: false, previous: null }],
    ["file version changed while offscreen", { version: "v2", isMounted: false, previous }],
    ["mounted without a measured height", { version: "v1", isMounted: true, previous }],
  ])("calls estimate when %s", (_case, state) => {
    const estimate = vi.fn(() => 280);

    expect(
      resolveReservedHeight({
        ...state,
        isCollapsed: false,
        needsDiff: true,
        measuredHeight: undefined,
        estimate,
      }),
    ).toEqual({ version: state.version, height: 280 });
    expect(estimate).toHaveBeenCalledTimes(1);
  });
});
