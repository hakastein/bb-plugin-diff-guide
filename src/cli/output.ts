import type { PluginCliResult } from "@get-bb/plugin-sdk";
import { stringify } from "yaml";

export function printYaml(value: unknown): PluginCliResult {
  return { exitCode: 0, stdout: stringify(value, { lineWidth: 0 }) };
}
