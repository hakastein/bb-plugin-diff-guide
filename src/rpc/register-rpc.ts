import { experimental_PluginRpcRefusal as Refusal, type BbPluginApi } from "@get-bb/plugin-sdk";
import { isFinished, type GuideReader } from "../application/guide-reader";
import { GuideError } from "../domain/guide-error";
import { tabContract } from "./contract";

export function registerRpc(bb: Pick<BbPluginApi, "rpc">, reader: GuideReader): void {
  bb.rpc.register(tabContract, {
    async listGuides({ threadId }) {
      const guides = await reader.listInThread(threadId);
      return guides.map(({ guide: { id, title }, progress }) => ({ id, title, isFinished: isFinished(progress) }));
    },
    openGuide: ({ id }) => refuseGuideErrors(() => reader.open(id)),
    readPatch: ({ id, ...file }) => refuseGuideErrors(() => reader.readPatch(id, file)),
    markLines: ({ id, marks, isRead }) =>
      refuseGuideErrors(() => {
        reader.mark(id, marks, isRead);
        return null;
      }),
  });
}

async function refuseGuideErrors<T>(run: () => T | Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!(error instanceof GuideError)) throw error;
    throw new Refusal({ code: error.code === "not_found" ? "not_found" : "invalid", message: error.message });
  }
}
