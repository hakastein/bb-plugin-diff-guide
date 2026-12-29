export {
  estimateDiffHeight,
  fileKey,
  findActiveFile,
  resolveFilePath,
  selectMountedFiles,
  type FileSectionBounds,
} from "../state/file-stream";

export interface ReservedHeight {
  version: string;
  height: number;
}

export function resolveReservedHeight(_input: {
  version: string;
  isCollapsed: boolean;
  needsDiff: boolean;
  isMounted: boolean;
  measuredHeight: number | undefined;
  previous: ReservedHeight | null;
  estimate: () => number;
}): ReservedHeight | null {
  return { version: "", height: -1 };
}
