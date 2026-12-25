import { useEffect, type ReactNode } from "react";
import type { FileDiffMetadata } from "@pierre/diffs";
import { hasChangedLines, type ChangedFile } from "../../domain/diff";
import { Notice } from "../components/notice";
import { describeError, describeUnchangedFile } from "../labels";
import { getDiffKey, useFileDiff } from "../state/use-file-diff";
import type { ReadingSession } from "../state/use-reading-session";

interface LoadedDiffProps {
  session: ReadingSession;
  file: ChangedFile;
  children(diff: FileDiffMetadata): ReactNode;
}

export function LoadedDiff(props: LoadedDiffProps) {
  const { session, file } = props;
  if (!hasChangedLines(file)) return <UnchangedFile session={session} file={file} />;
  return <Loading key={getDiffKey(session.plan.guide.id, file)} {...props} />;
}

function UnchangedFile({ session: { read, mark }, file }: Pick<LoadedDiffProps, "session" | "file">) {
  const isRead = read.hasAll([{ file, lines: [] }]);
  useEffect(() => {
    if (!isRead) mark([{ file, lines: [] }]);
  }, [file, isRead]);
  return <Notice>{describeUnchangedFile(file)}</Notice>;
}

function Loading({ session, file, children }: LoadedDiffProps) {
  const { data, error } = useFileDiff(session.plan.guide.id, file);
  if (error !== null) return <Notice isError>{describeError(error)}</Notice>;
  if (data === null) return <Notice>Загрузка…</Notice>;
  return children(data);
}
