import { existsSync, readdirSync, rmSync, utimesSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { readEdits, readVersionPatch } from "../../src/infrastructure/git/file-version";
import { dropOldObjects } from "../../src/infrastructure/git/object-directory";
import { openRepository } from "../../src/infrastructure/git/repository";
import { readWorktreeDiff } from "../../src/infrastructure/git/worktree-diff-reader";
import { createObjectDirectory, numbered, Repo, text } from "./repo";

let objects: string;

beforeEach(() => {
  objects = createObjectDirectory();
});

async function readVersion(repo: Repo, path = "a.ts", base = "main"): Promise<string> {
  const { files } = await readWorktreeDiff({ path: repo.root, base: base }, objects);
  return files.find((file) => file.path === path)?.version ?? "not changed";
}

const compare = async (repo: Repo, from: string, to: string) =>
  (await readEdits(await openRepository(repo.root, objects), [{ from, to }]))[0];

describe("version of a file", () => {
  it("stays when the same content is committed or rebased", async () => {
    const repo = new Repo({ "a.ts": numbered(20) });
    repo.write({ "a.ts": `first\n${numbered(20)}`, "new.ts": text(1) });
    const before = [await readVersion(repo), await readVersion(repo, "new.ts")];

    repo.commit();
    expect([await readVersion(repo), await readVersion(repo, "new.ts")]).toEqual(before);

    repo.git("switch", "--quiet", "main");
    repo.commit({ "other.ts": text(1) });
    repo.git("switch", "--quiet", "feature");
    repo.git("rebase", "--quiet", "main");
    expect([await readVersion(repo), await readVersion(repo, "new.ts")]).toEqual(before);
  });

  it("changes with every edit, of a renamed and of a binary file too", async () => {
    const repo = new Repo({ "old.ts": numbered(20), "logo.bin": Buffer.from([0, 1]) });
    repo.git("mv", "old.ts", "a.ts");
    repo.write({ "logo.bin": Buffer.from([0, 2]) });
    const before = [await readVersion(repo), await readVersion(repo, "logo.bin")];
    repo.write({ "a.ts": numbered(21), "logo.bin": Buffer.from([0, 3]) });
    const after = [await readVersion(repo), await readVersion(repo, "logo.bin")];

    expect(new Set([...before, ...after]).size).toBe(4);
  });
});

describe("patch of a version", () => {
  it("shows an uncommitted edit after the file has moved on", async () => {
    const repo = new Repo({ "a.ts": numbered(20) });
    repo.write({ "a.ts": numbered(21), "new.ts": text("x") });
    const [edited, added] = [await readVersion(repo), await readVersion(repo, "new.ts")];
    repo.write({ "a.ts": text("rewritten") });
    repo.remove("new.ts");

    const repository = await openRepository(repo.root, objects);
    expect((await readVersionPatch(repository, edited)).patch).toMatch(/@@\n line 1\n[^]*\n line 20\n\+line 21\n$/);
    expect((await readVersionPatch(repository, added)).patch).toMatch(/@@ -0,0 \+1 @@\n\+x\n$/);
  });

  it("is refused when it is huge, lost or not a version", async () => {
    const repo = new Repo();
    repo.write({ "a.ts": "x".repeat(4_000_001), "lost.ts": text(1) });
    const [huge, lost] = [await readVersion(repo), await readVersion(repo, "lost.ts")];
    const repository = await openRepository(repo.root, objects);
    await expect(readVersionPatch(repository, huge)).rejects.toThrow("too large");
    await expect(readVersionPatch(repository, "--output=x..y")).rejects.toThrow("is not a version");

    rmSync(objects, { recursive: true });
    await expect(readVersionPatch(await openRepository(repo.root, objects), lost)).rejects.toThrow("no longer stored");
  });
});

describe("edits between versions", () => {
  it("are listed for both sides", async () => {
    const repo = new Repo({ "a.ts": numbered(10) });
    repo.write({ "a.ts": numbered(12) });
    const before = await readVersion(repo);
    repo.commit();
    repo.git("switch", "--quiet", "main");
    repo.commit({ "a.ts": `zero\n${numbered(10)}` });
    repo.git("switch", "--quiet", "feature");
    repo.git("rebase", "--quiet", "main");
    repo.write({ "a.ts": `zero\n${numbered(12).replace("line 5\n", "")}` });

    const top = { start: 1, count: 0, newStart: 1, newCount: 1 };
    expect(await compare(repo, before, await readVersion(repo))).toEqual({
      old: [top],
      new: [top, { start: 5, count: 1, newStart: 6, newCount: 0 }],
    });
  });

  it("are unknown when a version is lost", async () => {
    const repo = new Repo();
    repo.write({ "a.ts": text(1) });
    const before = await readVersion(repo);
    rmSync(objects, { recursive: true });
    repo.write({ "a.ts": text(2) });

    expect(await compare(repo, before, await readVersion(repo))).toBeNull();
    expect(await compare(repo, "", before)).toBeNull();
  });
});

it("drops contents that were not used for a month", async () => {
  const repo = new Repo();
  repo.write({ "a.ts": text(1), "b.ts": text(2) });
  await readVersion(repo);
  const [old, recent] = (readdirSync(objects, { recursive: true }) as string[])
    .filter((path) => path.includes("/"))
    .map((path) => join(objects, path));
  utimesSync(old!, new Date("2026-01-01"), new Date("2026-01-01"));
  utimesSync(recent!, new Date("2026-01-20"), new Date("2026-01-20"));

  await dropOldObjects(objects, new Date("2026-02-10"));

  expect([old, recent].map((path) => existsSync(path!))).toEqual([false, true]);
});
