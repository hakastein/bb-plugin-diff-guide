import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export class Repo {
  readonly root = realpathSync(mkdtempSync(join(tmpdir(), "repo-")));

  constructor(files: Record<string, string | Buffer> = {}) {
    this.git("init", "--quiet", "--initial-branch=main");
    this.commit(files);
    this.git("switch", "--quiet", "--create", "feature");
  }

  git(...args: string[]): string {
    return execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args], {
      cwd: this.root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  }

  write(files: Record<string, string | Buffer>): void {
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(dirname(join(this.root, path)), { recursive: true });
      writeFileSync(join(this.root, path), content);
    }
  }

  remove(path: string): void {
    rmSync(join(this.root, path), { recursive: true });
  }

  commit(files: Record<string, string | Buffer> = {}): void {
    this.write(files);
    this.git("add", "--all");
    this.git("commit", "--quiet", "--allow-empty", "--message", "change");
  }
}

/** An empty directory for the git objects the plugin writes. */
export function createObjectDirectory(): string {
  return mkdtempSync(join(tmpdir(), "objects-"));
}

export function text(...lines: (string | number)[]): string {
  return lines.map((line) => `${line}\n`).join("");
}

/** `count` lines: `<prefix>1`, `<prefix>2`, … */
export function numbered(count: number, prefix = "line "): string {
  return text(...Array.from({ length: count }, (_, i) => `${prefix}${i + 1}`));
}
