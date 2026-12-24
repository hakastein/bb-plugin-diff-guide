import type { BbPluginApi } from "@get-bb/plugin-sdk";
import type { ReaderPanel } from "../../application/ports";

/** Opens guides as tabs of a thread's side panel. */
export class ThreadPanel implements ReaderPanel {
  constructor(private readonly bb: Pick<BbPluginApi, "sdk">) {}

  /** The tab's file opener reads the guide's id from the file name; there is no such file. */
  async open(threadId: string, guideId: string): Promise<boolean> {
    const file = { source: "thread-storage", path: `${guideId}.diffguide`, lineNumber: null } as const;
    const { delivered } = await this.bb.sdk.threads.open({ threadId, file });
    return delivered > 0;
  }
}
