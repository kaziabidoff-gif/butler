import { TalorysAgent as UpstreamAgent } from "../agent/talorys-agent";
import { applySpokenDates, silenceFinished } from "./dates/apply";

/**
 * The upstream agent with Butler behaviour added. It keeps the name `TalorysAgent`
 * so the Durable Object binding, its class and its stored data are unchanged.
 */
export class TalorysAgent extends UpstreamAgent {
  override async runEventDispatcher(...args: Parameters<UpstreamAgent["runEventDispatcher"]>): Promise<void> {
    await super.runEventDispatcher(...args);
    await applySpokenDates(this.services);
    this.refreshUnread();
  }

  override async runAutomation(...args: Parameters<UpstreamAgent["runAutomation"]>): Promise<void> {
    if (await silenceFinished(this.services, args[0].automationId)) return;
    await super.runAutomation(...args);
  }
}
