import { experimental_PluginRpcCallError as RpcCallError } from "@get-bb/plugin-sdk/app";
import type { ChangedFile } from "../domain/diff";
import type { Fold } from "./diff/diff-items";
import type { FileGroupId } from "./state/file-groups";
import type { GuideChanges } from "./state/guide-changes";

export function pluralize(count: number, one: string, few: string, many: string): string {
  const forms: Partial<Record<Intl.LDMLPluralRule, string>> = { one, few, many };
  return `${count} ${forms[new Intl.PluralRules("ru").select(count)] ?? many}`;
}

export const formatFileCount = (count: number) => pluralize(count, "файл", "файла", "файлов");
export const formatFileOf = (read: number, total: number) =>
  `${read} из ${pluralize(total, "файла", "файлов", "файлов")}`;
export const formatLineCount = (count: number) => pluralize(count, "строка", "строки", "строк");

export function describeFold({ first, last, changedLines, routes }: Fold): string {
  return changedLines > 0
    ? `${formatLineCount(changedLines)} изменений · ${pluralize(routes, "другой этап", "других этапа", "других этапов")}`
    : `${formatLineCount(last - first + 1)} без изменений`;
}

export const FILE_GROUP_TITLES: Record<FileGroupId, string> = { code: "Код", tests: "Тесты", docs: "Документация" };

export const FILE_COLORS: Record<ChangedFile["kind"], string> = {
  added: "var(--diff-added)",
  deleted: "var(--diff-removed)",
  modified: "var(--file-accent)",
  renamed: "var(--file-accent)",
};

export function getFileName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

export function getFolder(path: string): string {
  return path.slice(0, Math.max(0, path.lastIndexOf("/")));
}

/** The shortest name of every file that no other of these files has: the file name, with folders when it repeats. */
export function nameFiles(paths: readonly string[]): ReadonlyMap<string, string> {
  return new Map(
    paths.map((path) => {
      const parts = path.split("/");
      const names = parts.map((_, index) => parts.slice(-index - 1).join("/"));
      const isOwn = (name: string) => paths.every((other) => other === path || !`/${other}`.endsWith(`/${name}`));
      return [path, names.find(isOwn) ?? path];
    }),
  );
}

export function describeMove({ path, oldPath }: ChangedFile): string | null {
  if (oldPath === null) return null;
  return `перемещён из ${getFolder(oldPath) === getFolder(path) ? getFileName(oldPath) : oldPath}`;
}

/** What happened to a file that has no changed lines. */
export function describeUnchangedFile({ kind, binary, oldPath }: ChangedFile): string {
  if (kind === "renamed") return `Файл переименован, раньше: ${oldPath}`;
  if (kind === "added") return binary ? "Новый бинарный файл" : "Новый пустой файл";
  if (kind === "deleted") return binary ? "Бинарный файл удалён" : "Пустой файл удалён";
  return binary ? "Бинарный файл изменён" : "Изменены права файла";
}

export function describeChanges({ files, isRepublished }: GuideChanges): string {
  if (files === 0) return "Гайд обновлён";
  return `Код изменился: ${formatFileCount(files)}${isRepublished ? ", гайд обновлён" : ""}`;
}

/** Whether the server could not read the code of a guide. */
export function isUnavailable(error: unknown): boolean {
  return error instanceof RpcCallError && error.code === "conflict";
}

export function describeError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return isUnavailable(error) ? `Код недоступен: ${message}` : message;
}
