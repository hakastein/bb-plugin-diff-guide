import { bundledLanguagesInfo, type BundledLanguage } from "shiki/langs";
import { getFileName } from "../labels";

const NAMES = new Map(
  bundledLanguagesInfo.flatMap(({ id, aliases = [] }) => [id, ...aliases].map((name) => [name, id as BundledLanguage])),
);

/** Extensions that are no name of a language in Shiki. */
const EXTENSIONS: Record<string, BundledLanguage> = {
  cc: "cpp",
  conf: "ini",
  env: "dotenv",
  h: "c",
  hpp: "cpp",
  htm: "html",
  neon: "yaml",
  phtml: "php",
  pl: "perl",
  svg: "xml",
};

/** The language of a file by its extension, or by its whole name as in `Dockerfile`; null for plain text. */
export function findLanguage(path: string): BundledLanguage | null {
  const name = getFileName(path).toLowerCase();
  const extension = name.slice(name.lastIndexOf(".") + 1);
  return EXTENSIONS[extension] ?? NAMES.get(extension) ?? null;
}
