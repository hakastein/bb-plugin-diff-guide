import { useMemo, type CSSProperties } from "react";
import { experimental_useCodeTheme as useCodeTheme } from "@get-bb/plugin-sdk/app";

const ADDED = { light: "#0dbe4e", dark: "#5ecc71" };
const REMOVED = { light: "#ff2e3f", dark: "#ff6762" };

/** The colors of the code theme that belong to no token, as CSS variables. */
export function useCodePalette(): CSSProperties {
  const { mode, theme } = useCodeTheme();
  return useMemo(() => {
    const colors: Partial<Record<string, string>> = theme?.colors ?? {};
    return {
      colorScheme: mode,
      "--code-color": theme?.fg ?? "var(--foreground)",
      "--code-added": colors["gitDecoration.addedResourceForeground"] ?? colors["terminal.ansiGreen"] ?? ADDED[mode],
      "--code-removed":
        colors["gitDecoration.deletedResourceForeground"] ?? colors["terminal.ansiRed"] ?? REMOVED[mode],
    } as CSSProperties;
  }, [mode, theme]);
}
