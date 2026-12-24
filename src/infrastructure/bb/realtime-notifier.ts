import type { BbPluginApi } from "@get-bb/plugin-sdk";
import type { PublicationNotifier } from "../../application/ports";
import type { Guide } from "../../domain/guide";
import { PUBLISHED_CHANNEL } from "../../rpc/contract";

export class RealtimeNotifier implements PublicationNotifier {
  constructor(private readonly bb: Pick<BbPluginApi, "realtime">) {}

  notifyPublished(guide: Guide): void {
    this.bb.realtime.publish(PUBLISHED_CHANNEL, { guide: guide.id });
  }
}
