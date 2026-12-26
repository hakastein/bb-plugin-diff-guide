import { mkdirSync, readFileSync, utimesSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readWorktreeDiff } from "../../src/infrastructure/git/worktree-diff-reader";
import { WorktreeError } from "../../src/infrastructure/git/worktree-error";
import { createObjectDirectory, numbered, Repo, text } from "./repo";

const read = async (repo: Repo, base = "main") =>
  Object.fromEntries(
    (await readWorktreeDiff({ path: repo.root, base }, createObjectDirectory())).files.map((file) => [file.path, file]),
  );

describe("diff of a worktree", () => {
  it("joins commits, staged and unstaged edits and untracked files", async () => {
    const repo = new Repo({ "a.txt": text(1, 2, 3), "b.txt": text(1), "c.txt": text(1) });
    repo.commit({ "a.txt": text(1, "two", 3) });
    repo.write({ "b.txt": text(1, 2) });
    repo.git("add", "b.txt");
    repo.write({ "c.txt": text(0, 1), "dir/new.txt": text("x", "y") });

    const files = await read(repo);

    expect(files["a.txt"]).toMatchObject({ added: [{ from: 2, to: 2 }], removed: [{ from: 2, to: 2, after: 1 }] });
    expect(files["b.txt"]).toMatchObject({ added: [{ from: 2, to: 2 }], removed: [] });
    expect(files["c.txt"]).toMatchObject({ added: [{ from: 1, to: 1 }], removed: [] });
    expect(files["dir/new.txt"]).toMatchObject({ kind: "added", added: [{ from: 1, to: 2 }], newLines: 2 });
  });

  it("starts where the branch forked from the base", async () => {
    const repo = new Repo({ "a.txt": text(1) });
    repo.commit({ "b.txt": text(1) });
    repo.git("switch", "--quiet", "main");
    repo.commit({ "a.txt": text("changed on main") });
    repo.git("switch", "--quiet", "feature");

    expect(Object.keys(await read(repo))).toEqual(["b.txt"]);
  });

  it("describes deleted, renamed, binary and mode-only files", async () => {
    const repo = new Repo({
      "deleted.txt": text(1, 2),
      "old name.txt": numbered(20),
      "moved.txt": numbered(20, "m"),
      "image.bin": Buffer.from([0, 1]),
      "run.sh": text("echo"),
    });
    repo.remove("deleted.txt");
    repo.git("mv", "old name.txt", "new name.txt");
    repo.git("mv", "moved.txt", "edited.txt");
    repo.write({ "edited.txt": numbered(21, "m"), "image.bin": Buffer.from([0, 2]) });
    repo.git("update-index", "--chmod=+x", "run.sh");
    repo.git("commit", "--quiet", "--message", "mode");
    repo.git("checkout", "--", "run.sh");

    const files = await read(repo);

    expect(files["deleted.txt"]).toMatchObject({ kind: "deleted", removed: [{ from: 1, to: 2 }] });
    expect(files["new name.txt"]).toMatchObject({ kind: "renamed", oldPath: "old name.txt", added: [], removed: [] });
    expect(files["edited.txt"]).toMatchObject({ kind: "renamed", oldPath: "moved.txt", added: [{ from: 21, to: 21 }] });
    expect(files["image.bin"]).toMatchObject({ binary: true, added: [], removed: [] });
    expect(files["run.sh"]).toMatchObject({ kind: "modified", added: [], removed: [] });
  });

  it("compares a moved file with the old one, however much of it was rewritten", async () => {
    const repo = new Repo({ "old.ts": text(1, 2, 3) });
    repo.remove("old.ts");
    repo.write({ "new.ts": text("a", "b", "c", "d", 2, "e", "f", "g") });
    const moves = [
      { from: "old.ts", to: "new.ts" },
      { from: "gone.ts", to: "new.ts" },
    ];

    const { files } = await readWorktreeDiff({ path: repo.root, base: "main", moves }, createObjectDirectory());

    expect(files).toMatchObject([
      {
        path: "new.ts",
        oldPath: "old.ts",
        kind: "renamed",
        added: [
          { from: 1, to: 4 },
          { from: 6, to: 8 },
        ],
        removed: [
          { from: 1, to: 1 },
          { from: 3, to: 3 },
        ],
      },
    ]);
  });

  it("keeps unusual file names and lines that look like patch headers", async () => {
    const repo = new Repo({ "q.sql": text("-- note", "select") });
    repo.write({ "q.sql": text("select", "++ x"), 'кавычка".txt': text(1), " lead.txt": text(1) });

    const files = await read(repo);

    expect(Object.keys(files).sort()).toEqual([" lead.txt", "q.sql", 'кавычка".txt']);
    expect(files["q.sql"]).toMatchObject({ removed: [{ from: 1, to: 1 }], added: [{ from: 2, to: 2 }] });
  });

  it("ignores the reader's git diff settings", async () => {
    const repo = new Repo({ "a.txt": text(1) });
    repo.write({ "a.txt": text(2) });
    repo.git("config", "diff.noprefix", "true");
    repo.git("config", "color.ui", "always");
    repo.git("config", "diff.external", "false");

    expect(Object.keys(await read(repo))).toEqual(["a.txt"]);
  });

  it("sees an edit made in the same instant as the index", async () => {
    const repo = new Repo({ "a.txt": text(1) });
    const instant = new Date("2026-01-01T00:00:00.000Z");
    const freeze = (path: string) => utimesSync(join(repo.root, path), instant, instant);
    repo.git("config", "core.trustctime", "false");
    freeze("a.txt");
    repo.git("add", "--all");
    repo.write({ "a.txt": text(2) }); // the same size
    freeze("a.txt");
    freeze(".git/index");

    expect(Object.keys(await read(repo))).toEqual(["a.txt"]);
  });

  it("skips ignored files and nested repositories", async () => {
    const repo = new Repo({ ".gitignore": "ignored\n" });
    repo.write({ ignored: "x" });
    mkdirSync(join(repo.root, "nested"));
    repo.git("init", "--quiet", "nested");
    repo.write({ "nested/file": "x" });

    expect(await read(repo)).toEqual({});
  });

  it("leaves the repository as it was", async () => {
    const repo = new Repo({ "a.txt": text(1) });
    repo.write({ "a.txt": text(2), "new.txt": text(1) });
    const state = () => [
      repo.git("status", "--porcelain"),
      repo.git("count-objects"),
      readFileSync(join(repo.root, ".git/index")).toString("hex"),
    ];
    const before = state();

    await read(repo);

    expect(state()).toEqual(before);
  });

  it("reads a linked worktree from its subdirectory", async () => {
    const repo = new Repo({ "a.txt": text(1) });
    repo.git("worktree", "add", "--quiet", "-b", "linked", "linked", "main");
    repo.write({ "linked/dir/b.txt": text(1) });

    const diff = await readWorktreeDiff({ path: join(repo.root, "linked/dir"), base: "main" }, createObjectDirectory());

    expect(diff.worktree).toBe(join(repo.root, "linked"));
    expect(diff.files.map((file) => file.path)).toEqual(["dir/b.txt"]);
  });

  it("reads a worktree with a merge conflict", async () => {
    const repo = new Repo({ "a.txt": text(1) });
    repo.commit({ "a.txt": text("feature") });
    repo.git("switch", "--quiet", "main");
    repo.commit({ "a.txt": text("main") });
    repo.git("switch", "--quiet", "feature");
    expect(() => repo.git("merge", "main")).toThrow();

    expect((await read(repo, "main~1"))["a.txt"]?.newLines).toBe(5);
  });

  it("names a wrong path or base", async () => {
    const repo = new Repo();
    await expect(readWorktreeDiff({ path: "/", base: "main" }, createObjectDirectory())).rejects.toThrow(
      new WorktreeError("/ is not a git worktree"),
    );
    await expect(read(repo, "nope")).rejects.toThrow(`base "nope" is not a commit in ${repo.root}`);
  });
});

