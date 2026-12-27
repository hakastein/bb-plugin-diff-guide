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
  /** Ends with a slash; holds several folders when nothing but the last one is in them. Empty for the root. */
  name: string;
  items: T[];
  folders: Folder<T>[];
}

export function buildFolders<T extends { file: { path: string } }>(items: readonly T[]): Folder<T>[] {
  const root = buildFolder(
    "",
    items.map((item) => ({ item, folders: item.file.path.split("/").slice(0, -1) })),
  );
  if (root.name !== "") return [root];
  return root.items.length > 0 ? [{ ...root, folders: [] }, ...root.folders] : root.folders;
}

interface Entry<T> {
  item: T;
  folders: string[];
}

function buildFolder<T>(name: string, entries: readonly Entry<T>[]): Folder<T> {
  const items = entries.filter(({ folders }) => folders.length === 0).map(({ item }) => item);
  const nested = Map.groupBy(
    entries.filter(({ folders }) => folders.length > 0),
    ({ folders }) => folders[0],
  );
  const folders = [...nested].map(([child, own]) =>
    buildFolder(
      `${child}/`,
      own.map(({ item, folders: [, ...rest] }) => ({ item, folders: rest })),
    ),
  );
  const [only] = folders;
  if (items.length === 0 && folders.length === 1 && only) return { ...only, name: name + only.name };
  return { name, items, folders };
}
