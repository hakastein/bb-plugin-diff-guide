import {
  cliCommand,
  defineCli,
  PluginCliError,
  type BbPluginApi,
  type PluginCliContext,
  type PluginCliResult,
} from "@get-bb/plugin-sdk";
import { stringify } from "yaml";
import { hostContract } from "./contract";
import type { WorktreeDiff } from "./diff";
import {
  countRouteLines,
  findProblems,
  findUnplaced,
  formatPieces,
  LIMITS,
  parsePieces,
  type Guide,
  type Piece,
  type Route,
  type Step,
} from "./guide";
import type { Store } from "./store";

const PIECES =
  "Changed code: src/a.ts:10-42,50 for new lines, src/a.ts:old:8-9 for removed ones, src/a.ts for the whole file. " +
  "New lines bring along the removed lines shown inside or next to them.";

const guideOption = {
  guide: { type: "string", description: "Guide id; defaults to the latest guide of the current thread" },
} as const;
const titleOption = { type: "string", description: `New title, up to ${LIMITS.title} characters` } as const;
const noteOption = {
  type: "string",
  description: `One line shown under the title, up to ${LIMITS.note} characters; "" removes it`,
} as const;
const overviewOption = {
  type: "string",
  description: `What the change does, up to ${LIMITS.overview} characters; required to publish`,
} as const;
const kindOption = {
  type: "enum",
  values: ["main", "mechanical"],
  description: "mechanical: imports, renames, lock files and generated code; one per guide, always last, any length",
} as const;
const routeArg = { name: "route", description: "Route id", required: true } as const;
const stepArg = { name: "step", description: "Step, for example create/2", required: true } as const;
const nodeArg = { name: "id", description: "Node id; a node named like a route opens that route", required: true } as const;
const titleArg = { name: "title", description: `Title, up to ${LIMITS.title} characters`, required: true } as const;

