import { useCallback } from "react";
import { useRealtime, useRpc } from "@get-bb/plugin-sdk/app";
import type { OpenGuide } from "../../application/guide-reader";
import { PUBLISHED_CHANNEL, type GuideSummary, type tabContract } from "../../rpc/contract";
import { useRequest, type Request } from "./use-request";

/** Published guides of the thread; follows new publications. */
export function useThreadGuides(threadId: string | null): Request<GuideSummary[]> {
  const rpc = useRpc<typeof tabContract>();
  const load = useCallback(
    async () => (threadId === null ? [] : await rpc.call("listGuides", { threadId })),
    [rpc, threadId],
  );
  const request = useRequest(load);
  useRealtime(PUBLISHED_CHANNEL, request.reload);
  return request;
}

/** A guide with the diff as it is now; reads both again when a guide is published. */
export function useOpenGuide(id: string): Request<OpenGuide> {
  const rpc = useRpc<typeof tabContract>();
  const load = useCallback(() => rpc.call("openGuide", { id }), [rpc, id]);
  const request = useRequest(load);
  useRealtime(PUBLISHED_CHANNEL, request.reload);
  return request;
}
