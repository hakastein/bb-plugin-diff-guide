import type { BbPluginApi } from "@get-bb/plugin-sdk";
import type { ThreadMachines } from "../../cli/worktree-locator";

export class BbThreadMachines implements ThreadMachines {
  constructor(private readonly bb: Pick<BbPluginApi, "sdk">) {}

  async find(threadId: string): Promise<string | null> {
    const { environmentId } = await this.bb.sdk.threads.get({ threadId });
    if (!environmentId) return null;
    return (await this.bb.sdk.environments.get({ environmentId })).hostId;
  }
}
