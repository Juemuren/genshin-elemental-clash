import { elementCodes } from "../../data/encoding";
import type { 关卡定义 } from "../../data/types/stories";
import type { Resolution } from "../engine/core";
import type { Mode } from "../engine/rules";
import type { State } from "../engine/types";
import { reserveOpeningCard } from "./mode-engine";

function initializeSeat(
  game: Resolution,
  seat: number,
  config: 关卡定义["座位"][number],
) {
  const fighter = game.state.fighters[seat];
  const { HP, AP, SP, 元素附着, 装备区, 判定区 } = config;
  if (
    !Number.isInteger(HP) ||
    HP < 1 ||
    HP > game.limit(seat, "HP") ||
    !Number.isInteger(AP) ||
    AP < 0 ||
    AP > game.limit(seat, "AP") ||
    !Number.isInteger(SP) ||
    SP < 0 ||
    SP > 8
  )
    throw new Error(`座位 ${seat + 1} 初始点数无效`);
  fighter.hp = HP;
  fighter.ap = AP;
  fighter.sp = SP;
  if (元素附着) fighter.aura = elementCodes[元素附着];
  const slots = new Map<string, number>();
  for (const name of 装备区) {
    const card = reserveOpeningCard(game, name);
    const template = game.rules.cards[name].template;
    if (template?.类型 !== "装备牌" || !game.canEquip(seat, card))
      throw new Error(`初始装备无效：${name}`);
    const type = template.子类型;
    const used = (slots.get(type) ?? 0) + 1;
    if (used > (type === "翅膀牌" ? 2 : 1))
      throw new Error(`初始装备栏已满：${type}`);
    slots.set(type, used);
    fighter.piles.装备区 ??= [];
    fighter.piles.装备区.push(card);
  }
  if (判定区.length > 3 || new Set(判定区).size !== 判定区.length)
    throw new Error("初始判定区数量或牌名重复");
  for (const name of 判定区) {
    if (game.rules.cards[name]?.template?.子类型 !== "延时锦囊牌")
      throw new Error(`初始判定牌无效：${name}`);
    fighter.piles.判定区 ??= [];
    fighter.piles.判定区.push(reserveOpeningCard(game, name));
  }
}

export function storyRules(level: 关卡定义): Partial<Mode> {
  return {
    roundLimit: level.轮数上限,
    canSurrender: (_, seat) => level.座位[seat].控制 === "玩家",
    initialize(game) {
      game.state.reactions = {};
      for (const [seat, config] of level.座位.entries())
        initializeSeat(game, seat, config);
    },
    onReaction({ state }, source, target, name) {
      if (
        source === undefined ||
        level.座位[source].控制 !== "玩家" ||
        level.座位[target].控制 === "玩家" ||
        !state.reactions
      )
        return;
      state.reactions[name] = (state.reactions[name] ?? 0) + 1;
    },
    objectiveMet(state) {
      return level.通关条件.every(
        (c) =>
          c.类型 === "击败敌方" || (state.reactions?.[c.反应] ?? 0) >= c.次数,
      );
    },
  };
}

export function storyObjective(level: 关卡定义, state: State) {
  const enemies = state.fighters.filter(
    (_, i) => level.座位[i].控制 !== "玩家",
  );
  return {
    id: level.编号,
    name: level.名称,
    roundLimit: level.轮数上限,
    tasks: level.通关条件.map((condition, index) => {
      const reaction =
        condition.类型 === "触发元素反应" ? condition.反应 : undefined;
      const target =
        condition.类型 === "触发元素反应" ? condition.次数 : enemies.length;
      const count =
        reaction === undefined
          ? enemies.filter((f) => f.dead).length
          : (state.reactions?.[reaction] ?? 0);
      return { id: index, reaction, target, count: Math.min(count, target) };
    }),
  };
}
