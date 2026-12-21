import type { LocalMatchDraft } from "@gec/content/mode-setup";
import type { BotController } from "@gec/controllers";
import { requireAt } from "@gec/engine/types";
import { basic, idle } from "./thinking-time";

export const botTypes = ["idleBot", "basicBot"] as const;
export type BotType = (typeof botTypes)[number];
export const controllers: Record<BotType, BotController> = {
  idleBot: idle,
  basicBot: basic,
};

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
