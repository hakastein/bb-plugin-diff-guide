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
import type { ReadMark } from "../src/domain/read-marks";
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
  const run = (...args: string[]) => harness.behavior.runCli(args, { cwd: repo.root, threadId: "thr_1" });
  return {
    run,
    print: async (...args: string[]) => parse((await run(...args)).stdout ?? ""),
    call: (method: string, input: unknown) => harness.behavior.callRpc(method, input),
  };
}

const tick = (route: string, file: string, version: string | undefined, lines: string[]) => ({
  route,
  file,
  version,
  lines,
});

it("writes a guide with commands and reads it in the tab", async () => {
  const repo = new Repo({ "a.ts": numbered(10) });
  repo.write({ "a.ts": numbered(11) });
  const { run, print, call } = openPlugin(repo);

  await run("create", "Guide", "--base", "main", "--overview", "Overview");
  expect(await print("route", "create", "read", "Reading")).toEqual({ route: "read" });
  expect(await print("route", "update", "read", "--reason", "Why")).toEqual({ route: "read" });
  expect(await print("step", "create", "read", "Last line", "a.ts:11")).toEqual({
    step: "read/1",
    step_lines: 1,
    route_lines: 1,
    unplaced_lines: 0,
  });
  expect(await print("file", "describe", "read", "a.ts:11", "One more line")).toEqual({ route: "read", file: "a.ts" });
  expect(await print("node", "create", "read", "Reading")).toEqual({ node: "read" });
  expect(await print("node", "create", "queue", "Queue")).toEqual({ node: "queue" });
  expect(await print("edge", "create", "read", "queue", "job")).toEqual({ edge: "read queue" });
  const shown = await print("show");
  expect(shown).toMatchObject({
    routes: [
      {
        route: "read",
        title: "Reading",
        reason: "Why",
        files: [{ file: "a.ts", note: "One more line", key_code: "a.ts:11" }],
        steps: [{ step: "read/1", title: "Last line", pieces: ["a.ts:11"] }],
        read_files: 0,
        total_files: 1,
      },
    ],
    nodes: { read: "Reading", queue: "Queue" },
    edges: [{ from: "read", to: "queue", title: "job" }],
  });
  expect(shown).not.toHaveProperty("blocks");
  expect(shown.routes[0]).not.toHaveProperty("block");
  const published = await print("publish");
  expect(published).toMatchObject({ routes: [{ route: "read", steps: 1, lines: 1, read_files: 0, total_files: 1 }] });
  expect(published).not.toHaveProperty("blocks");

  const [guide] = (await call("listGuides", { threadId: "thr_1" })) as GuideSummary[];
  const { files } = (await call("openGuide", { id: guide?.id })) as OpenGuide;
  expect(published).toMatchObject({ published: guide?.id, link: `::diff-guide{id="${guide?.id}"}` });
  expect(await call("readTitle", { id: guide?.id })).toBe("Guide");
  const item = tick("read", "a.ts", files[0]?.version, ["+11"]);
  await call("setRead", { id: guide?.id, items: [item], isRead: true });
  expect(await call("openGuide", { id: guide?.id })).toMatchObject({
    guide: { title: "Guide", routes: [{ reason: "Why" }] },
    marks: [{ ...item, isEdited: false }],
  });
  const [listed] = await print("list");
  expect(listed).toMatchObject({
    guide: guide?.id,
    worktree: repo.root,
    merged: false,
    read_files: 1,
    total_files: 1,
    changed_lines: 1,
  });
  expect(listed).not.toHaveProperty("blocks");
  expect(await call("readPatch", { id: guide?.id, version: files[0]?.version })).toContain("+line 11");
  await expect(call("openGuide", { id: "x" })).rejects.toThrow("there is no guide x");
});

