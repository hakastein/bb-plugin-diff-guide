import { useEffect, useState } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import { toast } from "sonner";
import { ReadLines, toFileMarks, type FileLines, type SavedMarks } from "../../domain/read-lines";
import type { tabContract } from "../../rpc/contract";
import { describeError, isUnavailable } from "../labels";

export type MarkLines = (items: readonly FileLines[]) => void;

/** Marks change on the screen at once and are saved behind it. */
export function useReadLines(guideId: string, saved: readonly SavedMarks[]): { read: ReadLines; mark: MarkLines } {
  const rpc = useRpc<typeof tabContract>();
  const [read, setRead] = useState(() => ReadLines.fromMarks(saved));
  useEffect(() => setRead(ReadLines.fromMarks(saved)), [saved]);

  const mark: MarkLines = (items) => {
    setRead((current) => current.add(items));
    rpc.call("markLines", { id: guideId, marks: items.map(toFileMarks) }).catch((error: unknown) => {
      // The code has changed since the guide was opened; the bar above the guide already says so.
      if (isUnavailable(error)) return;
      toast.error("Прочитанное не сохранено", { id: "diff-guide-marks", description: describeError(error) });
    });
  };
  return { read, mark };
}
