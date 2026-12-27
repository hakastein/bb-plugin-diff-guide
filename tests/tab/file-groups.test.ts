import { expect, it } from "vitest";
import { groupByFolder, groupFiles } from "../../src/tab/state/file-groups";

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

it("puts files next to those of the folder above, up to two levels", () => {
  const paths = ["app/edit/password/c.ts", "README.md", "app/edit.ts", "lib/a.ts", "app/edit/b.ts", "lib/x/y/z/d.ts"];
  const items = paths.map((path) => ({ file: { path } }));

  expect(groupByFolder(items).map(({ path, items }) => [path, items.map(({ file }) => file.path)])).toEqual([
    ["app/", ["app/edit/password/c.ts", "app/edit.ts", "app/edit/b.ts"]],
    ["", ["README.md"]],
    ["lib/", ["lib/a.ts"]],
    ["lib/x/y/z/", ["lib/x/y/z/d.ts"]],
  ]);
});
