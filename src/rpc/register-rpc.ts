import { experimental_PluginRpcRefusal as Refusal, type BbPluginApi } from "@get-bb/plugin-sdk";
import { isFinished, type GuideReader } from "../application/guide-reader";
import { GuideError, type GuideErrorCode } from "../domain/guide-error";
import { tabContract } from "./contract";

export function registerRpc(bb: Pick<BbPluginApi, "rpc">, reader: GuideReader): void {
  bb.rpc.register(tabContract, {
    async listGuides({ threadId }) {
      const guides = await reader.listInThread(threadId);
      return guides.map(({ guide: { id, title }, progress }) => ({ id, title, isFinished: isFinished(progress) }));
    },
    readTitle: ({ id }) => refuseGuideErrors(() => reader.readTitle(id)),
    openGuide: ({ id }) => refuseGuideErrors(() => reader.open(id)),
    readVersion: ({ id }) => refuseGuideErrors(() => reader.readVersion(id)),
    readPatch: ({ id, version }) => refuseGuideErrors(() => reader.readPatch(id, version)),
    setRead: ({ id, items, isRead }) =>
      refuseGuideErrors(() => {
        reader.setRead(id, items, isRead);
        return null;
      }),
    markLines: () => null,
  });
}

async function refuseGuideErrors<T>(run: () => T | Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!(error instanceof GuideError)) throw error;
    throw new Refusal({ code: toRefusalCode(error.code), message: error.message });
  }
}

function toRefusalCode(code: GuideErrorCode): Refusal["code"] {
  if (code === "code_unavailable" || code === "outdated") return "conflict";
  return code === "not_found" ? "not_found" : "invalid";
}
