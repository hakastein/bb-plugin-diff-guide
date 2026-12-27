export type FileGroupId = "code" | "tests" | "docs";

export interface FileGroup<T> {
  id: FileGroupId;
  items: T[];
}

const ORDER: FileGroupId[] = ["code", "tests", "docs"];

const TEST_FOLDER = /(^|\/)(tests?|__tests__|__snapshots__|specs?|e2e|testdata|fixtures)\//i;
const TEST_SUFFIX = /[._-](test|tests|spec)\.\w+$/;
const TEST_CLASS = /[a-z0-9](Test|Tests|Spec|Cest)\.\w+$/;
const PYTHON_TEST = /(^|\/)(test_[^/]+|conftest)\.py$/;
const TESTS = [TEST_FOLDER, TEST_SUFFIX, TEST_CLASS, PYTHON_TEST];
const DOC_FOLDER = /(^|\/)(docs?|documentation)\//i;
const DOC_NAME =
  /(\.(md|mdx|markdown|rst|adoc)|(^|\/)(readme|changelog|contributing|license|licence|notice)(\.txt)?)$/i;

export function findFileGroup(path: string): FileGroupId {
  if (TESTS.some((pattern) => pattern.test(path))) return "tests";
  return DOC_FOLDER.test(path) || DOC_NAME.test(path) ? "docs" : "code";
}

export function groupFiles<T extends { file: { path: string } }>(items: readonly T[]): FileGroup<T>[] {
  const groups = Map.groupBy(items, ({ file }) => findFileGroup(file.path));
  return ORDER.flatMap((id) => {
    const own = groups.get(id);
    return own ? [{ id, items: own }] : [];
  });
}

export interface Folder<T> {
  /** Ends with a slash; empty for the root of the repository. */
  path: string;
  items: T[];
}

const JOINED_DEPTH = 2;

export function groupByFolder<T extends { file: { path: string } }>(items: readonly T[]): Folder<T>[] {
  const own = new Set(items.map(({ file }) => getFolder(file.path)));
  const findHome = ({ file }: T) => {
    const parts = getFolder(file.path).split("/").slice(0, -1);
    for (let depth = Math.max(1, parts.length - JOINED_DEPTH); depth < parts.length; depth++) {
      const folder = `${parts.slice(0, depth).join("/")}/`;
      if (own.has(folder)) return folder;
    }
    return getFolder(file.path);
  };
  return [...Map.groupBy(items, findHome)].map(([path, own]) => ({ path, items: own }));
}

function getFolder(path: string): string {
  return path.slice(0, path.lastIndexOf("/") + 1);
}