export function registerCli(bb: BbPluginApi, store: Store): void {
  const host = bb.hosts.experimental_client({ contract: hostContract });
  /** The diff each guide was last compared with, so that step edits answer without running git. */
  const diffs = new Map<string, WorktreeDiff>();

  async function readDiff(
    target: { hostId: string; path: string; base: string },
    ctx: PluginCliContext,
  ): Promise<WorktreeDiff> {
    const { hostId, path, base } = target;
    const result = await host.call("diff", { cwd: ctx.cwd ?? null, path, base }, { hostId, signal: ctx.signal });
    if ("failure" in result) throw new PluginCliError(result.failure, { code: "invalid_input" });
    return result;
  }

  async function refreshDiff(guide: Guide, ctx: PluginCliContext): Promise<WorktreeDiff> {
    const diff = await readDiff({ hostId: guide.hostId, path: guide.worktree, base: guide.base }, ctx);
    diffs.set(guide.id, diff);
    return diff;
  }

  async function resolveHost(machine: string | undefined, ctx: PluginCliContext): Promise<string> {
    if (machine !== undefined) return machine;
    const thread = ctx.threadId === undefined ? null : await bb.sdk.threads.get({ threadId: ctx.threadId });
    if (thread?.environmentId) {
      return (await bb.sdk.environments.get({ environmentId: thread.environmentId })).hostId;
    }
    throw new PluginCliError("cannot tell which machine holds the worktree", {
      code: "machine_unknown",
      hint: "Add --machine <id>; `bb machine list` prints the ids.",
    });
  }

  function findGuide(id: string | undefined, ctx: PluginCliContext): Guide {
    const found = id ?? (ctx.threadId === undefined ? null : store.latestGuideId(ctx.threadId));
    if (found === null) {
      throw new PluginCliError("this thread has no guide", {
        code: "guide_not_found",
        hint: "Start one with `bb diff-guide create`, or pass --guide <id> from `bb diff-guide list`.",
      });
    }
    return store.getGuide(found) ?? fail("guide_not_found", `there is no guide ${found}`);
  }

  function readPieces(texts: readonly string[], diff: WorktreeDiff): Piece[] {
    const problems: string[] = [];
    const pieces = texts.flatMap((text) => {
      try {
        return parsePieces(text, diff);
      } catch (error) {
        problems.push((error as Error).message);
        return [];
      }
    });
    if (problems.length > 0) fail("invalid_piece", problems.join("\n"));
    return pieces;
  }

  function reportStep(guideId: string, ref: { route: string; number: number }, diff: WorktreeDiff): PluginCliResult {
    const guide = store.getGuide(guideId)!;
    return print({
      step: `${ref.route}/${ref.number}`,
      route_lines: countRouteLines(findRoute(guide, ref.route), diff),
      unplaced_lines: findUnplaced(guide, diff).lines,
    });
  }

  bb.cli.register(
    defineCli({
      name: "diff-guide",
      summary: "Write a guide that leads a reader through a worktree's diff",
      description:
        "A guide is an overview and routes made of steps; every changed line belongs to at least one step. " +
        "Build it one command at a time, then publish it. Commands print YAML.",
      commands: {
        create: cliCommand({
          summary: "Start a guide and print the changed lines to place",
          description: "The diff covers everything since the worktree forked from --base: commits, uncommitted edits and untracked files.",
          positionals: [titleArg],
          options: {
            base: { type: "string", required: true, description: "Branch or commit the worktree is compared with" },
            worktree: { type: "string", default: ".", description: "Path inside the worktree; defaults to the current directory" },
            overview: overviewOption,
            machine: {
              type: "string",
              description: "Machine id from `bb machine list`; defaults to the machine of the current thread",
            },
          },
          async run({ options, positionals }, ctx) {
            const title = checkTitle(positionals.title);
            const overview = options.overview === undefined ? null : checkOverview(options.overview);
            const hostId = await resolveHost(options.machine, ctx);
            const diff = await readDiff({ hostId, path: options.worktree, base: options.base }, ctx);
            const id = store.createGuide({
              ...{ hostId, threadId: ctx.threadId ?? null, worktree: diff.worktree },
              ...{ base: options.base, title, overview },
            });
            diffs.set(id, diff);
            return print({ guide: id, worktree: diff.worktree, ...describeUnplaced(store.getGuide(id)!, diff) });
          },
        }),
        update: cliCommand({
          summary: "Change the title, overview or base; the rest stays",
          options: {
            title: titleOption,
            overview: overviewOption,
            base: { type: "string", description: "Branch or commit the worktree is compared with" },
            ...guideOption,
          },
          async run({ options }, ctx) {
            const guide = findGuide(options.guide, ctx);
            const changes = {
              title: options.title === undefined ? undefined : checkTitle(options.title),
              overview: options.overview === undefined ? undefined : checkOverview(options.overview),
              base: options.base,
            };
            if (options.base !== undefined) await refreshDiff({ ...guide, base: options.base }, ctx);
            store.updateGuide(guide.id, changes);
            return print({ guide: guide.id });
          },
        }),
        show: cliCommand({
          summary: "Print the guide",
          options: guideOption,
          run: ({ options }, ctx) => print(describeGuide(findGuide(options.guide, ctx))),
        }),
        unplaced: cliCommand({
          summary: "Read the diff again and print the changed lines no step contains",
          options: guideOption,
          async run({ options }, ctx) {
            const guide = findGuide(options.guide, ctx);
            return print(describeUnplaced(guide, await refreshDiff(guide, ctx)));
          },
        }),
        publish: cliCommand({
          summary: "Check the whole guide against the current diff and open it to the reader",
          options: guideOption,
          async run({ options }, ctx) {
            const guide = findGuide(options.guide, ctx);
            const problems = findProblems(guide, await refreshDiff(guide, ctx));
            if (problems.length > 0) fail("guide_incomplete", `the guide is not ready:\n${problems.join("\n")}`);
            store.publishGuide(guide.id);
            return print({ published: guide.id });
          },
        }),
        list: cliCommand({
          summary: "List guides, the latest first",
          options: { limit: { type: "integer", min: 1, max: 500, default: 20, description: "How many to print" } },
          run: ({ options }) =>
            print(
              store.listGuides(options.limit).map((guide) => ({
                ...{ guide: guide.id, title: guide.title, worktree: guide.worktree, base: guide.base },
                ...{ updated: guide.updatedAt, published: guide.publishedAt },
              })),
            ),
        }),
        delete: cliCommand({
          summary: "Delete a guide",
          positionals: [{ name: "guide", description: "Guide id", required: true }],
          run({ positionals }, ctx) {
            const { id } = findGuide(positionals.guide, ctx);
            store.deleteGuide(id);
            diffs.delete(id);
            return print({ deleted: id });
          },
        }),

        "route create": cliCommand({
          summary: "Add a route",
          positionals: [{ ...routeArg, description: "New route id: lowercase letters, digits and dashes" }, titleArg],
          options: {
            kind: { ...kindOption, default: "main" },
            before: { type: "string", description: "Put it before this route; defaults to the end" },
            ...guideOption,
          },
          run({ options: { kind, before, guide: guideId }, positionals: { route: id, title } }, ctx) {
            const guide = findGuide(guideId, ctx);
            if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) fail("invalid_id", `"${id}" is not lowercase letters, digits and dashes`);
            if (guide.routes.some((route) => route.id === id)) fail("already_exists", `route ${id} already exists`);
            if (kind === "mechanical") checkNoMechanical(guide, id);
            if (before !== undefined) findRoute(guide, before);
            store.createRoute(guide.id, { id, title: checkTitle(title), kind, before });
            return print({ route: id });
          },
        }),
        "route update": cliCommand({
          summary: "Change a route; the parts you do not pass stay",
          positionals: [routeArg],
          options: {
            title: titleOption,
            kind: kindOption,
            before: { type: "string", description: "Move it before this route" },
            ...guideOption,
          },
          run({ options: { title, kind, before, guide: guideId }, positionals }, ctx) {
            const guide = findGuide(guideId, ctx);
            const { id } = findRoute(guide, positionals.route);
            if (kind === "mechanical") checkNoMechanical(guide, id);
            if (before !== undefined) findRoute(guide, before);
            store.updateRoute(guide.id, id, { title: title === undefined ? undefined : checkTitle(title), kind, before });
            return print({ route: id });
          },
        }),
        "route delete": cliCommand({
          summary: "Delete a route with its steps",
          positionals: [routeArg],
          options: guideOption,
          run({ options, positionals }, ctx) {
            const guide = findGuide(options.guide, ctx);
            const { id } = findRoute(guide, positionals.route);
            store.deleteRoute(guide.id, id);
            return print({ deleted: id });
          },
        }),

        "step create": cliCommand({
          summary: "Add a step with the code it shows",
          positionals: [routeArg, titleArg, { name: "pieces", description: PIECES, required: true, variadic: true }],
          options: {
            note: noteOption,
            before: { type: "string", description: "Put it before this step; defaults to the end of the route" },
            ...guideOption,
          },
          async run({ options, positionals }, ctx) {
            const guide = findGuide(options.guide, ctx);
            const route = findRoute(guide, positionals.route);
            const diff = diffs.get(guide.id) ?? (await refreshDiff(guide, ctx));
            const ref = store.createStep(guide.id, {
              route: route.id,
              title: checkTitle(positionals.title),
              note: checkNote(options.note ?? ""),
              before: options.before === undefined ? undefined : findNeighbour(guide, route.id, options.before),
              pieces: readPieces(positionals.pieces, diff),
            });
            return reportStep(guide.id, ref, diff);
          },
        }),
        "step update": cliCommand({
          summary: "Change a step; the parts you do not pass stay",
          positionals: [stepArg, { name: "pieces", description: `Replaces all code of the step. ${PIECES}`, variadic: true }],
          options: {
            title: titleOption,
            note: noteOption,
            before: { type: "string", description: "Move it before this step of the same route" },
            ...guideOption,
          },
          async run({ options, positionals }, ctx) {
            const guide = findGuide(options.guide, ctx);
            const { route, step } = findStep(guide, positionals.step);
            const diff = diffs.get(guide.id) ?? (await refreshDiff(guide, ctx));
            const ref = { route: route.id, number: step.number };
            const pieces = positionals.pieces ?? [];
            store.updateStep(guide.id, ref, {
              title: options.title === undefined ? undefined : checkTitle(options.title),
              note: options.note === undefined ? undefined : checkNote(options.note),
              before: options.before === undefined ? undefined : findNeighbour(guide, route.id, options.before),
              pieces: pieces.length === 0 ? undefined : readPieces(pieces, diff),
            });
            return reportStep(guide.id, ref, diff);
          },
        }),
        "step delete": cliCommand({
          summary: "Delete a step",
          positionals: [stepArg],
          options: guideOption,
          run({ options, positionals }, ctx) {
            const guide = findGuide(options.guide, ctx);
            const { route, step } = findStep(guide, positionals.step);
            store.deleteStep(guide.id, { route: route.id, number: step.number });
            return print({ deleted: `${route.id}/${step.number}` });
          },
        }),

        "node create": cliCommand({
          summary: "Add a node to the overview diagram",
          positionals: [nodeArg, titleArg],
          options: guideOption,
          run({ options, positionals: { id, title } }, ctx) {
            const guide = findGuide(options.guide, ctx);
            if (guide.nodes.some((node) => node.id === id)) fail("already_exists", `node ${id} already exists`);
            store.createNode(guide.id, id, checkTitle(title));
            return print({ node: id });
          },
        }),
        "node update": cliCommand({
          summary: "Rename a node of the overview diagram",
          positionals: [nodeArg, titleArg],
          options: guideOption,
          run({ options, positionals: { id, title } }, ctx) {
            const guide = findGuide(options.guide, ctx);
            checkNode(guide, id);
            store.updateNode(guide.id, id, checkTitle(title));
            return print({ node: id });
          },
        }),
        "node delete": cliCommand({
          summary: "Delete a node with its edges",
          positionals: [nodeArg],
          options: guideOption,
          run({ options, positionals: { id } }, ctx) {
            const guide = findGuide(options.guide, ctx);
            checkNode(guide, id);
            store.deleteNode(guide.id, id);
            return print({ deleted: id });
          },
        }),
        "edge create": cliCommand({
          summary: "Connect two nodes of the overview diagram",
          positionals: [
            { name: "from", description: "Node id", required: true },
            { name: "to", description: "Node id", required: true },
            { name: "title", description: "Label of the edge" },
          ],
          options: guideOption,
          run({ options, positionals: { from, to, title } }, ctx) {
            const guide = findGuide(options.guide, ctx);
            checkNode(guide, from);
            checkNode(guide, to);
            if (hasEdge(guide, from, to)) fail("already_exists", `edge ${from} ${to} already exists`);
            store.createEdge(guide.id, from, to, title === undefined ? null : checkTitle(title));
            return print({ edge: `${from} ${to}` });
          },
        }),
        "edge delete": cliCommand({
          summary: "Delete an edge of the overview diagram",
          positionals: [
            { name: "from", description: "Node id", required: true },
            { name: "to", description: "Node id", required: true },
          ],
          options: guideOption,
          run({ options, positionals: { from, to } }, ctx) {
            const guide = findGuide(options.guide, ctx);
            if (!hasEdge(guide, from, to)) fail("edge_not_found", `there is no edge ${from} ${to}`);
            store.deleteEdge(guide.id, from, to);
            return print({ deleted: `${from} ${to}` });
          },
        }),
      },
    }),
  );
}

