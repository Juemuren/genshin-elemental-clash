import { elementCodes } from "@gec/dsl/encoding";
import type { 初始局面 } from "@gec/dsl/types/modes";
import type { 关卡定义 } from "@gec/dsl/types/stories";
import { Resolution, shuffle } from "../resolution/core";
import type { Rulebook } from "../rules/rules";
import {
  requireCardRule,
  requireCharacterRule,
  requireSkillRule,
} from "../rules/rules";
import { drawCards } from "../state/cards";
import { initializeGenerals } from "../state/generals";
import type { Fighter, State } from "../types";
import { fighterAt, requireAt } from "../types";

function initializeSeat(
  game: Resolution,
  seat: number,
  config: 关卡定义["座位"][number],
) {
  const fighter = fighterAt(game.state.fighters, seat);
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
    const template = requireCardRule(game.rules, name).template;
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

function reserveOpeningCard(game: Resolution, kind: string) {
  const { deck } = game.state;
  const index = deck.findIndex((card) => card.kind === kind);
  if (index < 0) throw new Error(`初始局面缺少卡牌：${kind}`);
  return requireAt(deck.splice(index, 1), 0, "初始牌");
}

// 从洗好的牌堆预留指定牌，再按正常发牌顺序放回，保留原有牌实例和摸牌事件。
function prepareOpening(
  game: Resolution,
  initial: 初始局面,
  counts: readonly number[],
) {
  const { deck, fighters } = game.state;
  const reserve = (kind: string) => reserveOpeningCard(game, kind);
  const hands = initial.座位.map(({ 体力, 手牌 }, seat) => {
    if (体力 !== undefined) {
      if (!Number.isInteger(体力) || 体力 < 1 || 体力 > game.limit(seat, "HP"))
        throw new Error("初始体力无效");
      fighterAt(fighters, seat).hp = 体力;
    }
    return 手牌?.map(reserve);
  });
  const top = initial.牌堆顶?.map(reserve) ?? [];
  const cards = game.seatsFrom().flatMap((seat) => {
    if (hands[seat]) return hands[seat];
    const count = requireAt(counts, seat, "起手牌数");
    if (deck.length < count) throw new Error("初始手牌不足");
    return deck.splice(0, count);
  });
  deck.unshift(...cards, ...top);
}

export function initializeOpening(game: Resolution) {
  const { team, initialHand } = game.rules.mode;
  if (!team) return;
  if (team.story) {
    game.state.reactions = {};
    for (const [seat, config] of team.story.座位.entries())
      initializeSeat(game, seat, config);
  }
  if (team.initial) prepareOpening(game, team.initial, initialHand);
}

export function prepareGame(
  rules: Rulebook,
  characters: readonly string[],
  seed: number,
  trace?: import("../resolution/trace").TraceSink,
) {
  function fighter(character: string, index: number): Fighter {
    const { hp, ap, skills, template, element } = requireCharacterRule(
      rules,
      character,
    );
    return {
      character,
      instanceId: `${template?.名称 ?? character}-${index}`,
      element,
      hp,
      ap,
      sp: 0,
      hand: [],
      piles: {},
      statuses: [],
      points: Object.fromEntries(
        Object.keys(rules.points).map((point) => [
          point,
          skills.filter((id) => requireSkillRule(rules, id).pointCost === point)
            .length,
        ]),
      ),
      dead: false,
    };
  }

  if (
    characters.length < 2 ||
    characters.length !== rules.mode.initialHand.length
  )
    throw new Error("Invalid match seats");
  const instances = new Map<string, number>();
  const fighters = characters.map((character) => {
    const name = rules.characters[character]?.template?.名称 ?? character;
    const index = (instances.get(name) ?? 0) + 1;
    instances.set(name, index);
    return fighter(character, index);
  });
  const state: State = {
    fighters,
    seed: seed >>> 0,
    turn: 0,
    round: 1,
    phase: "prepare",
    deck: rules.deck.map((c) => ({ ...c })),
    discard: [],
    stack: [{ kind: "advance" }],
    used: [],
    nextEvent: 1,
  };
  shuffle(state, state.deck);
  const game = new Resolution(state, rules, trace);
  initializeGenerals(game);
  initializeOpening(game);
  return game;
}
export function dealOpening(game: Resolution) {
  const { rules, state } = game;
  game.log({ kind: "started" }, game.seatsFrom());
  for (const seat of game.seatsFrom()) {
    if (!state.result)
      drawCards(
        game,
        seat,
        requireAt(rules.mode.initialHand, seat, "起手牌数"),
      );
  }
  return game;
}
