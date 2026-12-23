import { useCallback } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import type { FileDiffMetadata } from "@pierre/diffs";
import type { ChangedFile } from "../../domain/diff";
import type { tabContract } from "../../rpc/contract";
import { parseFilePatch } from "../diff/parse-file-patch";
import { useRequest, type Request } from "./use-request";

/** Diffs that were already shown, by guide, path and version. */
const cache = new Map<string, FileDiffMetadata>();

export function getDiffKey(guideId: string, { path, version }: ChangedFile): string {
  return JSON.stringify([guideId, path, version]);
}

export function useFileDiff(guideId: string, file: ChangedFile): Request<FileDiffMetadata> {
  const rpc = useRpc<typeof tabContract>();
  const key = getDiffKey(guideId, file);
  const { path, oldPath, version } = file;
  const load = useCallback(async () => {
    const cached = cache.get(key);
    if (cached) return cached;
    const answer = await rpc.call("readPatch", { id: guideId, path, oldPath });
    if (answer.version !== version) throw new Error("Файл изменился. Откройте вкладку заново.");
    const diff = parseFilePatch(path, answer.patch, key);
    cache.set(key, diff);
    return diff;
  }, [rpc, key, guideId, path, oldPath, version]);
  return useRequest(load, cache.get(key));
}
