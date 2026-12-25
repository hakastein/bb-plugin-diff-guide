import { tmpdir } from "node:os";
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
import { createObjectDirectory, numbered, Repo } from "./infrastructure/repo";

/** The plugin as the agent and the tab of one thread call it; commands run in the root of the repository. */
function openPlugin(repo: Repo) {
  const machine = experimental_createHostEntryHarness(hostEntry, {
    experimental_paths: { dataDir: createObjectDirectory(), tempDir: tmpdir() },
  });
  const { bb, harness } = createFakePluginHost({
    pluginId: "diff-guide",
    sdk: {
      threads: {
        get: async () => ({ environmentId: "env_1" }),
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
    run: (...args: string[]) => harness.behavior.runCli(args, { cwd: repo.root, threadId: "thr_1" }),
    call: (method: string, input: unknown) => harness.behavior.callRpc(method, input),
  };
}

it("writes a guide with commands and reads it in the tab", async () => {
  const repo = new Repo({ "a.ts": numbered(10) });
  repo.write({ "a.ts": numbered(11) });
  const { run, call } = openPlugin(repo);

  await run("create", "Guide", "--base", "main", "--overview", "Overview");
  await run("route", "create", "read", "Reading", "--reason", "Why");
  const step = await run("step", "create", "read", "Last line", "a.ts:11");
  expect(parse(step.stdout ?? "")).toEqual({ step: "read/1", step_lines: 1, route_lines: 1, unplaced_lines: 0 });
  const described = await run("file", "describe", "read", "a.ts:11", "One more line");
  expect(parse(described.stdout ?? "")).toEqual({ route: "read", file: "a.ts" });
  expect(parse((await run("show")).stdout ?? "")).toMatchObject({
    routes: [{ files: [{ file: "a.ts", note: "One more line", key_code: "a.ts:11" }] }],
  });
  const published = await run("publish");
  expect(parse(published.stdout ?? "")).toMatchObject({ routes: [{ route: "read", steps: 1, lines: 1 }] });

  const [guide] = (await call("listGuides", { threadId: "thr_1" })) as GuideSummary[];
  const { files } = (await call("openGuide", { id: guide?.id })) as OpenGuide;
  expect(parse(published.stdout ?? "")).toMatchObject({ link: `::diff-guide{id="${guide?.id}"}` });
  expect(await call("readTitle", { id: guide?.id })).toBe("Guide");
  const marks = [{ file: "a.ts", version: files[0]?.version, lines: ["+11"] }];
  await call("markLines", { id: guide?.id, marks, isRead: true });
  expect(await call("openGuide", { id: guide?.id })).toMatchObject({
    guide: { title: "Guide", routes: [{ reason: "Why" }] },
    read: marks,
  });
  expect(parse((await run("list")).stdout ?? "")).toMatchObject([
    { guide: guide?.id, merged: false, read_lines: 1, changed_lines: 1 },
  ]);
  expect(await call("readPatch", { id: guide?.id, version: files[0]?.version })).toContain("+line 11");
  await expect(call("openGuide", { id: "x" })).rejects.toThrow("there is no guide x");
});

it("keeps what is read when the code changes", async () => {
  const repo = new Repo({ "a.ts": numbered(10) });
  repo.write({ "a.ts": numbered(30) });
  const { run, call } = openPlugin(repo);
  await run("create", "Guide", "--base", "main", "--overview", "Overview");
  await run("route", "create", "r", "Route", "--reason", "Why");
  await run("step", "create", "r", "Start", "a.ts:11-20");
  await run("step", "create", "r", "End", "a.ts:21-30");
  await run("file", "describe", "r", "a.ts", "Twenty more lines");
  await run("publish");
  const [{ id } = { id: "" }] = (await call("listGuides", { threadId: "thr_1" })) as GuideSummary[];
  const open = async () => (await call("openGuide", { id })) as OpenGuide;
  const readProgress = async () => parse((await run("list")).stdout ?? "")[0];
  const { files } = await open();
  await call("markLines", {
    id,
    marks: [{ file: "a.ts", version: files[0]?.version, lines: ["+12", "+29"] }],
    isRead: true,
  });

  repo.write({ "a.ts": `first\n${numbered(30).replace("line 12\n", "")}` });
  expect(await call("readVersion", { id })).not.toMatchObject({ files: [{ version: files[0]?.version }] });
  expect((await call("readPatch", { id, version: files[0]?.version })) as string).toContain("+line 12\n");
  expect(parse((await run("unplaced")).stdout ?? "")).toEqual({ unplaced_lines: 1, unplaced: ["a.ts:1"] });
  expect(parse((await run("show")).stdout ?? "")).toMatchObject({
    routes: [{ steps: [{ step: "r/1", edited: true, pieces: ["a.ts:12-20"] }, { pieces: ["a.ts:21-30"] }] }],
  });

  expect((await open()).read).toMatchObject([{ lines: ["+29"], edited: ["+1"] }]);
  expect(await readProgress()).toMatchObject({ read_lines: 1, changed_lines: 20 });
  repo.commit();
  expect(await readProgress()).toMatchObject({ read_lines: 1, changed_lines: 20 });

  repo.remove(".git");
  expect(await readProgress()).toMatchObject({ guide: id, problem: expect.stringContaining("is not a git worktree") });
  await expect(call("openGuide", { id })).rejects.toMatchObject({ code: "conflict" });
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
