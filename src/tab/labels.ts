import { experimental_PluginRpcCallError as RpcCallError } from "@get-bb/plugin-sdk/app";
import type { ChangedFile } from "../domain/diff";
import type { GuideChanges } from "./state/guide-changes";
import type { ReadingRoute, RouteFile } from "./state/reading-plan";

export function pluralize(count: number, one: string, few: string, many: string): string {
  const forms: Partial<Record<Intl.LDMLPluralRule, string>> = { one, few, many };
  return `${count} ${forms[new Intl.PluralRules("ru").select(count)] ?? many}`;
}

export const formatFileCount = (count: number) => pluralize(count, "файл", "файла", "файлов");
export const formatLineCount = (count: number) => pluralize(count, "строка", "строки", "строк");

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

export function describeOrigin({ kind, path, oldPath }: ChangedFile): string | null {
  if (kind === "added") return "новый файл";
  if (kind === "deleted") return "файл удалён";
  if (oldPath === null) return null;
  return `перемещён из ${getFolder(oldPath) === getFolder(path) ? getFileName(oldPath) : oldPath}`;
}

/** A piece of a guide for the agent: it finds the place by the ids. */
export function quoteRoute(guideId: string, { id, title, reason }: ReadingRoute): string {
  return [`Гайд \`${guideId}\`, этап \`${id}\`: ${title}`, ...(reason ? [reason] : [])].join("\n\n");
}

export function quoteFileNote(guideId: string, route: ReadingRoute, { file, note }: RouteFile): string {
  return [`Гайд \`${guideId}\`, этап \`${route.id}\`, \`${file.path}\``, ...(note ? [note] : [])].join("\n\n");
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