describe("merged worktree", () => {
  const isMerged = async (repo: Repo) =>
    (await readWorktreeDiff({ path: repo.root, base: "main" }, createObjectDirectory())).isMerged;

  /** A branch with a rename, two commits and an untracked file. */
  function openBranch(): Repo {
    const repo = new Repo({ "a.txt": numbered(40), "old.txt": numbered(20) });
    repo.commit({ "a.txt": numbered(41) });
    repo.git("mv", "old.txt", "new.txt");
    repo.commit();
    repo.write({ "b.txt": text(1) });
    return repo;
  }

  function squashIntoMain(repo: Repo, ...lost: string[]): void {
    repo.git("add", "--all");
    repo.git("commit", "--quiet", "--message", "the rest");
    repo.git("switch", "--quiet", "main");
    repo.commit({ "a.txt": `zero\n${numbered(40)}` });
    repo.git("merge", "--squash", "feature");
    for (const path of lost) repo.git("rm", "--quiet", "--force", path);
    repo.git("commit", "--quiet", "--message", "squash");
    repo.commit({ "b.txt": text("edited later") });
    repo.git("switch", "--quiet", "feature");
  }

  it("is found by its squash commit, even after later edits of the base", async () => {
    const repo = openBranch();
    expect(await isMerged(repo)).toBe(false);

    squashIntoMain(repo);
    expect(await isMerged(repo)).toBe(true);
  });

  it("is not merged while the base lacks a part of the changes", async () => {
    const partly = openBranch();
    squashIntoMain(partly, "new.txt");
    expect(await isMerged(partly)).toBe(false);

    const edited = openBranch();
    squashIntoMain(edited);
    edited.write({ "b.txt": text(1, 2) });
    expect(await isMerged(edited)).toBe(false);
  });
});
