import { useCallback } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import type { ChangedFile } from "../../domain/diff";
import type { tabContract } from "../../rpc/contract";
import { readFileDiff, type FileDiff } from "../diff/file-diff";
import { useRequest, type Request } from "./use-request";

/** Diffs that were already shown, by guide, path and version. */
const cache = new Map<string, FileDiff>();
/** Ongoing patch reads so mounting a viewer and searching share one RPC. */
const inflight = new Map<string, Promise<FileDiff>>();

export function getDiffKey(guideId: string, { path, version }: ChangedFile): string {
  return JSON.stringify([guideId, path, version]);
}

export function getCachedDiff(guideId: string, file: ChangedFile): FileDiff | undefined {
  return cache.get(getDiffKey(guideId, file));
}

export function loadFileDiff(
  rpc: ReturnType<typeof useRpc<typeof tabContract>>,
  guideId: string,
  file: ChangedFile,
): Promise<FileDiff> {
  const key = getDiffKey(guideId, file);
  const cached = cache.get(key);
  if (cached !== undefined) return Promise.resolve(cached);
  const pending = inflight.get(key);
  if (pending !== undefined) return pending;
  const promise = rpc
    .call("readPatch", { id: guideId, version: file.version })
    .then((patch) => {
      const diff = readFileDiff(file, patch, key);
      cache.set(key, diff);
      return diff;
    })
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, promise);
  return promise;
}

export function useFileDiff(guideId: string, file: ChangedFile): Request<FileDiff> {
  const rpc = useRpc<typeof tabContract>();
  const key = getDiffKey(guideId, file);
  const load = useCallback(() => loadFileDiff(rpc, guideId, file), [rpc, key, guideId, file]);
  return useRequest(load, cache.get(key));
}
