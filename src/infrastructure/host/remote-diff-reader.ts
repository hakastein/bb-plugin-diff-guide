import type { BbPluginApi } from "@get-bb/plugin-sdk";
import type { DiffReader, FilePatchReader, FileRef } from "../../application/ports";
import type { FilePatch, WorktreeDiff } from "../../domain/diff";
import type { DiffSource } from "../../domain/guide";
import { GuideError } from "../../domain/guide-error";
import { hostContract } from "./contract";

export type HostClient = ReturnType<typeof connectHost>;

export function connectHost(bb: BbPluginApi) {
  return bb.hosts.experimental_client({ contract: hostContract });
}

/** Reads diffs on the machine that holds the worktree. */
export class RemoteDiffReader implements DiffReader, FilePatchReader {
  constructor(private readonly host: HostClient) {}

  async read({ hostId, worktree, base }: DiffSource, signal?: AbortSignal): Promise<WorktreeDiff> {
    return unwrap(await this.host.call("readDiff", { worktree, base }, { hostId, signal }));
  }

  async readPatch({ hostId, worktree, base }: DiffSource, { path, oldPath }: FileRef): Promise<FilePatch> {
    return unwrap(await this.host.call("readPatch", { worktree, base, path, oldPath }, { hostId }));
  }
}

function unwrap<T extends object>(result: T | { failure: string }): T {
  if ("failure" in result) throw new GuideError("not_found", result.failure);
  return result;
}
