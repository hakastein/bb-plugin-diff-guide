/** Name of the message directive that shows a guide in the chat. */
export const GUIDE_DIRECTIVE = "diff-guide";

/** What an agent writes in a message for the reader to open a guide with. */
export function formatGuideLink(id: string): string {
  return `::${GUIDE_DIRECTIVE}{id="${id}"}`;
}
