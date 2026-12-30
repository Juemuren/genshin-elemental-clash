import type { Event } from "@gec/dsl";
import { activationFor } from "../program/activation";
import {
  cardGroups,
  hasTargets,
  readContext,
  targetBounds,
  targetSets,
  targetsFor,
} from "../program/dsl";
import type { GameQuery } from "../resolution/core";
import { requireSkillRule } from "../rules/rules";
import { grantsPointOnReveal } from "../state/generals";
import { cardId, scoped } from "../state/zones";
import {
  type Card,
  fighterAt,
  type Offer,
  requireAt,
  type Seat,
} from "../types";
import { selectCards } from "./options";
import { canAct, selectTargets } from "./targets";

export function activation(
  game: GameQuery,
  seat: Seat,
  id: string,
  event?: Event,
) {
  const { program, pointCost: cost } = requireSkillRule(game.rules, id);
  if (!program) return;
  if (
    cost &&
    (fighterAt(game.state.fighters, seat).points[cost] ?? 0) <= 0 &&
    !grantsPointOnReveal(game, seat, id)
  )
    return;
  const context = readContext(game, seat, event, undefined, id);
  if (
    game.state.restrictions?.some(
      (entry) =>
        entry.操作 === "发动普通技" &&
        entry.角色 === context.自己 &&
        (entry.对象 === undefined || entry.对象 === id),
    )
  )
    return;
  if (
    program.类型 === "限定技" &&
    game.state.activations?.some(
      (entry) => entry.seat === seat && entry.skill === id,
    )
  )
    return;
  const request = activationFor(program, context);
  if (!request) return;
  const ap = fighterAt(game.state.fighters, seat).ap;
  const variants = (request.备选 ?? [request]).flatMap(
    ({ 牌, 行动点数 = 0, 目标 }) => {
      const amounts = 数值范围(行动点数, ap);
      const cardPool = 牌
        ? scoped(game, {
            持有者: 牌.持有者 ?? context.自己,
            区域列表: 牌.区域列表,
            名称: 牌.名称,
          })
        : [];
      const groups = cardGroups(
        cardPool,
        (card) => context.获取卡牌信息(cardId(card)),
        牌?.要求,
      );
      return amounts.flatMap((ap) => {
        const condition = 目标
          ? {
              候选: 目标.候选,
              数量: 目标.数量 === "支付行动点" ? ap : 目标.数量,
            }
          : {
              候选: [],
              数量: 0,
            };
        const { 最少, 最多 } = targetBounds(condition);
        const sets = targetSets(targetsFor(game, condition), 最多).filter(
          (set) => set.length >= 最少,
        );
        return sets.flatMap((targets) =>
          groups.flatMap(({ cards, key }) =>
            数值范围(牌?.数量 ?? 0, cards.length).map((quantity) => ({
              ap,
              targets,
              cards,
              key,
              quantity,
              payment: 牌,
              chooseAP: typeof 行动点数 === "object" || !!request.备选,
              chooseTargets: sets.length > 1,
              chooseQuantity: typeof 牌?.数量 === "object",
            })),
          ),
        );
      });
    },
  );
  const [first, ...rest] = variants;
  if (first) return { variants: [first, ...rest] as const };
}

function 数值范围(数量: number | { 最少: number; 最多: number }, 上限: number) {
  const { 最少, 最多 } =
    typeof 数量 === "number" ? { 最少: 数量, 最多: 数量 } : 数量;
  if (!Number.isSafeInteger(最少) || !Number.isSafeInteger(最多) || 最少 < 0)
    return [];
  return Array.from(
    { length: Math.max(0, Math.min(最多, 上限) - 最少 + 1) },
    (_, index) => 最少 + index,
  );
}

