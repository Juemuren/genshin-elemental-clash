import type { LocalMatchDraft } from "@gec/content/mode-setup";
import type { BotController } from "@gec/controllers";
import { requireAt } from "@gec/engine/types";
import { advanced } from "./ai/runtime";
import { searchSettings, supportsSearch } from "./ai/search-runtime";
import { basic, idle } from "./thinking-time";

export const botTypes = [
  "idleBot",
  "basicBot",
  "advancedBot",
  "mctsBot",
] as const;
export type BotType = (typeof botTypes)[number];
export const controllers: Record<Exclude<BotType, "mctsBot">, BotController> = {
  idleBot: idle,
  basicBot: basic,
  advancedBot: advanced.decide,
};

export function availableBot(
  type: BotType,
  mode: string,
  llm: boolean,
  mcts: boolean,
) {
  switch (type) {
    case "advancedBot":
      return llm;
    case "mctsBot":
      return mcts && supportsSearch(mode);
    case "basicBot":
    case "idleBot":
      return true;
    default:
      return type satisfies never;
  }
}
export function resolveBots(
  mode: string,
  bots: Readonly<Record<number, BotType>>,
) {
  const llm = advanced.state.getState().kind === "ready";
  const mcts = searchSettings.getState().enabled;
  const next = { ...bots };
  let changed = false;
  for (const [seat, type] of Object.entries(bots)) {
    if (!availableBot(type, mode, llm, mcts)) {
      next[Number(seat)] = "basicBot";
      changed = true;
    }
  }
  return changed ? next : bots;
}

export type RoomDraft = LocalMatchDraft & {
  bots: Readonly<Record<number, BotType>>;
};

// 房间按玩家编号排列，开局后按实际座位分配控制器。一名玩家可能控制多个座位。
export function assignBots(
  draft: LocalMatchDraft,
  bots: readonly BotType[],
): RoomDraft {
  const local = draft.seats.find((s) => s.local)?.player;
  if (local === undefined) throw new Error("Missing local player");
  return {
    ...draft,
    bots: Object.fromEntries(
      draft.seats.flatMap(({ player }, i) =>
        player === local
          ? []
          : [
              [
                i,
                requireAt(
                  bots,
                  player < local ? player : player - 1,
                  "人机配置",
                ),
              ],
            ],
      ),
    ),
  };
}
