import type { DiagramState } from "./diagram";

export interface BlockState extends DiagramState {
  id: string;
  title: string;
  summary: string | null;
}
