import type { ReactNode } from "react";
import { hasChangedLines, type ChangedFile } from "../../domain/diff";
import { Notice } from "../components/notice";
import { describeError, describeUnchangedFile } from "../labels";
import { getDiffKey, useFileDiff } from "../state/use-file-diff";
import type { FileDiff } from "./file-diff";

interface LoadedDiffProps {
  guideId: string;
  file: ChangedFile;
  placeholderHeight?: number;
  children(diff: FileDiff): ReactNode;
}

export function LoadedDiff(props: LoadedDiffProps) {
  const { guideId, file } = props;
  if (!hasChangedLines(file)) return <Notice>{describeUnchangedFile(file)}</Notice>;
  return <Loading key={getDiffKey(guideId, file)} {...props} />;
}

function Loading({ guideId, file, placeholderHeight, children }: LoadedDiffProps) {
  const { data, error } = useFileDiff(guideId, file);
  if (error !== null) return <Notice isError>{describeError(error)}</Notice>;
  if (data === null) {
    return placeholderHeight !== undefined ? (
      <div style={{ minHeight: placeholderHeight }}>
        <Notice>Загрузка…</Notice>
      </div>
    ) : (
      <Notice>Загрузка…</Notice>
    );
  }
  return children(data);
}
