import { defineCli, PluginCliError, type PluginCliCommand, type PluginCliRegistration } from "@get-bb/plugin-sdk";
import { GuideError } from "../domain/guide-error";
import { PIECE_NOTATION } from "./arguments";
import { blockCommands } from "./block-commands";
import type { CliDependencies } from "./dependencies";
import { diagramCommands } from "./diagram-commands";
import { fileCommands } from "./file-commands";
import { guideCommands } from "./guide-commands";
import { routeCommands } from "./route-commands";
import { stepCommands } from "./step-commands";

const DESCRIPTION = `A guide is an overview and routes made of steps; every changed line belongs to at least one step.
Routes of a large change can be grouped into blocks, each with a summary and a diagram of its routes. To publish a guide with blocks, put every route in one; the nodes of the guide diagram are then block ids.
Build it one command at a time, then publish it. Commands print YAML.

  bb diff-guide create "Password reset" --base main
  bb diff-guide route create request "Requesting a reset"
  bb diff-guide step create request "The endpoint" src/reset.ts:10-42,50
  bb diff-guide file describe request src/reset.ts:10-14 "Added the endpoint that sends the letter"
  bb diff-guide publish

Pieces of code: ${PIECE_NOTATION}`;

export function createCli(dependencies: CliDependencies): PluginCliRegistration {
  const commands: Record<string, PluginCliCommand> = {
    ...guideCommands(dependencies),
    ...blockCommands(dependencies),
    ...routeCommands(dependencies),
    ...stepCommands(dependencies),
    ...fileCommands(dependencies),
    ...diagramCommands(dependencies),
  };
  return defineCli({
    name: "diff-guide",
    summary: "Write a guide that walks a programmer through the code of a worktree",
    description: DESCRIPTION,
    commands: Object.fromEntries(Object.entries(commands).map(([name, command]) => [name, reportGuideErrors(command)])),
  });
}

/** Prints broken rules of the domain as usage errors of the command. */
function reportGuideErrors(command: PluginCliCommand): PluginCliCommand {
  return {
    ...command,
    async run(input, context) {
      try {
        return await command.run(input, context);
      } catch (error) {
        if (error instanceof GuideError) throw new PluginCliError(error.message, { code: error.code });
        throw error;
      }
    },
  };
}
