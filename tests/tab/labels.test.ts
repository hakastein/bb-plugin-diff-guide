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
  [{ first: 4, last: 30, changedLines: 1 }, "1 строка других маршрутов"],
  [{ first: 4, last: 30, changedLines: 2 }, "2 строки других маршрутов"],
  [{ first: 4, last: 30, changedLines: 5 }, "5 строк других маршрутов"],
  [{ first: 4, last: 30, changedLines: 0 }, "27 строк без изменений"],
])("says how many lines a fold hides: %o", (fold, label) => {
  expect(describeFold(fold)).toBe(label);
});
