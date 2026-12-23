import { createFakePluginHost, experimental_scanPublicSdkOnly } from "@get-bb/plugin-sdk/testing";
import { experimental_createHostEntryHarness } from "@get-bb/plugin-sdk/testing/host";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import hostEntry from "../host";
import plugin from "../server";
import { numbered, Repo, text } from "./repo";

const cleanups: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

/** The plugin's CLI as an agent of thread `thr_1` calls it from the repository's root. */
function openCli(repo: Repo) {
  const machine = experimental_createHostEntryHarness(hostEntry);
  const { bb, harness } = createFakePluginHost({
    pluginId: "diff-guide",
    sdk: {
      threads: { get: async () => ({ environmentId: "env_1" }) },
      environments: { get: async () => ({ hostId: "host_1" }) },
    } as never,
    experimental_callHostRpc: ({ method, input }) => machine.experimental_call(method as "diff", input as never),
  });
  plugin(bb);
  cleanups.push(() => harness.lifecycle.dispose(), () => machine.experimental_dispose());

  const call = (args: string[], context = {}) =>
    harness.behavior.runCli(args, { cwd: repo.root, threadId: "thr_1", ...context });
  return {
    call,
    async run(...args: string[]) {
      const { exitCode, stdout, stderr } = await call(args);
      if (exitCode !== 0) throw new Error(stderr);
      return parse(stdout ?? "");
    },
  };
}

