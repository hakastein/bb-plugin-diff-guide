import { fileURLToPath } from "node:url";
import { createFakePluginHost, experimental_scanPublicSdkOnly } from "@get-bb/plugin-sdk/testing";
import { experimental_createHostEntryHarness } from "@get-bb/plugin-sdk/testing/host";
import { expect, it, onTestFinished } from "vitest";
import { parse } from "yaml";
import hostEntry from "../host";
import packageJson from "../package.json";
import plugin from "../server";
import { numbered, Repo } from "./infrastructure/repo";

/** The plugin's commands as an agent calls them from the root of the repository. */
function openCli(repo: Repo) {
  const machine = experimental_createHostEntryHarness(hostEntry);
  const { bb, harness } = createFakePluginHost({
    pluginId: "diff-guide",
    sdk: {
      threads: { get: async () => ({ environmentId: "env_1" }) },
      environments: { get: async () => ({ hostId: "host_1" }) },
    } as never,
    experimental_callHostRpc: ({ method, input }) => machine.experimental_call(method as "readDiff", input as never),
  });
  plugin(bb);
  onTestFinished(async () => {
    await harness.lifecycle.dispose();
    await machine.experimental_dispose();
  });
  return (...args: string[]) => harness.behavior.runCli(args, { cwd: repo.root, threadId: "thr_1" });
}

it("writes and publishes a guide to a real worktree", async () => {
  const repo = new Repo({ "a.ts": numbered(10) });
  repo.write({ "a.ts": numbered(11) });
  const run = openCli(repo);

  await run("create", "Guide", "--base", "main", "--overview", "Overview");
  await run("route", "create", "read", "Reading");
  const step = await run("step", "create", "read", "Last line", "a.ts:11");
  expect(parse(step.stdout ?? "")).toEqual({ step: "read/1", step_lines: 1, route_lines: 1, unplaced_lines: 0 });
  const published = await run("publish");
  expect(parse(published.stdout ?? "")).toMatchObject({ routes: [{ route: "read", steps: 1, lines: 1 }] });
});

it("reports a broken rule and a wrong base as errors of the command", async () => {
  const run = openCli(new Repo());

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
  const scan = await experimental_scanPublicSdkOnly(fileURLToPath(new URL("..", import.meta.url)), { allow } as never);

  expect(scan).toMatchObject({ violations: [], privateDependencies: [] });
});