it("groups routes into blocks and reads them in the tab", async () => {
  const repo = new Repo({ "a.ts": numbered(10) });
  repo.write({ "a.ts": numbered(30), "b.ts": numbered(5) });
  const { run, print, call } = openPlugin(repo);
  await run("create", "Guide", "--base", "main", "--overview", "Overview");

  expect(await print("block", "create", "ui", "Screen", "--summary", "What the reader sees")).toEqual({ block: "ui" });
  await run("block", "create", "core", "Draft", "--before", "ui");
  await run("block", "create", "extra", "Extra");
  expect(await print("block", "update", "core", "--title", "Core", "--summary", "Rules")).toEqual({ block: "core" });
  expect(await print("block", "delete", "extra")).toEqual({ deleted: "extra" });
  await run("route", "create", "rules", "Rules", "--reason", "Why", "--block", "core");
  await run("route", "create", "tab", "Tab", "--reason", "Why", "--block", "core");
  await run("route", "update", "tab", "--block", "ui");
  await run("step", "create", "rules", "Step", "a.ts:11-20");
  await run("step", "create", "tab", "Step", "a.ts:21-30", "b.ts");
  for (const [route, file] of [
    ["rules", "a.ts"],
    ["tab", "a.ts"],
    ["tab", "b.ts"],
  ] as const)
    await run("file", "describe", route, file, "Note");
  for (const [id, title] of [
    ["core", "Core"],
    ["ui", "Screen"],
  ] as const)
    await run("node", "create", id, title);
  await run("edge", "create", "core", "ui");
  for (const id of ["rules", "tab"]) await run("node", "create", id, "Draft", "--block", "ui");
  await run("edge", "create", "rules", "tab", "calls", "--block", "ui");
  await run("edge", "create", "tab", "rules", "--block", "ui");
  await run("edge", "delete", "rules", "tab", "--block", "ui");
  expect(await print("show")).toMatchObject({
    blocks: [
      { block: "core", title: "Core", summary: "Rules", read_files: 0, total_files: 1 },
      {
        block: "ui",
        title: "Screen",
        summary: "What the reader sees",
        nodes: { rules: "Draft", tab: "Draft" },
        edges: [{ from: "tab", to: "rules" }],
        read_files: 0,
        total_files: 2,
      },
    ],
    routes: [
      { route: "rules", block: "core", read_files: 0, total_files: 1 },
      { route: "tab", block: "ui", read_files: 0, total_files: 2 },
    ],
    nodes: { core: "Core", ui: "Screen" },
    edges: [{ from: "core", to: "ui" }],
  });

  await run("node", "delete", "rules", "--block", "ui");
  await run("node", "update", "tab", "Tab", "--block", "ui");
  expect(await print("publish")).toMatchObject({
    blocks: [
      { block: "core", routes: 1, lines: 10, read_files: 0, total_files: 1 },
      { block: "ui", routes: 1, lines: 15, read_files: 0, total_files: 2 },
    ],
  });

  const listGuides = async () => (await call("listGuides", { threadId: "thr_1" })) as GuideSummary[];
  const [{ id } = { id: "" }] = await listGuides();
  const { guide, files } = (await call("openGuide", { id })) as OpenGuide;
  expect(guide.blocks).toMatchObject([{ id: "core" }, { id: "ui", nodes: [{ id: "tab", title: "Tab" }], edges: [] }]);
  const versionOf = (path: string) => files.find((file) => file.path === path)?.version;
  const linesOf = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `+${from + i}`);
  const shared = [
    tick("rules", "a.ts", versionOf("a.ts"), linesOf(11, 20)),
    tick("tab", "a.ts", versionOf("a.ts"), linesOf(21, 30)),
  ];
  await call("setRead", { id, items: shared, isRead: true });
  expect(await print("list")).toMatchObject([{ blocks: 2, read_files: 2, total_files: 3, changed_lines: 25 }]);
  expect(await listGuides()).toMatchObject([{ isFinished: false }]);
  await call("setRead", { id, items: [tick("tab", "b.ts", versionOf("b.ts"), linesOf(1, 5))], isRead: true });
  expect(await listGuides()).toMatchObject([{ isFinished: true }]);
  await call("setRead", { id, items: shared, isRead: false });
  expect(await print("list")).toMatchObject([{ read_files: 1, total_files: 3 }]);
});

