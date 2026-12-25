import { cliCommand } from "@get-bb/plugin-sdk";
import { NOTE_LIMIT } from "../domain/texts";
import { fileArgument, guideOption, routeArgument } from "./arguments";
import type { CliDependencies } from "./dependencies";
import { printYaml } from "./output";

export const fileCommands = ({ editor, selector }: CliDependencies) => ({
  "file describe": cliCommand({
    summary: "Say what a route does to a file; replaces what was said before",
    positionals: [
      routeArgument,
      fileArgument,
      {
        name: "note",
        description:
          `What was done in the file, then why when the code does not show it, one line up to ${NOTE_LIMIT} characters; ` +
          "required for every file of a main route",
        required: true,
      },
    ],
    options: {
      ...guideOption,
      "moved-to": {
        type: "string",
        description: "For a deleted file: the changed file that holds its code now; the guide shows it as moved",
      },
    },
    async run({ options, positionals: { route, file, note } }, context) {
      const id = selector.select(options.guide, context);
      const text = { target: file, note, movedTo: options["moved-to"] };
      return printYaml({ route, file: await editor.describeFile(id, route, text, context.signal) });
    },
  }),

  "file delete": cliCommand({
    summary: "Delete what a route says about a file",
    positionals: [routeArgument, { name: "file", description: "Path of the file", required: true }],
    options: guideOption,
    run({ options, positionals: { route, file } }, context) {
      editor.edit(selector.select(options.guide, context), (guide) => guide.route(route).removeFile(file));
      return printYaml({ deleted: file });
    },
  }),
});
