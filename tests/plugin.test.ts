import { fileURLToPath } from "node:url";
import { createFakePluginHost, experimental_scanPublicSdkOnly } from "@get-bb/plugin-sdk/testing";
import { experimental_createHostEntryHarness } from "@get-bb/plugin-sdk/testing/host";
import { expect, it, onTestFinished } from "vitest";
import { parse } from "yaml";
import hostEntry from "../host";
import packageJson from "../package.json";
import plugin from "../server";
import type { OpenGuide } from "../src/application/guide-reader";
import type { GuideSummary } from "../src/rpc/contract";
import { numbered, Repo } from "./infrastructure/repo";

/** The plugin as the agent and the tab of one thread call it; commands run in the root of the repository. */
function openPlugin(repo: Repo) {
  const windows: unknown[] = [];
  const machine = experimental_createHostEntryHarness(hostEntry);
  const { bb, harness } = createFakePluginHost({
    pluginId: "diff-guide",
    sdk: {
      threads: {
        get: async () => ({ environmentId: "env_1" }),
        open: async (target: unknown) => ({ delivered: windows.push(target) }),
      },
      environments: { get: async () => ({ hostId: "host_1" }) },
    } as never,
    experimental_callHostRpc: ({ method, input }) => machine.experimental_call(method as "readDiff", input as never),
  });
  plugin(bb);
  onTestFinished(async () => {
    await harness.lifecycle.dispose();
    await machine.experimental_dispose();
  });
  return {
    windows,
    run: (...args: string[]) => harness.behavior.runCli(args, { cwd: repo.root, threadId: "thr_1" }),
    call: (method: string, input: unknown) => harness.behavior.callRpc(method, input),
  };
}

it("writes a guide with commands and reads it in the tab", async () => {
  const repo = new Repo({ "a.ts": numbered(10) });
  repo.write({ "a.ts": numbered(11) });
  const { run, call, windows } = openPlugin(repo);

  await run("create", "Guide", "--base", "main", "--overview", "Overview");
  await run("route", "create", "read", "Reading");
  const step = await run("step", "create", "read", "Last line", "a.ts:11");
  expect(parse(step.stdout ?? "")).toEqual({ step: "read/1", step_lines: 1, route_lines: 1, unplaced_lines: 0 });
  const published = await run("publish");
  expect(parse(published.stdout ?? "")).toMatchObject({ routes: [{ route: "read", steps: 1, lines: 1 }] });

  const [guide] = (await call("listGuides", { threadId: "thr_1" })) as GuideSummary[];
  const { files } = (await call("openGuide", { id: guide?.id })) as OpenGuide;
  await run("open", guide?.id ?? "");
  expect(windows).toMatchObject([{ threadId: "thr_1", file: { path: `${guide?.id}.diffguide` } }]);
  const marks = [{ file: "a.ts", version: files[0]?.version, lines: ["+11"] }];
  await call("markLines", { id: guide?.id, marks, isRead: true });
  expect(await call("openGuide", { id: guide?.id })).toMatchObject({ guide: { title: "Guide" }, read: marks });
  expect(parse((await run("list")).stdout ?? "")).toMatchObject([
    { guide: guide?.id, merged: false, read_lines: 1, changed_lines: 1 },
  ]);
  expect(await call("readPatch", { id: guide?.id, path: "a.ts", oldPath: null })).toMatchObject({
    patch: expect.stringContaining("+line 11"),
  });
  await expect(call("openGuide", { id: "x" })).rejects.toThrow("there is no guide x");
});

it("reports a broken rule and a wrong base as errors of the command", async () => {
  const { run } = openPlugin(new Repo());

  expect(await run("create", " ", "--base", "main")).toMatchObject({
    exitCode: 1,
    stderr: expect.stringContaining("the title is empty"),
  });
  expect(await run("create", "Guide", "--base", "nowhere")).toMatchObject({
    exitCode: 1,
    stderr: expect.stringContaining("nowhere"),
  });
});

it("uses only the public SDK", async () => {
  const packages = Object.keys({ ...packageJson.dependencies, ...packageJson.devDependencies });
  const allow = packages.map((name) => new RegExp(`^${name}(/|$)`));
  allow.push(/^@\//, /^react(-dom)?$/);
  const scan = await experimental_scanPublicSdkOnly(fileURLToPath(new URL("..", import.meta.url)), { allow } as never);

  expect(scan).toMatchObject({ violations: [], privateDependencies: [] });
});
