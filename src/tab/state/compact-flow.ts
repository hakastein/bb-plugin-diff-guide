const CONFIG = JSON.stringify({
  flowchart: { nodeSpacing: 20, rankSpacing: 20, padding: 6, wrappingWidth: 260 },
  themeVariables: { fontSize: "12px" },
});
const DIAMOND_OR_TEXT = /%%.*|"[^"]*"|(?<=\w)\{(?!\{)("[^"]*"|[^"{}]*)\}/g;

/** A diamond is as tall as its text is wide; a hexagon is as tall as a rectangle. */
export function compactFlow(flow: string): string {
  const nodes = flow.replace(DIAMOND_OR_TEXT, (match, text?: string) => (text === undefined ? match : `{{${text}}}`));
  return `%%{init: ${CONFIG}}%%\n${nodes}`;
}
