import { Markdown } from "@get-bb/plugin-sdk/app";
import { compactFlow } from "./state/compact-flow";

export function RouteFlow({ flow }: { flow: string }) {
  return (
    <Markdown
      content={`\`\`\`mermaid\n${compactFlow(flow)}\n\`\`\``}
      className="[&_.bg-surface-recessed]:border-0 [&_.bg-surface-recessed]:bg-background"
    />
  );
}
