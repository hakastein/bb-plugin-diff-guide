import { describe, expect, it } from "vitest";
import { buildFolders, groupFiles } from "../../src/tab/state/file-groups";

const group = (...paths: string[]) =>
  groupFiles(paths.map((path) => ({ file: { path } }))).map(({ id, items }) => [
    id,
    items.map(({ file }) => file.path),
  ]);

it("puts code before tests and documentation and keeps the order inside a group", () => {
  expect(group("README.md", "tests/b.php", "src/b.ts", "docs/a.html", "src/a.test.ts", "src/a.ts")).toEqual([
    ["code", ["src/b.ts", "src/a.ts"]],
    ["tests", ["tests/b.php", "src/a.test.ts"]],
    ["docs", ["README.md", "docs/a.html"]],
  ]);
});

it.each(["pkg/a_test.go", "test_api.py", "src/UserTest.php", "tests/README.md", "Tests/Unit/A.php", "ui/a.spec.tsx"])(
  "takes %s for a test",
  (path) => expect(group(path)).toEqual([["tests", [path]]]),
);

it.each(["src/latest.ts", "src/contest.py", "app/Testimony.php", "requirements.txt", "src/docs.ts", "lib/inspect.js"])(
  "takes %s for code",
  (path) => expect(group(path)).toEqual([["code", [path]]]),
);

describe("the folders of files", () => {
  const foldersOf = (...paths: string[]) => buildFolders(paths.map((path) => ({ file: { path } })));
  const folder = (name: string, files: string[], ...folders: object[]) => ({
    name,
    items: files.map((path) => ({ file: { path } })),
    folders,
  });

  it("nest, and write a folder with nothing but one folder in it on the line of the latter", () => {
    expect(foldersOf("app/web/edit/c.ts", "app/web/a.ts", "app/web/edit/b.ts", "app/lib/x/d.ts")).toEqual([
      folder(
        "app/",
        [],
        folder("web/", ["app/web/a.ts"], folder("edit/", ["app/web/edit/c.ts", "app/web/edit/b.ts"])),
        folder("lib/x/", ["app/lib/x/d.ts"]),
      ),
    ]);
  });

  it("start at the root next to its own files", () => {
    expect(foldersOf("src/a.ts", "README.md", "lib/b.ts")).toEqual([
      folder("", ["README.md"]),
      folder("src/", ["src/a.ts"]),
      folder("lib/", ["lib/b.ts"]),
    ]);
  });
});
