import type { BbPluginApi } from "@get-bb/plugin-sdk";
import type { DiffReader, VersionReader } from "../../application/ports";
import type { WorktreeDiff } from "../../domain/diff";
import type { DiffSource, WorktreeRef } from "../../domain/guide";
import { GuideError } from "../../domain/guide-error";
import type { FileEdits } from "../../domain/line-edits";
import type { VersionChange } from "../../domain/version-edits";
import { hostContract } from "./contract";

export type HostClient = ReturnType<typeof connectHost>;

export function connectHost(bb: BbPluginApi) {
  return bb.hosts.experimental_client({ contract: hostContract });
}

/** Reads diffs and versions of files on the machine that holds the worktree. */
export class RemoteDiffReader implements DiffReader, VersionReader {
  constructor(private readonly host: HostClient) {}

  async read({ hostId, worktree, base, moves }: DiffSource, signal?: AbortSignal): Promise<WorktreeDiff> {
    return unwrap(await this.host.call("readDiff", { worktree, base, moves }, { hostId, signal }));
  }

  async readPatch({ hostId, worktree }: WorktreeRef, version: string): Promise<string> {
    return unwrap(await this.host.call("readPatch", { worktree, version }, { hostId })).patch;
  }

  async readEdits(
    { hostId, worktree }: WorktreeRef,
    changes: readonly VersionChange[],
    signal?: AbortSignal,
  ): Promise<(FileEdits | null)[]> {
    return unwrap(await this.host.call("readEdits", { worktree, changes: [...changes] }, { hostId, signal })).edits;
  }
}

function unwrap<T extends object>(result: T | { failure: string }): T {
  if ("failure" in result) throw new GuideError("code_unavailable", result.failure);
  return result;
}
