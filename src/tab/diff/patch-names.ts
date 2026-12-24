import type { ChangedFile } from "../../domain/diff";

/** Names of both sides of a file in a git patch. */
export function getPatchNames({ kind, path, oldPath }: ChangedFile): { oldFileName: string; newFileName: string } {
  return {
    oldFileName: kind === "added" ? "/dev/null" : `a/${oldPath ?? path}`,
    newFileName: kind === "deleted" ? "/dev/null" : `b/${path}`,
  };
}
