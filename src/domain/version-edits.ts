import type { ChangedFile } from "./diff";
import type { FileEdits } from "./line-edits";

/** Two versions of one file. */
export interface VersionChange {
  from: string;
  to: string;
}

/** Something numbered by the lines of one version of a file. */
export interface Versioned {
  file: string;
  version: string;
}

/** Changes that bring `items` to the versions of `files`, each one once. */
export function listVersionChanges(items: readonly Versioned[], files: readonly ChangedFile[]): VersionChange[] {
  const current = new Map(files.map(({ path, version }) => [path, version]));
  const changes = items.flatMap(({ file, version }): VersionChange[] => {
    const to = current.get(file);
    return to === undefined || to === version ? [] : [{ from: version, to }];
  });
  return [...new Map(changes.map((change) => [toKey(change), change])).values()];
}

/** What was edited between versions of files. */
export class VersionEdits {
  private readonly byChange: ReadonlyMap<string, FileEdits | null>;

  constructor(entries: Iterable<readonly [VersionChange, FileEdits | null]>) {
    this.byChange = new Map([...entries].map(([change, edits]) => [toKey(change), edits]));
  }

  /** Null when the older version is unknown. */
  find(change: VersionChange): FileEdits | null {
    if (change.from === change.to) return { old: [], new: [] };
    return this.byChange.get(toKey(change)) ?? null;
  }
}

function toKey({ from, to }: VersionChange): string {
  return `${from} ${to}`;
}