function fail(code: string, message: string): never {
  throw new PluginCliError(message, { code });
}

function print(value: unknown): PluginCliResult {
  return { exitCode: 0, stdout: stringify(value, { lineWidth: 0 }) };
}

function checkLine(name: string, text: string, limit: number): string {
  if (/[\r\n]/.test(text)) fail("invalid_text", `the ${name} must be a single line`);
  if (text.length > limit) fail("invalid_text", `the ${name} is ${text.length} characters long, the limit is ${limit}`);
  return text.trim();
}

function checkTitle(text: string): string {
  return checkLine("title", text, LIMITS.title) || fail("invalid_text", "the title is empty");
}

function checkNote(text: string): string | null {
  return checkLine("note", text, LIMITS.note) || null;
}

function checkOverview(text: string): string | null {
  if (text.length > LIMITS.overview) {
    fail("invalid_text", `the overview is ${text.length} characters long, the limit is ${LIMITS.overview}`);
  }
  return text.trim() || null;
}

function findRoute(guide: Guide, id: string): Route {
  return guide.routes.find((route) => route.id === id) ?? fail("route_not_found", `guide ${guide.id} has no route ${id}`);
}

function findStep(guide: Guide, text: string): { route: Route; step: Step } {
  const [routeId = "", number] = text.split("/");
  const route = findRoute(guide, routeId);
  const step = route.steps.find((candidate) => `${candidate.number}` === number);
  return step ? { route, step } : fail("step_not_found", `route ${route.id} has no step ${text}`);
}

