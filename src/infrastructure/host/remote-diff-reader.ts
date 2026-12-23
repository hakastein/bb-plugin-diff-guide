import type { BbPluginApi } from "@get-bb/plugin-sdk";
import type { DiffReader } from "../../application/ports";
import type { WorktreeDiff } from "../../domain/diff";
import type { DiffSource } from "../../domain/guide";
import { GuideError } from "../../domain/guide-error";
import { hostContract } from "./contract";

export type HostClient = ReturnType<typeof connectHost>;

export function connectHost(bb: BbPluginApi) {
  return bb.hosts.experimental_client({ contract: hostContract });
}

/** Reads diffs on the machine that holds the worktree. */
export class RemoteDiffReader implements DiffReader {
  constructor(private readonly host: HostClient) {}

  async read({ hostId, worktree, base }: DiffSource, signal?: AbortSignal): Promise<WorktreeDiff> {
    const result = await this.host.call("readDiff", { worktree, base }, { hostId, signal });
    if ("failure" in result) throw new GuideError("not_found", result.failure);
    return result;
  }
}
