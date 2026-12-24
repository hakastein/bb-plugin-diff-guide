import type { GuideVersion, OpenGuide } from "../../application/guide-reader";

/** What happened to a guide and its code after the guide was opened. */
export interface GuideChanges {
  /** Files that were edited, joined the diff or left it. */
  files: number;
  isRepublished: boolean;
}

/** Null when the screen shows the guide and the code as they are. */
export function findChanges(
  { guide, files }: Pick<OpenGuide, "guide" | "files">,
  current: GuideVersion,
): GuideChanges | null {
  const list = (from: GuideVersion["files"]) => new Set(from.map(({ path, version }) => `${version} ${path}`));
  const edited = list(files).symmetricDifference(list(current.files));
  const paths = new Set([...edited].map((key) => key.slice(key.indexOf(" ") + 1)));
  const changes = { files: paths.size, isRepublished: guide.publishedAt !== current.publishedAt };
  return changes.files > 0 || changes.isRepublished ? changes : null;
}
