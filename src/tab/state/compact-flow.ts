const CONFIG = JSON.stringify({
  flowchart: { nodeSpacing: 20, rankSpacing: 20, padding: 6, wrappingWidth: 260 },
  themeVariables: { fontSize: "12px" },
});
const QUOTED_OR_DIAMOND = /"[^"]*"|(?<=\w)\{(?!\{)("[^"]*"|[^"{}]*)\}/g;

/** A diamond is as tall as its text is wide, so conditions are drawn as hexagons one line tall. */
export function compactFlow(flow: string): string {
  const nodes = flow.replace(QUOTED_OR_DIAMOND, (match, text?: string) => (text === undefined ? match : `{{${text}}}`));
  return `%%{init: ${CONFIG}}%%\n${nodes}`;
}
