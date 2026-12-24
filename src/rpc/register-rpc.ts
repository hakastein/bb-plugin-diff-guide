import { experimental_PluginRpcRefusal as Refusal, type BbPluginApi } from "@get-bb/plugin-sdk";
import type { GuideReader } from "../application/guide-reader";
import { GuideError } from "../domain/guide-error";
import { tabContract } from "./contract";

export function registerRpc(bb: Pick<BbPluginApi, "rpc">, reader: GuideReader): void {
  bb.rpc.register(tabContract, {
    listGuides: ({ threadId }) => reader.list(threadId).map(({ id, title }) => ({ id, title })),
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
