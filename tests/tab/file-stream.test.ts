import { expect, it } from "vitest";
import { findActiveFile, type FileSectionRect } from "../../src/tab/state/file-stream";

it("returns null when there are no files", () => {
  expect(findActiveFile([])).toBeNull();
});

it.each<[string, FileSectionRect[], string]>([
  [
    "the first file when it extends below the top edge",
    [
      { path: "a.ts", bottom: 200 },
      { path: "b.ts", bottom: 500 },
    ],
    "a.ts",
  ],
  [
    "the first file still visible after earlier files scrolled past",
    [
      { path: "a.ts", bottom: -40 },
      { path: "b.ts", bottom: 120 },
      { path: "c.ts", bottom: 400 },
    ],
    "b.ts",
  ],
  [
    "past subpixel remnants at or within the default edge tolerance",
    [
      { path: "a.ts", bottom: 0.5 },
      { path: "b.ts", bottom: 1 },
      { path: "c.ts", bottom: 1.1 },
    ],
    "c.ts",
  ],
  [
    "the last file when every section has scrolled past the top edge",
    [
      { path: "a.ts", bottom: -100 },
      { path: "b.ts", bottom: 1 },
    ],
    "b.ts",
  ],
])("picks %s", (_case, sections, expected) => {
  expect(findActiveFile(sections)).toBe(expected);
});

it("respects a custom edge tolerance", () => {
  const sections: FileSectionRect[] = [
    { path: "a.ts", bottom: 4 },
    { path: "b.ts", bottom: 5 },
  ];
  expect(findActiveFile(sections, 4)).toBe("b.ts");
});
