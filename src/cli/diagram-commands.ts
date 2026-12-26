import { cliCommand } from "@get-bb/plugin-sdk";
import { guideOption, titleArgument } from "./arguments";
import type { CliDependencies } from "./dependencies";
import { printYaml } from "./output";

const nodeArgument = {
  name: "id",
  description:
    "Node id; a node named like a block or route opens it " +
    "(with blocks, guide diagram nodes must be block ids and block diagram nodes must be routes of that block)",
  required: true,
} as const;
const edgeArguments = [
  { name: "from", description: "Node id", required: true },
  { name: "to", description: "Node id", required: true },
] as const;
const diagramOptions = {
  block: { type: "string", description: "Block id for a local diagram; omit for the guide diagram" },
  ...guideOption,
} as const;

export const diagramCommands = ({ editor, selector }: CliDependencies) => ({
  "node create": cliCommand({
    summary: "Add a node to the overview or block diagram",
    positionals: [nodeArgument, titleArgument],
    options: diagramOptions,
    run({ options, positionals: { id, title } }, context) {
      editor.edit(selector.select(options.guide, context), (guide) =>
        guide.diagramOf(options.block).addNode(id, title),
      );
      return printYaml({ node: id });
    },
  }),

  "node update": cliCommand({
    summary: "Rename a node of the overview or block diagram",
    positionals: [nodeArgument, titleArgument],
    options: diagramOptions,
    run({ options, positionals: { id, title } }, context) {
      editor.edit(selector.select(options.guide, context), (guide) =>
        guide.diagramOf(options.block).renameNode(id, title),
      );
      return printYaml({ node: id });
    },
  }),

  "node delete": cliCommand({
    summary: "Delete a node with its edges",
    positionals: [nodeArgument],
    options: diagramOptions,
    run({ options, positionals: { id } }, context) {
      editor.edit(selector.select(options.guide, context), (guide) => guide.diagramOf(options.block).removeNode(id));
      return printYaml({ deleted: id });
    },
  }),

  "edge create": cliCommand({
    summary: "Connect two nodes of the overview or block diagram",
    positionals: [...edgeArguments, { name: "title", description: "Label of the edge" }],
    options: diagramOptions,
    run({ options, positionals: { from, to, title } }, context) {
      editor.edit(selector.select(options.guide, context), (guide) =>
        guide.diagramOf(options.block).connect(from, to, title),
      );
      return printYaml({ edge: `${from} ${to}` });
    },
  }),

  "edge delete": cliCommand({
    summary: "Delete an edge of the overview or block diagram",
    positionals: edgeArguments,
    options: diagramOptions,
    run({ options, positionals: { from, to } }, context) {
      editor.edit(selector.select(options.guide, context), (guide) =>
        guide.diagramOf(options.block).disconnect(from, to),
      );
      return printYaml({ deleted: `${from} ${to}` });
    },
  }),
});
