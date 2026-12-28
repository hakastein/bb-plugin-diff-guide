import { expect, it } from "vitest";
import { describeFold, nameFiles } from "../../src/tab/labels";

it("names files with as many folders as it takes to tell them apart", () => {
  const paths = [
    "contract.ts",
    "src/rpc/contract.ts",
    "src/host/contract.ts",
    "src/a/index.ts",
    "lib/a/index.ts",
    "server.ts",
  ];
  expect([...nameFiles(paths).values()]).toEqual([
    "contract.ts",
    "rpc/contract.ts",
    "host/contract.ts",
    "src/a/index.ts",
    "lib/a/index.ts",
    "server.ts",
  ]);
});

it.each([
  [{ first: 4, last: 30, changedLines: 1, routes: 1 }, "1 строка изменений · 1 другой этап"],
  [{ first: 4, last: 30, changedLines: 12, routes: 2 }, "12 строк изменений · 2 других этапа"],
  [{ first: 4, last: 30, changedLines: 5, routes: 5 }, "5 строк изменений · 5 других этапов"],
  [{ first: 4, last: 30, changedLines: 0, routes: 0 }, "27 строк без изменений"],
])("says how many lines a fold hides and of how many other routes: %o", (fold, label) => {
  expect(describeFold(fold)).toBe(label);
});
