import { useCallback, useEffect, useRef, useState } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import { toast } from "sonner";
import { ReadMarks, type ReadMark } from "../../domain/read-marks";
import type { RouteFile } from "../../domain/route-files";
import type { tabContract } from "../../rpc/contract";
import { describeError, isUnavailable } from "../labels";

export type SetRead = (items: readonly RouteFile[], isRead: boolean) => void;

/** Marks change on the screen at once and roll back if saving fails. */
export function useReadMarks(guideId: string, saved: readonly ReadMark[]): { read: ReadMarks; setRead: SetRead } {
  const rpc = useRpc<typeof tabContract>();
  const [read, setState] = useState(() => ReadMarks.from(saved));
  const latest = useRef(read);
  latest.current = read;
  useEffect(() => {
    const next = ReadMarks.from(saved);
    latest.current = next;
    setState(next);
  }, [saved]);

  const setRead = useCallback<SetRead>(
    (items, isRead) => {
      if (items.length === 0) return;
      const previous = latest.current;
      const optimistic = previous.set(items, isRead);
      latest.current = optimistic;
      setState(optimistic);
      const seen = items.map(({ route, file, lines }) => ({ route, file: file.path, version: file.version, lines }));
      rpc.call("setRead", { id: guideId, items: seen, isRead }).catch((error: unknown) => {
        setState((current) => {
          const restored = current.restore(items, previous);
          latest.current = restored;
          return restored;
        });
        toast.error("Отметка не сохранена", {
          id: "diff-guide-marks",
          description: isUnavailable(error) ? "Код изменился — нажмите «Обновить»" : describeError(error),
        });
      });
    },
    [rpc, guideId],
  );
  return { read, setRead };
}
