import { cliCommand } from "@get-bb/plugin-sdk";
import {
  flowOption,
  guideOption,
  kindOption,
  reasonOption,
  routeArgument,
  titleArgument,
  titleOption,
} from "./arguments";
import type { CliDependencies } from "./dependencies";
import { printYaml } from "./output";

export const routeCommands = ({ editor, selector }: CliDependencies) => ({
  "route create": cliCommand({
    summary: "Add a route",
    positionals: [
      { ...routeArgument, description: "New route id: lowercase letters, digits and dashes" },
      titleArgument,
    ],
    options: {
      reason: reasonOption,
      flow: flowOption,
      kind: { ...kindOption, default: "main" },
      before: { type: "string", description: "Put it before this route; defaults to the end" },
      ...guideOption,
    },
    run({ options: { guide: guideId, ...options }, positionals: { route: id, title } }, context) {
      editor.edit(selector.select(guideId, context), (guide) => guide.addRoute({ id, title, ...options }));
      return printYaml({ route: id });
    },
  }),

  "route update": cliCommand({
    summary: "Change a route; the parts you do not pass stay",
    positionals: [routeArgument],
    options: {
      title: titleOption,
      reason: reasonOption,
      flow: flowOption,
      kind: kindOption,
      before: { type: "string", description: "Move it before this route" },
      ...guideOption,
    },
    run({ options: { guide: guideId, ...changes }, positionals: { route } }, context) {
      editor.edit(selector.select(guideId, context), (guide) => guide.updateRoute(route, changes));
      return printYaml({ route });
    },
  }),

  "route delete": cliCommand({
    summary: "Delete a route with its steps",
    positionals: [routeArgument],
    options: guideOption,
    run({ options, positionals: { route } }, context) {
      editor.edit(selector.select(options.guide, context), (guide) => guide.removeRoute(route));
      return printYaml({ deleted: route });
    },
  }),
});