describe("diff-guide", () => {
  it("builds a guide one command at a time and publishes it", async () => {
    const repo = new Repo({ "a.ts": numbered(10) });
    repo.write({ "a.ts": numbered(10).replace("line 3\n", "line three\n").replace("line 9\n", ""), "b.ts": numbered(5), "logo.png": Buffer.from([0]) });
    const cli = openCli(repo);

    const created = await cli.run("create", "Whole branch", "--base", "main");
    expect(created).toMatchObject({
      worktree: repo.root,
      unplaced_lines: 8,
      unplaced: ["a.ts:3", "a.ts:old:9", "b.ts:1-5", "logo.png"],
    });

    await cli.run("route", "create", "read", "Reading");
    expect(await cli.run("step", "create", "read", "Third line", "a.ts:1-4", "--note", "Look here")).toEqual({
      step: "read/1",
      route_lines: 2,
      unplaced_lines: 6,
    });
    await cli.run("step", "create", "read", "Rest", "a.ts:old:9", "b.ts:1-2,3-5");
    await expect(cli.run("publish")).rejects.toThrow(/the overview is empty\nnot placed: logo\.png/);

    await cli.run("update", "--overview", "Renames the third line.");
    await cli.run("step", "update", "read/2", "a.ts:old:9", "b.ts", "logo.png");
    expect(await cli.run("publish")).toEqual({ published: created.guide });

    expect(await cli.run("show")).toMatchObject({
      overview: "Renames the third line.",
      routes: [
        {
          route: "read",
          steps: [
            { step: "read/1", note: "Look here", pieces: ["a.ts:1-4"] },
            { step: "read/2", title: "Rest", pieces: ["a.ts:old:9", "b.ts", "logo.png"] },
          ],
        },
      ],
    });
  });

  it("rejects a wrong piece and keeps what is already written", async () => {
    const repo = new Repo({ "a.ts": numbered(3), "same.ts": "x\n" });
    repo.write({ "a.ts": numbered(4) });
    const cli = openCli(repo);
    await cli.run("create", "Guide", "--base", "main");
    await cli.run("route", "create", "r", "Route");
    await cli.run("step", "create", "r", "Good", "a.ts:4");

    await expect(cli.run("step", "update", "r/1", "a.ts:4-9", "same.ts:1", "a.ts:3-2")).rejects.toThrow(
      /a\.ts: 4-9 ends after the last line, 4, of the new side\nsame\.ts is not changed in this diff\na\.ts: 3-2 is not a line range/,
    );
    expect((await cli.run("show")).routes[0].steps).toEqual([{ step: "r/1", title: "Good", pieces: ["a.ts:4"] }]);
  });

  it("counts a line placed in several steps once", async () => {
    const repo = new Repo();
    repo.write({ "a.ts": numbered(10) });
    const cli = openCli(repo);
    await cli.run("create", "Guide", "--base", "main");
    await cli.run("route", "create", "r", "Route");
    await cli.run("step", "create", "r", "One", "a.ts:1-6");
    expect(await cli.run("step", "create", "r", "Two", "a.ts:4-8")).toMatchObject({ route_lines: 8, unplaced_lines: 2 });
  });

  it("limits the length of a route except the mechanical one", async () => {
    const repo = new Repo();
    repo.write({ "a.ts": numbered(401), "package-lock.json": numbered(900) });
    const cli = openCli(repo);
    await cli.run("create", "Guide", "--base", "main", "--overview", "Overview");
    await cli.run("route", "create", "noise", "Mechanical changes", "--kind", "mechanical");
    await cli.run("route", "create", "r", "Route");
    await cli.run("step", "create", "noise", "Lock file", "package-lock.json");
    await cli.run("step", "create", "r", "Code", "a.ts");

    await expect(cli.run("publish")).rejects.toThrow("route r has 401 changed lines, the limit is 400; split it");
    await expect(cli.run("route", "create", "more", "More", "--kind", "mechanical")).rejects.toThrow(
      "route noise is already the mechanical one",
    );
    expect((await cli.run("show")).routes.map(({ route }: { route: string }) => route)).toEqual(["r", "noise"]);
  });

  it("checks published guides against the code as it is now", async () => {
    const repo = new Repo();
    repo.write({ "a.ts": numbered(5) });
    const cli = openCli(repo);
    await cli.run("create", "Guide", "--base", "main", "--overview", "Overview");
    await cli.run("route", "create", "r", "Route");
    await cli.run("step", "create", "r", "Code", "a.ts:1-5");
    await cli.run("publish");

    repo.commit({ "a.ts": numbered(4), "b.ts": numbered(2) });

    expect(await cli.run("unplaced")).toEqual({ unplaced_lines: 2, unplaced: ["b.ts:1-2"] });
    await expect(cli.run("publish")).rejects.toThrow(
      /step r\/1: a\.ts: 1-5 ends after the last line, 4, of the new side\nnot placed: b\.ts:1-2/,
    );
  });

  it("orders routes and steps with --before", async () => {
    const repo = new Repo();
    repo.write({ "a.ts": numbered(3) });
    const cli = openCli(repo);
    await cli.run("create", "Guide", "--base", "main");
    for (const id of ["a", "b"]) await cli.run("route", "create", id, id);
    await cli.run("route", "create", "c", "c", "--before", "b");
    await cli.run("route", "update", "b", "--before", "a");
    for (const n of ["1", "2", "3"]) await cli.run("step", "create", "a", n, `a.ts:${n}`);
    await cli.run("step", "update", "a/3", "--before", "a/1");
    await cli.run("step", "delete", "a/2");

    const { routes } = await cli.run("show");
    expect(routes.map(({ route }: { route: string }) => route)).toEqual(["b", "a", "c"]);
    expect(routes[1].steps.map(({ step }: { step: string }) => step)).toEqual(["a/3", "a/1"]);
  });

  it("draws a diagram", async () => {
    const cli = openCli(new Repo());
    await cli.run("create", "Guide", "--base", "main");
    for (const id of ["api", "db", "log"]) await cli.run("node", "create", id, id.toUpperCase());
    await cli.run("edge", "create", "api", "db", "writes");
    await cli.run("edge", "create", "api", "log");
    await cli.run("node", "delete", "log");

    await expect(cli.run("edge", "create", "api", "log")).rejects.toThrow("has no node log");
    expect(await cli.run("show")).toMatchObject({
      nodes: { api: "API", db: "DB" },
      edges: [{ from: "api", to: "db", title: "writes" }],
    });
  });

  it("limits texts", async () => {
    const cli = openCli(new Repo());
    await expect(cli.run("create", "x".repeat(81), "--base", "main")).rejects.toThrow("is 81 characters long, the limit is 80");
    await expect(cli.run("create", " ", "--base", "main")).rejects.toThrow("the title is empty");
    await cli.run("create", "Guide", "--base", "main");
    await expect(cli.run("route", "create", "r", "two\nlines")).rejects.toThrow("must be a single line");
  });

  it("works on the latest guide of the thread unless --guide names another", async () => {
    const cli = openCli(new Repo());
    const first = await cli.run("create", "First", "--base", "main");
    await cli.run("create", "Second", "--base", "main");

    expect((await cli.run("show")).title).toBe("Second");
    expect((await cli.run("show", "--guide", first.guide)).title).toBe("First");
    const other = await cli.call(["show"], { threadId: "thr_2" });
    expect(other.stderr).toContain("this thread has no guide");

    await cli.run("delete", first.guide);
    expect((await cli.run("list")).map(({ title }: { title: string }) => title)).toEqual(["Second"]);
  });

  it("asks for the machine outside a thread", async () => {
    const repo = new Repo({ "a.ts": text(1) });
    const cli = openCli(repo);
    const args = ["create", "Guide", "--base", "main"];
    expect((await cli.call(args, { threadId: undefined })).stderr).toContain("--machine <id>");
    expect((await cli.call([...args, "--machine", "host_1"], { threadId: undefined })).exitCode).toBe(0);
  });
});

it("uses only the public SDK", async () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const scan = await experimental_scanPublicSdkOnly(root, { allow: [/^(diff|yaml|vitest(\/config)?)$/] } as never);
  expect(scan.violations).toEqual([]);
  expect(scan.privateDependencies).toEqual([]);
});