export function skillOffers(game: GameQuery, seat: Seat, id: string): Offer[] {
  const converted = conversionOffers(game, seat, id);
  const available = activation(game, seat, id);
  if (!available) return converted;
  return [
    ...converted,
    ...available.variants.map(
      (variant, index): Offer => ({
        key: `${id}-${index}`,
        label: activationLabel(game, id, variant),
        action: {
          kind: "skill",
          skill: id,
          cards: [],
          ...(variant.chooseAP ? { count: variant.ap } : {}),
          ...(variant.chooseTargets ? { targets: variant.targets } : {}),
        },
        targets: variant.targets.length === 1 ? variant.targets : undefined,
        selection: variant.quantity
          ? selectCards(variant.cards, variant.quantity)
          : undefined,
      }),
    ),
  ];
}

export function activationLabel(
  game: GameQuery,
  skill: string,
  variant: NonNullable<ReturnType<typeof activation>>["variants"][number],
): Offer["label"] {
  if (variant.chooseAP)
    return { kind: "skillApOption", skill, count: variant.ap };
  if (variant.chooseTargets)
    return {
      kind: "skillTargetOption",
      skill,
      characters: variant.targets.map((target) => game.characterId(target)),
    };
  if (variant.chooseQuantity)
    return {
      kind: "skillCardCount",
      skill,
      count: variant.quantity,
    };
  return { kind: "skill", skill };
}

export function cardConversions(
  game: GameQuery,
  seat: Seat,
  skill: string,
  方式: "使用" | "打出",
) {
  const template = requireSkillRule(game.rules, skill).template;
  if (
    !template ||
    !("当作手牌" in template) ||
    game.skillRestricted(seat, skill) ||
    (template?.类型 !== "锁定技" && !game.canUseSkills(seat))
  )
    return [];
  const context = readContext(game, seat);
  return (template.当作手牌 ?? []).flatMap((conversion) => {
    if (conversion.方式 !== 方式) return [];
    const choices = cardGroups(
      scoped(game, {
        持有者: context.自己,
        区域列表: conversion.区域列表 ?? ["手牌区"],
      }),
      (card) => context.获取卡牌信息(cardId(card)),
      conversion.要求,
    );
    return choices
      .filter(({ cards }) => cards.length >= conversion.数量)
      .map(({ cards }) => ({
        cards,
        count: conversion.数量,
        as: conversion.当作,
      }));
  });
}

export function convertedCard(
  game: GameQuery,
  materials: readonly Card[],
  as: string,
): Card {
  return {
    ...requireAt(materials, 0, "转化材料"),
    kind: as,
    instanceId: `当作:${game.state.nextEvent}:${materials.map(cardId).join("+")}`,
  };
}

function conversionOffers(game: GameQuery, seat: Seat, skill: string): Offer[] {
  if (game.state.phase !== "play" || !game.canUseCards(seat)) return [];
  return cardConversions(game, seat, skill, "使用").flatMap(
    ({ cards, count, as }, index) => {
      const card = convertedCard(game, cards.slice(0, count), as);
      const template = game.rules.cards[as]?.template;
      if (
        !template ||
        !("使用" in template) ||
        !template.使用 ||
        game.cost(seat, card) > fighterAt(game.state.fighters, seat).ap
      )
        return [];
      const context = readContext(game, seat, undefined, card);
      if (!canAct(template.使用.触发, context)) return [];
      const condition = selectTargets(template.使用.目标, context);
      const { 最少, 最多 } = targetBounds(condition);
      const candidates = targetsFor(game, condition).filter((target) =>
        game.canBeTargeted(target, as),
      );
      return targetSets(candidates, 最多)
        .filter(hasTargets)
        .filter((targets) => targets.length >= 最少)
        .map(
          (targets): Offer => ({
            key: `当作:${skill}:${index}:${targets.join("-")}`,
            label: {
              kind: "skillTargetOption",
              skill,
              characters: targets.map((target) => game.characterId(target)),
            },
            action: { kind: "skill", skill, cards: [], targets, 当作: as },
            selection: selectCards(cards, count),
          }),
        );
    },
  );
}
