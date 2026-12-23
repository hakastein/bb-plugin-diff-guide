import {
  experimental_resolveHostPath as resolveHostPath,
  PluginCliError,
  type PluginCliContext,
} from "@get-bb/plugin-sdk";

export interface ThreadMachines {
  /** Id of the machine a thread works on; null when the thread has no environment. */
  find(threadId: string): Promise<string | null>;
}

/** Finds the machine and the directory a command is called from. */
export class WorktreeLocator {
  constructor(private readonly machines: ThreadMachines) {}

  async locate(
    options: { machine?: string | undefined; worktree: string },
    context: PluginCliContext,
  ): Promise<{ hostId: string; worktree: string }> {
    const worktree = resolveHostPath({ rootPath: context.cwd ?? "", path: options.worktree });
    if (worktree === null) {
      throw new PluginCliError(`cannot resolve ${options.worktree}`, {
        code: "invalid_path",
        hint: "Pass an absolute path in --worktree.",
      });
    }
    return { hostId: options.machine ?? (await this.findCurrentMachine(context)), worktree };
  }

  private async findCurrentMachine({ threadId }: PluginCliContext): Promise<string> {
    const hostId = threadId === undefined ? null : await this.machines.find(threadId);
    if (hostId !== null) return hostId;
    throw new PluginCliError("cannot tell which machine holds the worktree", {
      code: "machine_unknown",
      hint: "Add --machine <id>; `bb machine list` prints the ids.",
    });
  }
}
