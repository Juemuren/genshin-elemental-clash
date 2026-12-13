import type { LocalMatchDraft } from "../content/mode-setup";
import { type BotController, basic, idle } from "../controllers";

export const botTypes = ["idleBot", "basicBot"] as const;
export type BotType = (typeof botTypes)[number];
export const controllers: Record<BotType, BotController> = {
  idleBot: idle,
  basicBot: basic,
};

export type RoomDraft = LocalMatchDraft & {
  bots: Readonly<Record<number, BotController>>;
};

// 房间按玩家编号排列，开局后按实际座位分配控制器。一名玩家可能控制多个座位。
export function assignBots(
  draft: LocalMatchDraft,
  bots: readonly BotType[],
  groups?: readonly (readonly number[])[],
  localGroup = 0,
): RoomDraft {
  const opponents =
    groups?.filter((_, i) => i !== localGroup) ??
    draft.seats.flatMap(({ local }, i) => (local ? [] : [[i + 1]]));
  return {
    ...draft,
    bots: Object.fromEntries(
      opponents.flatMap((seats, i) =>
        seats.map((seat) => [seat - 1, controllers[bots[i]]]),
      ),
    ),
  };
}
