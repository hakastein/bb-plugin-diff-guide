import { cliCommand } from "@get-bb/plugin-sdk";
import { guideOption, titleArgument } from "./arguments";
import type { CliDependencies } from "./dependencies";
import { printYaml } from "./output";

const nodeArgument = {
  name: "id",
  description: "Node id; a node named like a route opens that route",
  required: true,
} as const;
const edgeArguments = [
  { name: "from", description: "Node id", required: true },
  { name: "to", description: "Node id", required: true },
] as const;

export const diagramCommands = ({ editor, selector }: CliDependencies) => ({
  "node create": cliCommand({
    summary: "Add a node to the overview diagram",
    positionals: [nodeArgument, titleArgument],
    options: guideOption,
    run({ options, positionals: { id, title } }, context) {
      editor.edit(selector.select(options.guide, context), ({ diagram }) => diagram.addNode(id, title));
      return printYaml({ node: id });
    },
  }),

  "node update": cliCommand({
    summary: "Rename a node of the overview diagram",
    positionals: [nodeArgument, titleArgument],
    options: guideOption,
    run({ options, positionals: { id, title } }, context) {
      editor.edit(selector.select(options.guide, context), ({ diagram }) => diagram.renameNode(id, title));
      return printYaml({ node: id });
    },
  }),

  "node delete": cliCommand({
    summary: "Delete a node with its edges",
    positionals: [nodeArgument],
    options: guideOption,
    run({ options, positionals: { id } }, context) {
      editor.edit(selector.select(options.guide, context), ({ diagram }) => diagram.removeNode(id));
      return printYaml({ deleted: id });
    },
  }),

  "edge create": cliCommand({
    summary: "Connect two nodes of the overview diagram",
    positionals: [...edgeArguments, { name: "title", description: "Label of the edge" }],
    options: guideOption,
    run({ options, positionals: { from, to, title } }, context) {
      editor.edit(selector.select(options.guide, context), ({ diagram }) => diagram.connect(from, to, title));
      return printYaml({ edge: `${from} ${to}` });
    },
  }),

  "edge delete": cliCommand({
    summary: "Delete an edge of the overview diagram",
    positionals: edgeArguments,
    options: guideOption,
    run({ options, positionals: { from, to } }, context) {
      editor.edit(selector.select(options.guide, context), ({ diagram }) => diagram.disconnect(from, to));
      return printYaml({ deleted: `${from} ${to}` });
    },
  }),
});
