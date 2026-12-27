export type FileGroupId = "code" | "tests" | "docs";

export interface FileGroup<T> {
  id: FileGroupId;
  items: T[];
}

const ORDER: FileGroupId[] = ["code", "tests", "docs"];

const TEST_FOLDER = /(^|\/)(tests?|__tests__|__snapshots__|specs?|e2e|testdata|fixtures)\//i;
const TEST_NAME = /([._-](test|tests|spec)\.\w+|(^|\/)(test_[^/]+|conftest)\.py|[a-z0-9](Test|Tests|Spec|Cest)\.\w+)$/;
const DOC_FOLDER = /(^|\/)(docs?|documentation)\//i;
const DOC_NAME =
  /(\.(md|mdx|markdown|rst|adoc)|(^|\/)(readme|changelog|contributing|license|licence|notice)(\.txt)?)$/i;

export function findFileGroup(path: string): FileGroupId {
  if (TEST_FOLDER.test(path) || TEST_NAME.test(path)) return "tests";
  return DOC_FOLDER.test(path) || DOC_NAME.test(path) ? "docs" : "code";
}

/** Code, then tests, then documentation; inside a group the items keep their order. */
export function groupFiles<T extends { file: { path: string } }>(items: readonly T[]): FileGroup<T>[] {
  const groups = Map.groupBy(items, ({ file }) => findFileGroup(file.path));
  return ORDER.flatMap((id) => {
    const own = groups.get(id);
    return own ? [{ id, items: own }] : [];
  });
}
