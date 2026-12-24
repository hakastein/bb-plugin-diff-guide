import { expect, it } from "vitest";
import { nameFiles } from "../../src/tab/labels";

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
