import type { ReactNode } from "react";
import { hasChangedLines, type ChangedFile } from "../../domain/diff";
import { Notice } from "../components/notice";
import { describeError, describeUnchangedFile } from "../labels";
import { getDiffKey, useFileDiff } from "../state/use-file-diff";
import type { ReadingSession } from "../state/use-reading-session";
import type { FileDiff } from "./file-diff";

interface LoadedDiffProps {
  session: ReadingSession;
  file: ChangedFile;
  children(diff: FileDiff): ReactNode;
}

export function LoadedDiff(props: LoadedDiffProps) {
  const { session, file } = props;
  if (!hasChangedLines(file)) return <Notice>{describeUnchangedFile(file)}</Notice>;
  return <Loading key={getDiffKey(session.plan.guide.id, file)} {...props} />;
}

function Loading({ session, file, children }: LoadedDiffProps) {
  const { data, error } = useFileDiff(session.plan.guide.id, file);
  if (error !== null) return <Notice isError>{describeError(error)}</Notice>;
  if (data === null) return <Notice>Загрузка…</Notice>;
  return children(data);
}
