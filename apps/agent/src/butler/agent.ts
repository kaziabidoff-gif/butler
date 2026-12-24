import { TalorysAgent as UpstreamAgent } from "../agent/talorys-agent";
import { ASK_PATH, AskGuard, handleAsk } from "./ask/route";
import { applySpokenDates, silenceFinished } from "./dates/apply";
import { armHeadsUp, type HeadsUpScheduler, runHeadsUp } from "./headsup/headsup";
import { preferDarkTheme } from "./theme";
import { Conversations } from "./voice/conversation";
import { type Transcriber, VoiceRate, workersAiTranscriber } from "./voice/voice";

/**
 * The upstream agent with Butler behaviour added. It keeps the name `TalorysAgent`
 * so the Durable Object binding, its class and its stored data are unchanged.
 */
export class TalorysAgent extends UpstreamAgent {
  private readonly askGuard = new AskGuard();
  voiceRate = new VoiceRate();
  readonly conversations = new Conversations();

  /** Speech to text, when Workers AI is there to do it. */
  transcriber(): Transcriber | null {
    return this.env.AI && !this.services.settings.get().demoMode ? workersAiTranscriber(this.env.AI) : null;
  }

  resetVoiceRate(): void {
    this.voiceRate = new VoiceRate();
  }

  override async onStart(): Promise<void> {
    await super.onStart();
    preferDarkTheme(this.services.settings);
    try {
      await this.armHeadsUp();
    } catch (error) {
      console.error("butler.headsup.arm_failed", error instanceof Error ? error.name : "unexpected");
    }
  }

  private headsUpScheduler(): HeadsUpScheduler {
    return {
      schedule: async (at) => (await this.schedule<{ at: string }>(new Date(at), "runHeadsUp", { at })).id,
      cancel: async (id) => {
        await this.cancelSchedule(id);
      },
      exists: async (id) => (await this.getScheduleById(id)) !== undefined,
    };
  }

  armHeadsUp(): Promise<void> {
    return armHeadsUp(this.services, this.headsUpScheduler());
  }

  /** Alarm callback for the evening heads-up. */
  async runHeadsUp(_payload: { at: string }, schedule: { id: string }): Promise<void> {
    await runHeadsUp(this.services, this.headsUpScheduler(), schedule.id);
    this.refreshUnread();
  }

  /** The ask route has its own token check, so it is answered before the upstream API. */
  override async onRequest(request: Request): Promise<Response> {
    const sourceId = ASK_PATH.exec(new URL(request.url).pathname)?.[1];
    if (sourceId === undefined) {
      const response = await super.onRequest(request);
      // A new timezone moves the evening.
      const path = new URL(request.url).pathname;
      if (response.ok && request.method !== "GET" && /^\/api\/(settings|import)/.test(path)) await this.armHeadsUp();
      return response;
    }
    return handleAsk(request, sourceId, {
      services: this.services,
      provider: () => this.aiProvider(),
      sessionSecret: this.env.SESSION_SECRET,
      guard: this.askGuard,
    });
  }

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
