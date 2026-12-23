import type { ChangedFile } from "../domain/diff";

export function pluralize(count: number, one: string, few: string, many: string): string {
  const forms: Partial<Record<Intl.LDMLPluralRule, string>> = { one, few, many };
  return `${count} ${forms[new Intl.PluralRules("ru").select(count)] ?? many}`;
}

export const formatFileCount = (count: number) => pluralize(count, "файл", "файла", "файлов");
export const formatStepCount = (count: number) => pluralize(count, "шаг", "шага", "шагов");
export const formatLineCount = (count: number) => pluralize(count, "строка", "строки", "строк");

export function getFileName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

export function getFolder(path: string): string {
  return path.slice(0, Math.max(0, path.lastIndexOf("/")));
}

/** What happened to a file that has no changed lines. */
export function describeUnchangedFile({ kind, binary, oldPath }: ChangedFile): string {
  if (kind === "renamed") return `Файл переименован, раньше: ${oldPath}`;
  if (kind === "added") return binary ? "Новый бинарный файл" : "Новый пустой файл";
  if (kind === "deleted") return binary ? "Бинарный файл удалён" : "Пустой файл удалён";
  return binary ? "Бинарный файл изменён" : "Изменены права файла";
}

export function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