function findNeighbour(guide: Guide, routeId: string, text: string): number {
  const { route, step } = findStep(guide, text);
  return route.id === routeId ? step.number : fail("invalid_value", `step ${text} is not in route ${routeId}`);
}

function checkNoMechanical(guide: Guide, except: string): void {
  const other = guide.routes.find((route) => route.kind === "mechanical" && route.id !== except);
  if (other) fail("already_exists", `route ${other.id} is already the mechanical one`);
}

function checkNode(guide: Guide, id: string): void {
  if (!guide.nodes.some((node) => node.id === id)) fail("node_not_found", `guide ${guide.id} has no node ${id}`);
}

function hasEdge(guide: Guide, from: string, to: string): boolean {
  return guide.edges.some((edge) => edge.from === from && edge.to === to);
}

function describeUnplaced(guide: Guide, diff: WorktreeDiff) {
  const { lines, pieces } = findUnplaced(guide, diff);
  return { unplaced_lines: lines, unplaced: formatPieces(pieces) };
}

function describeGuide(guide: Guide) {
  return {
    ...{ guide: guide.id, title: guide.title, worktree: guide.worktree, base: guide.base },
    ...{ published: guide.publishedAt, overview: guide.overview },
    routes: guide.routes.map((route) => ({
      route: route.id,
      title: route.title,
      ...(route.kind === "mechanical" && { kind: route.kind }),
      steps: route.steps.map((step) => ({
        step: `${route.id}/${step.number}`,
        title: step.title,
        ...(step.note !== null && { note: step.note }),
        pieces: formatPieces(step.pieces),
      })),
    })),
    ...(guide.nodes.length > 0 && {
      nodes: Object.fromEntries(guide.nodes.map((node) => [node.id, node.title])),
      edges: guide.edges.map(({ from, to, title }) => ({ from, to, ...(title !== null && { title }) })),
    }),
  };
}
