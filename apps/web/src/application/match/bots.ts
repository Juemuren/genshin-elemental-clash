import { createBasicBot } from "@gec/ai";
import { sampleMatch } from "@gec/content/mode-simulation";
import type { BotController } from "@gec/controllers";
import { llmRuntime } from "../ai/llm-runtime";
import type { LlmStatistics } from "../ai/llm-statistics";
import { planningStatistics } from "../ai/planning-statistics";
import {
  searchController,
  searchSettings,
  supportsSearch,
} from "../ai/search-runtime";
import type { MatchConfig } from "../record";
import { controllers } from "../room";
import { withThinkingTime } from "../thinking-time";
import { createMatch } from "./session";

export type RunningMatch = ReturnType<typeof openMatch>;

export function openMatch(
  sendChat: (seat: number, text: string) => void,
  config: MatchConfig,
  overrides?: Readonly<Record<number, BotController>>,
) {
  if (
    !Number.isInteger(config.seed) ||
    config.seed < 0 ||
    config.seed > 0xffffffff
  )
    throw new Error("随机种子无效");
  const statistics: LlmStatistics = { seats: [], rows: [] };
  const resources = new Map<number, () => void>();
  const disposers: (() => void)[] = [];
  const bots = config.setup.座位.map((_, seat) => {
    const type = config.bots?.[seat] ?? "idleBot";
    const override = overrides?.[seat];
    if (type === "basicBot" || type === "mctsBot") {
      if (override) return override;
      const stats = import.meta.env.DEV ? planningStatistics() : undefined;
      const settings = searchSettings.getState();
      const search =
        type === "mctsBot" && settings.enabled && supportsSearch(config.mode)
          ? searchController(settings.profile, stats?.observe)
          : undefined;
      if (search) resources.set(seat, search.close);
      const bot = search?.decide ?? createBasicBot(sampleMatch, stats?.observe);
      if (stats)
        disposers.push(() =>
          console.info(
            "[人机推演]",
            seat,
            search ? "MCTS" : "基础",
            stats.summary(),
          ),
        );
      return withThinkingTime(stats?.measure(bot) ?? bot, 1000, 1500);
    }
    const controller = override ?? controllers[type];
    if (controller !== llmRuntime.decide) return controller;
    statistics.seats.push(seat);
    const tracked = llmRuntime.controllerFor(statistics.rows, sendChat);
    resources.set(seat, tracked.close);
    return tracked;
  });
  function releaseBots() {
    for (const close of resources.values()) close();
  }
  return {
    releaseBots,
    releaseSeat(seat: number) {
      resources.get(seat)?.();
    },
    closeBots() {
      releaseBots();
      resources.clear();
      for (const close of disposers) close();
      disposers.length = 0;
    },
    ...createMatch(config.mode, config.setup, bots),
    statistics: statistics.seats.length ? statistics : undefined,
  };
}
