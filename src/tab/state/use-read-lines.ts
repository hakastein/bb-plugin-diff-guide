import { useEffect, useState } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import { toast } from "sonner";
import { ReadLines, toFileMarks, type FileLines, type SavedMarks } from "../../domain/read-lines";
import type { tabContract } from "../../rpc/contract";
import { describeError, isUnavailable } from "../labels";

export type MarkLines = (items: readonly FileLines[], isRead: boolean) => void;

/** Marks change on the screen at once and are saved behind it; `onFailure` restores the saved ones. */
export function useReadLines(
  guideId: string,
  saved: readonly SavedMarks[],
  onFailure: () => void,
): { read: ReadLines; mark: MarkLines } {
  const rpc = useRpc<typeof tabContract>();
  const [read, setRead] = useState(() => ReadLines.fromMarks(saved));
  useEffect(() => setRead(ReadLines.fromMarks(saved)), [saved]);

  const mark: MarkLines = (items, isRead) => {
    setRead((current) => (isRead ? current.add(items) : current.remove(items)));
    rpc.call("markLines", { id: guideId, marks: items.map(toFileMarks), isRead }).catch((error: unknown) => {
      toast.error("Отметка не сохранена", {
        description: isUnavailable(error) ? "Файл открыт в другой версии." : describeError(error),
      });
      onFailure();
    });
  };
  return { read, mark };
}