it("keeps a file read in the routes an edit does not touch", async () => {
  const repo = new Repo({ "a.ts": numbered(10) });
  repo.write({ "a.ts": numbered(30) });
  const { run, print, call } = openPlugin(repo);
  await run("create", "Guide", "--base", "main", "--overview", "Overview");
  for (const [route, piece] of [
    ["start", "a.ts:11-20"],
    ["end", "a.ts:21-30"],
  ] as const) {
    await run("route", "create", route, "Route", "--reason", "Why");
    await run("step", "create", route, "Step", piece);
    await run("file", "describe", route, "a.ts", "Ten more lines");
  }
  await run("publish");
  const [{ id } = { id: "" }] = (await call("listGuides", { threadId: "thr_1" })) as GuideSummary[];
  const open = async () => (await call("openGuide", { id })) as OpenGuide;
  const readProgress = async () => (await print("list"))[0];
  const { files } = await open();
  const version = files[0]?.version;
  const linesFrom = (from: number) => Array.from({ length: 10 }, (_, i) => `+${from + i}`);
  const start = tick("start", "a.ts", version, linesFrom(11));
  const end = tick("end", "a.ts", version, linesFrom(21));
  await call("setRead", { id, items: [start, end], isRead: true });

  repo.write({ "a.ts": `first\nsecond\n${numbered(30).replace("line 12\n", "")}` });
  expect(await call("readVersion", { id })).not.toMatchObject({ files: [{ version }] });
  expect((await call("readPatch", { id, version })) as string).toContain("+line 12\n");
  expect(await print("unplaced")).toEqual({ unplaced_lines: 2, unplaced: ["a.ts:1-2"] });
  expect(await print("show")).toMatchObject({
    routes: [
      { steps: [{ step: "start/1", edited: true, pieces: ["a.ts:13-21"] }], read_files: 0, total_files: 1 },
      { steps: [{ step: "end/1", pieces: ["a.ts:22-31"] }], read_files: 1, total_files: 1 },
    ],
  });

  const opened = await open();
  const markOf = (route: string): ReadMark | undefined => opened.marks.find((mark) => mark.route === route);
  expect(markOf("start")).toMatchObject({ lines: [], isEdited: true });
  expect(markOf("end")).toMatchObject({ version: opened.files[0]?.version, lines: linesFrom(22), isEdited: false });
  await expect(call("setRead", { id, items: [start], isRead: true })).rejects.toMatchObject({ code: "conflict" });
  expect(await readProgress()).toMatchObject({ read_files: 1, total_files: 3, changed_lines: 21 });
  repo.commit();
  expect(await readProgress()).toMatchObject({ read_files: 1, total_files: 3, changed_lines: 21 });

  repo.remove(".git");
  expect(await readProgress()).toMatchObject({ guide: id, problem: expect.stringContaining("is not a git worktree") });
  const shown = await print("show");
  expect(shown).toMatchObject({ problem: expect.stringContaining("is not a git worktree") });
  expect(shown.routes[0]).not.toHaveProperty("total_files");
  await expect(call("openGuide", { id })).rejects.toMatchObject({ code: "conflict" });
});

it("deletes only the guide it is told to", async () => {
  const { run, print } = openPlugin(new Repo());
  const { guide: older } = await print("create", "Older", "--base", "main");
  const { guide: latest } = await print("create", "Latest", "--base", "main");
  const listIds = async () => (await print("list")).map(({ guide }: { guide: string }) => guide).sort();

  expect(await run("delete")).toMatchObject({ exitCode: 1 });
  expect(await listIds()).toEqual([older, latest].sort());
  expect(await print("delete", older)).toEqual({ deleted: older });
  expect(await listIds()).toEqual([latest]);
});

it("pairs a deleted file with a new one and forgets the pair", async () => {
  const repo = new Repo({ "old.ts": numbered(3, "old ") });
  repo.remove("old.ts");
  repo.write({ "new.ts": numbered(5, "new ") });
  const { run, print } = openPlugin(repo);
  await run("create", "Guide", "--base", "main");

  expect(await print("move", "create", "old.ts", "new.ts")).toEqual({ moved: "old.ts", to: "new.ts" });
  expect(await print("move", "delete", "old.ts")).toEqual({ deleted: "old.ts" });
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
  const violations = scan.violations.filter(({ file }) => !/^\.lgtm[/\\]/.test(file));

  expect({ ...scan, violations }).toMatchObject({ violations: [], privateDependencies: [] });
});
