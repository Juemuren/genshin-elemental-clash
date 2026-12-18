import { 花色 } from "../../data/domain";
import type {
  ActivationResult,
  EffectContext,
  Event,
  EventEffects,
} from "../../data/dsl";
import { elementCodes, suitCodes } from "../../data/encoding";
import type { Local } from "../../data/runtime/program";
import { applyCard } from "./card-program";
import { pass, type Resolution, selectCards, withPass } from "./core";
import {
  cardGroups,
  cardId,
  characterId,
  effectContext,
  guardedEffectContext,
  pay,
  readContext,
  scoped,
  seatOf,
  targetBounds,
  targetSets,
  targetsFor,
} from "./dsl";
import { Journal } from "./journal";
import { activationFor, advanceProgram, launch, listens } from "./program";
import { query } from "./query";
import { isLocked } from "./rules";
import { canAct, selectTargets } from "./targets";
import type { Card, Decision, DslRun, Frame, Offer, Seat } from "./types";

type EffectResult = ReturnType<
  Extract<
    NonNullable<EventEffects[keyof EventEffects]>,
    (...args: never[]) => unknown
  >
>;
function eventEffect(
  effects: EventEffects,
  context: EffectContext,
  activation: ActivationResult = { 目标: [], 牌: [], 行动点数: 0 },
): EffectResult {
  const entry = effects[context.事件.种类];
  const handler = typeof entry === "function" ? entry : entry?.执行;
  // The lookup and the supplied event use the same discriminant.
  return handler?.(context as never, activation);
}

function readModifier(
  game: Resolution,
  seat: Seat,
  skill: string,
  event: Event,
  remote = false,
) {
  const { template: legacy, program } = game.rules.skills[skill];
  const template = program ?? legacy;
  if (
    !template ||
    !("修正" in template) ||
    !template.修正?.some((r) => r.时机 === event.种类)
  )
    return;
  const fighter = game.state.fighters[seat];
  const target =
    event.种类 === "计算增加伤害" || event.种类 === "计算每点伤害消耗护盾"
      ? seatOf(game, event.角色)
      : undefined;
  const source =
    event.种类 === "计算伤害" && event.来源
      ? seatOf(game, event.来源)
      : undefined;
  return query(template.修正, event, {
    livingCount: game.livingCount,
    remote,
    get usedThisTurn() {
      return !!game.state.activations?.some(
        (a) =>
          a.seat === seat && a.skill === skill && a.turn === game.turnNumber,
      );
    },
    placedCount: (pile) =>
      event.种类 === "计算攻击范围" && event.角色
        ? scoped(game, {
            持有者: event.角色,
            名称: pile,
            区域列表: ["角色牌上方"],
          }).filter((c) => c.placedBy === seat).length
        : 0,
    source:
      source === undefined
        ? undefined
        : {
            distance: game.distance(source, seat),
            piles: game.state.fighters[source].piles,
          },
    self: characterId(game, seat),
    piles: fighter.piles,
    ap: fighter.ap,
    hp: fighter.hp,
    available: game.availableCards,
    playDamage: game.state.playDamage?.[seat] ?? 0,
    target:
      target === undefined
        ? undefined
        : {
            hp: game.state.fighters[target].hp,
            limit: game.limit(target, "HP"),
            shield: game.state.fighters[target].sp,
          },
  });
}

export function visionElement(game: Resolution, seat: Seat) {
  const event = {
    种类: "确定神之眼属性",
    角色: characterId(game, seat),
    生命点数: game.state.fighters[seat].hp,
  } as const;
  for (const skill of game.activeSkillIds(seat)) {
    const modifier = readModifier(game, seat, skill, event);
    if (modifier && "元素" in modifier) return elementCodes[modifier.元素];
    const effect = game.rules.skills[skill].template?.效果;
    if (!effect || typeof effect === "function") continue;
    const entry = effect.确定神之眼属性;
    const resolve = typeof entry === "function" ? entry : entry?.执行;
    if (resolve) {
      const result = resolve(
        { ...readContext(game, seat, event, undefined, skill), 事件: event },
        { 目标: [], 牌: [], 行动点数: 0 },
      );
      if (result) return elementCodes[result.元素];
    }
  }
  return game.state.fighters[seat].element ?? game.character(seat).element;
}

export function modifiedDamageElement(
  game: Resolution,
  source: Seat,
  target: Seat,
  element?: string,
) {
  const event = {
    种类: "确定伤害元素",
    角色: characterId(game, source),
    目标: characterId(game, target),
  } as const;
  for (const skill of game.activeSkillIds(source)) {
    const modifier = readModifier(game, source, skill, event);
    if (modifier && "元素" in modifier) return elementCodes[modifier.元素];
    const effects = game.rules.skills[skill].template?.效果;
    if (!effects || typeof effects === "function") continue;
    const context = guardedEffectContext(game, source, event, skill, () => {
      throw new Error("确定伤害元素只允许读取上下文");
    });
    const result = eventEffect(effects, context);
    if (result && "元素" in result && result.元素)
      return elementCodes[result.元素];
  }
  return element;
}

function activation(game: Resolution, seat: Seat, id: string, event?: Event) {
  const template = game.rules.skills[id].template;
  const program = game.rules.skills[id].program;
  if (!template?.触发 && !program) return;
  const cost = game.rules.skills[id].pointCost;
  if (
    cost &&
    !(game.state.fighters[seat].points[cost] > 0) &&
    !game.rules.mode.grantsPointOnReveal?.(game, seat, id)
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
    (template?.类型 ?? program?.类型) === "限定技" &&
    game.state.activations?.some(
      (entry) => entry.seat === seat && entry.skill === id,
    )
  )
    return;
  const request = program
    ? activationFor(program, context)
    : template?.触发?.(context)
      ? (template.发动?.(context) ?? {})
      : undefined;
  if (!request) return;
  const ap = game.state.fighters[seat].ap;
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
        const condition = (typeof 目标 === "function" ? 目标(ap) : 目标) ?? {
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
  if (variants.length) return { template, variants };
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

export function skillOffers(game: Resolution, seat: Seat, id: string): Offer[] {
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

function activationLabel(
  game: Resolution,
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
  game: Resolution,
  seat: Seat,
  skill: string,
  方式: "使用" | "打出",
) {
  const template = game.rules.skills[skill].template;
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
  game: Resolution,
  materials: readonly Card[],
  as: string,
): Card {
  return {
    ...materials[0],
    kind: as,
    instanceId: `当作:${game.state.nextEvent}:${materials.map(cardId).join("+")}`,
  };
}

function conversionOffers(
  game: Resolution,
  seat: Seat,
  skill: string,
): Offer[] {
  if (game.state.phase !== "play" || !game.canUseCards(seat)) return [];
  return cardConversions(game, seat, skill, "使用").flatMap(
    ({ cards, count, as }, index) => {
      const card = convertedCard(game, cards.slice(0, count), as);
      const template = game.rules.cards[as]?.template;
      if (
        !template ||
        !("使用" in template) ||
        !template.使用 ||
        game.cost(seat, card) > game.state.fighters[seat].ap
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

export function ruleEffect(
  game: Resolution,
  seat: Seat,
  skill: string,
  event: Event,
  remote = false,
) {
  const modifier = readModifier(game, seat, skill, event, remote);
  if (modifier) return modifier;
  const effects = game.rules.skills[skill].template?.效果;
  if (!effects || typeof effects === "function") return;
  const handler = effects[event.种类];
  if (remote && (typeof handler !== "object" || !("范围" in handler))) return;
  const context = guardedEffectContext(game, seat, event, skill, () => {
    throw new Error("规则计算只允许读取上下文");
  });
  return eventEffect(effects, context);
}

const operationRequested = Symbol("effect operation requested");

function probeEffect(
  game: Resolution,
  seat: Seat,
  skill: string,
  event: Event,
  onMatch: () => void,
) {
  const template = game.rules.skills[skill].template;
  if (!template?.效果) return;
  const effect = template.效果;
  game.schedule(() => {
    const finish = (error: unknown) => {
      if (error !== operationRequested) throw error;
      onMatch();
    };
    try {
      const context = guardedEffectContext(game, seat, event, skill, () => {
        throw operationRequested;
      });
      const pending =
        typeof effect === "function"
          ? effect(context, { 目标: [], 牌: [], 行动点数: 0 })
          : eventEffect(effect, context);
      if (pending instanceof Promise)
        return pending.then((result) => {
          if (result) onMatch();
        }, finish);
      if (
        pending &&
        ("本回合禁止" in pending ||
          "元素" in pending ||
          "伤害增加" in pending ||
          "禁止响应" in pending)
      )
        onMatch();
    } catch (error) {
      finish(error);
    }
  });
}

function prepareSkill(game: Resolution, seat: Seat, id: string) {
  game.rules.mode.revealSkill?.(game, seat, id);
  return !game.state.result;
}

function responseAt(game: Resolution, seat: Seat, id: string, event: Event) {
  const rule = game.rules.skills[id];
  const template = rule.program ?? rule.template;
  if (!template || !("响应" in template)) return;
  const self = characterId(game, seat);
  return template.响应?.find(({ 时机, 本回合已发动 }) => {
    if (
      本回合已发动 &&
      !game.state.activations?.some(
        (a) => a.seat === seat && a.skill === id && a.turn === game.turnNumber,
      )
    )
      return false;
    if (时机 === "任意角色指定攻击目标后")
      return event.种类 === "指定攻击牌目标后";
    if (时机 === "任意角色进入开始阶段")
      return event.种类 === "进入阶段" && event.阶段 === "开始阶段";
    if (时机 === "其他角色使用手牌后")
      return event.种类 === "使用手牌后" && event.角色 !== self;
    if (时机 === "攻击牌指定目标后")
      return event.种类 === "指定攻击牌目标后" && event.来源 === self;
    if (!("角色" in event)) return false;
    if (typeof 时机 === "object" && 时机.事件 === "失去积分")
      return (
        event.种类 === "失去积分" &&
        event.角色 === self &&
        event.名称 === 时机.名称 &&
        game.state.activations?.some(
          (a) => a.seat === seat && a.skill === 时机.曾发动,
        )
      );
    if (时机 === "使用攻击牌后")
      return (
        event.种类 === "使用手牌后" &&
        event.角色 === self &&
        readContext(game, seat, event).获取卡牌信息(event.卡牌).子类型 ===
          "攻击牌"
      );
    if (时机 === "其他角色进入结束阶段")
      return (
        event.种类 === "进入阶段" &&
        event.阶段 === "结束阶段" &&
        event.角色 !== self
      );
    if (typeof 时机 === "object" && 时机.事件 === "牌移动后") {
      if (
        event.种类 !== "牌移动后" ||
        event.区域 !== "角色牌上方" ||
        event.名称 !== 时机.名称
      )
        return false;
      if (时机.范围 === "自己") return event.角色 === self;
      const c = readContext(game, seat, event);
      return event.牌.some((id) => c.获取卡牌信息(id).放置者 === self);
    }
    if (event.角色 !== self) return false;
    if (typeof 时机 !== "string")
      return (
        (event.种类 === "附着元素前" || event.种类 === "伤害结算前") &&
        event.种类 === 时机.事件 &&
        event.元素 === 时机.元素
      );
    switch (时机) {
      case "装备后":
      case "失去装备":
        return event.种类 === 时机;
      case "进入开始阶段":
        return listens(时机, event);
      case "受到有来源伤害前":
        return event.种类 === "伤害结算前" && !!event.来源;
      default:
        return 时机 satisfies never;
    }
  });
}
function automaticResponse(
  game: Resolution,
  seat: Seat,
  id: string,
  event?: Event,
) {
  if (!event) return;
  const rule = responseAt(game, seat, id, event);
  if (!rule) return;
  if (rule.来源在攻击范围内) {
    const c = readContext(game, seat, event, undefined, id);
    if (
      event.种类 !== "伤害结算前" ||
      !event.来源 ||
      !c.检查攻击范围(c.自己, event.来源)
    )
      return;
  }
  const locals: Local[] = [];
  if (event.种类 === "失去积分")
    locals.push({ kind: "number", name: "失去数量", value: event.数量 });
  if (
    typeof rule.时机 === "object" &&
    rule.时机.事件 === "牌移动后" &&
    event.种类 === "牌移动后"
  ) {
    const cards = scoped(game, {
      持有者: event.角色,
      名称: rule.时机.名称,
      区域列表: ["角色牌上方"],
    });
    const group = 花色
      .map((s) => cards.filter((c) => c.suit === suitCodes[s]))
      .find((g) => g.length >= 2);
    if (!group) return;
    const selected =
      rule.时机.同花色时取 === "首对" ? group.slice(0, 2) : cards;
    locals.push(
      { kind: "cards", name: "区域牌", value: selected.map(cardId) },
      { kind: "character", name: "持有者", value: event.角色 },
    );
  }
  if (rule.有牌) {
    const { 持有者, 名称, 自己放置 } = rule.有牌;
    const owner =
      持有者 === "事件角色"
        ? event.种类 === "指定攻击牌目标后"
          ? event.来源
          : "角色" in event
            ? event.角色
            : undefined
        : 持有者 === "自己"
          ? characterId(game, seat)
          : 持有者 === "阶段角色" && event.种类 === "进入阶段"
            ? event.角色
            : 持有者 === "伤害来源" && event.种类 === "伤害结算前"
              ? event.来源
              : undefined;
    if (!owner) return;
    let cards = scoped(game, {
      持有者: owner,
      名称,
      区域列表: ["角色牌上方"],
    }).filter((c) => !自己放置 || c.placedBy === seat);
    if (rule.有牌.同类型 && event.种类 === "使用手牌后") {
      const ctx = readContext(game, seat, event);
      const type = ctx.获取卡牌信息(event.卡牌).类型;
      cards = cards.filter((c) => ctx.获取卡牌信息(cardId(c)).类型 === type);
    }
    if (持有者 === "事件角色")
      locals.push({ kind: "character", name: "持有者", value: owner });
    if (rule.有牌.距离一的其他角色) {
      const ctx = readContext(game, seat, event);
      locals.push({
        kind: "characters",
        name: "邻近角色",
        value: ctx.存活角色.filter(
          (t) => t !== owner && ctx.查询距离(owner, t) === 1,
        ),
      });
    }
    if (!cards.length) return;
    locals.push({ kind: "cards", name: "区域牌", value: cards.map(cardId) });
  }
  return { 效果: rule.效果, locals };
}
function startSkillRun(
  game: Resolution,
  run: Omit<DslRun, "kind" | "period" | "history">,
) {
  game.log(
    {
      kind: "skillActivated",
      character: game.characterId(run.seat),
      skill: run.skill,
    },
    [run.seat, ...run.targets],
  );
  const response = automaticResponse(game, run.seat, run.skill, run.event);
  if (response)
    return advanceProgram(game, {
      kind: "resolving",
      program: run.skill,
      self: characterId(game, run.seat),
      locals: response.locals,
      ...(run.event?.种类 === "指定攻击牌目标后"
        ? { attackCard: run.event.卡牌 }
        : {}),
      ...(run.event?.种类 === "伤害结算前" ? { source: run.event.来源 } : {}),
      remaining: [response.效果],
    });
  const program = game.rules.skills[run.skill].program;
  if (program) {
    if (!run.activation) throw new Error("程序缺少发动结果");
    return launch(
      game,
      program,
      run.seat,
      run.targets,
      run.activation,
      run.event,
    );
  }
  runDslSkill(game, {
    ...run,
    kind: "dslRun",
    period: {
      phase: game.phaseId,
      turn: game.turnNumber,
      round: game.state.round,
    },
    history: [],
  });
}

export function runCardEffect(
  game: Resolution,
  seat: Seat,
  card: Card,
  targets: Seat[],
  event?: Event,
  打出?: boolean,
) {
  const template = game.rules.cards[card.kind].template;
  if (template && "费用" in template) {
    const effect = (打出 ? template.打出 : template.使用)?.效果;
    if (effect) applyCard(game, seat, effect, { card, targets, event });
  }
}

export function activateSkill(
  game: Resolution,
  seat: Seat,
  id: string,
  selected: number[],
  event?: Event,
  chosen?: Seat[],
  count?: number,
) {
  const template = game.rules.skills[id].template;
  const program = game.rules.skills[id].program;
  if (
    (template && "响应" in template && template.响应) ||
    program?.类型 === "锁定技"
  ) {
    if (
      !event ||
      !(program
        ? activationFor(program, readContext(game, seat, event, undefined, id))
        : automaticResponse(game, seat, id, event)) ||
      !prepareSkill(game, seat, id)
    )
      return;
    game.state.stack.push({
      kind: "completeSkill",
      seat,
      skill: id,
      period: {
        phase: game.phaseId,
        turn: game.turnNumber,
        round: game.state.round,
      },
    });
    startSkillRun(game, {
      skill: id,
      seat,
      event,
      targets: [],
      selected: [],
      activation: { 牌: [], 行动点数: 0 },
    });
    return;
  }
  if (template && !template.触发) {
    if (event && prepareSkill(game, seat, id)) {
      startSkillRun(game, {
        skill: id,
        seat,
        event,
        selected: [],
        targets: [],
      });
    }
    return;
  }
  const available = activation(game, seat, id, event);
  if (!available) return;
  const pointCost = game.rules.skills[id].pointCost;
  const matching = available.variants.find(
    (variant) =>
      (count === undefined ? !variant.chooseAP : variant.ap === count) &&
      (!chosen ||
        (variant.targets.length === chosen.length &&
          variant.targets.every(
            (target, index) => target === chosen[index],
          ))) &&
      variant.quantity === selected.length &&
      selected.every((id) => variant.cards.some((card) => card.id === id)),
  );
  if (!matching || new Set(selected).size !== selected.length) return;
  const amount = matching.ap;
  if (!prepareSkill(game, seat, id)) return;
  if (pointCost && !game.spendPoints(seat, pointCost, 1)) return;
  const cards = selected.flatMap((id) =>
    matching.cards.filter((card) => card.id === id).map(cardId),
  );
  pay(
    game,
    seat,
    ...(matching.payment?.去向 === "弃牌堆"
      ? [{ 种类: "弃置牌", 牌: cards } as const]
      : []),
    { 种类: "减少行动点数", 角色: characterId(game, seat), 点数: amount },
  );
  game.recordActivation(seat, id, undefined, cards);
  startSkillRun(game, {
    seat,
    skill: id,
    event,
    selected,
    targets: chosen ?? matching.targets,
    count,
    recorded: true,
    activation: {
      牌: cards,
      行动点数: amount,
    },
  });
}

export function runDslSkill(game: Resolution, run: DslRun) {
  game.schedule(() => executeSkill(game, run));
}

function executeSkill(game: Resolution, run: DslRun) {
  const { seat, skill, event, selected, targets } = run;
  const effect = game.rules.skills[skill].template?.效果;
  if (!effect) return;
  const completed = () => {
    if (!run.recorded && !run.automatic && !run.declined && !game.state.result)
      game.recordActivation(seat, skill, run.period);
  };
  const journal = new Journal(run);
  const failed = (reason: unknown) => {
    if (!journal.interrupted(reason)) throw reason;
  };
  try {
    const context = effectContext(game, seat, {
      event,
      skill,
      selected,
      targets,
      journal,
    });
    const activation = {
      ...(run.activation ?? { 牌: [], 行动点数: run.count ?? 0 }),
      目标: targets.map((target) => characterId(game, target)),
    };
    const pending =
      typeof effect === "function"
        ? effect(context, activation)
        : eventEffect(effect, context, activation);
    const apply = (response: Awaited<EffectResult>) => {
      journal.finish();
      if (response && "本回合禁止" in response && response.本回合禁止) {
        game.state.restrictions ??= [];
        game.state.restrictions.push(...response.本回合禁止);
      }
      if (response && "免费用牌" in response && response.免费用牌) {
        const { 角色, 张数 } = response.免费用牌;
        const target = seatOf(game, 角色);
        game.state.freeCards ??= {};
        game.state.freeCards[target] =
          (game.state.freeCards[target] ?? 0) + 张数;
      }
      if (response && "攻击范围增加" in response && response.攻击范围增加) {
        const { 角色, 数量 } = response.攻击范围增加;
        const target = seatOf(game, 角色);
        game.state.extraRanges ??= {};
        game.state.extraRanges[target] =
          (game.state.extraRanges[target] ?? 0) + 数量;
      }
      if (response && event?.种类 === "指定攻击牌目标后") {
        const attack = [...game.state.stack]
          .reverse()
          .find(
            (frame) =>
              frame.kind === "attackResponse" &&
              frame.hit.card &&
              cardId(frame.hit.card) === event.卡牌,
          );
        if (attack?.kind === "attackResponse") {
          if ("伤害增加" in response && response.伤害增加 !== undefined)
            attack.hit.amount += response.伤害增加;
          if ("元素" in response && response.元素)
            attack.hit.element = elementCodes[response.元素];
          if ("禁止响应" in response && response.禁止响应)
            attack.hit.blockedResponses = [
              ...(attack.hit.blockedResponses ?? []),
              ...response.禁止响应,
            ];
        }
      }
      completed();
    };
    if (pending instanceof Promise) return pending.then(apply, failed);
    apply(pending);
  } catch (error) {
    failed(error);
  }
}

export function queueSkillTriggers(
  game: Resolution,
  event: Event,
  seats: readonly Seat[],
) {
  // 同一批帧共享入栈前的深度，JSON 往返后仍能识别批次。
  const batch = game.state.stack.length;
  const matching = seats.flatMap((seat) =>
    game.skillIds(seat).flatMap((skill) => {
      const template = game.rules.skills[skill].template;
      const program = game.rules.skills[skill].program;
      if (program)
        return listens(program.时机, event) ||
          responseAt(game, seat, skill, event)
          ? [{ kind: "skillTrigger" as const, batch, seat, skill, event }]
          : [];
      if (responseAt(game, seat, skill, event))
        return [{ kind: "skillTrigger" as const, batch, seat, skill, event }];
      if (!template?.效果) return [];
      if (typeof template.效果 !== "function" && !template.效果[event.种类])
        return [];
      return [{ kind: "skillTrigger" as const, batch, seat, skill, event }];
    }),
  );
  const mandatory = matching.filter((frame) =>
    isLocked(game.rules.skills[frame.skill]),
  );
  const optional = matching.filter(
    (frame) => !isLocked(game.rules.skills[frame.skill]),
  );
  game.state.stack.push(...optional.reverse(), ...mandatory.reverse());
}

// Only declarative triggers can be queried synchronously without running effects.
export function collectSkillChoices(
  game: Resolution,
  first: Extract<Frame, { kind: "skillTrigger" }>,
) {
  const { state } = game;
  const initial = state.decision;
  if (initial?.handler.kind !== "dslSkill" || !initial.activationSkill) return;
  const eligible = (skill: string) => {
    if (game.rules.skills[skill].program)
      return (
        !isLocked(game.rules.skills[skill]) &&
        !responseAt(game, first.seat, skill, first.event)
      );
    const template = game.rules.skills[skill].template;
    const effect = template?.效果;
    const entry =
      typeof effect === "object" ? effect[first.event.种类] : undefined;
    return (
      template?.触发 && !(entry && typeof entry === "object" && "自动" in entry)
    );
  };
  if (!eligible(first.skill)) return;
  const choices: Decision[] = [initial];
  const pending = [first];
  for (let index = state.stack.length - 1; index >= 0; index--) {
    const next = state.stack[index];
    if (
      next?.kind !== "skillTrigger" ||
      next.seat !== first.seat ||
      first.batch === undefined ||
      next.batch !== first.batch ||
      !eligible(next.skill)
    )
      break;
    pending.push(next);
    delete state.decision;
    triggerSkill(game, next.seat, next.skill, initial.handler.event);
    const decision = game.state.decision;
    if (decision) choices.push(decision);
  }
  if (choices.length === 1) {
    state.decision = initial;
    return;
  }
  state.stack.splice(state.stack.length - pending.length + 1);
  state.decision = {
    seat: first.seat,
    title: initial.title,
    activationSkill: initial.activationSkill,
    handler: { kind: "skillChoices", choices, pending },
    options: withPass(
      choices.flatMap((choice, index) =>
        choice.options
          .filter((option) => option.id !== pass.id)
          .map((option) => ({
            ...option,
            activationSkill: choice.activationSkill,
            id: `${index}-${option.id}`,
          })),
      ),
    ),
  };
}

export function triggerSkill(
  game: Resolution,
  seat: Seat,
  id: string,
  event: Event,
) {
  const template = game.rules.skills[id].template;
  if (
    (!template && !game.rules.skills[id].program) ||
    game.state.fighters[seat].dead ||
    (!isLocked(game.rules.skills[id]) &&
      (!game.canUseSkills(seat) || game.skillRestricted(seat, id))) ||
    (event.种类 !== "失去装备" && !game.skillIds(seat).includes(id))
  )
    return;
  if (
    event.种类 === "伤害结算前" &&
    !game.state.stack.some(
      (frame) =>
        frame.kind === "defend" &&
        characterId(game, frame.hit.target) === event.角色,
    )
  )
    return;
  if (
    event.种类 === "附着元素前" &&
    !game.state.stack.some(
      (frame) =>
        frame.kind === "applyAttachment" &&
        characterId(game, frame.hit.target) === event.角色,
    )
  )
    return;
  if (
    game.rules.skills[id].program &&
    automaticResponse(game, seat, id, event)
  ) {
    startSkillRun(game, {
      seat,
      skill: id,
      event,
      targets: [],
      selected: [],
      automatic: true,
    });
    return;
  }
  const rules = template?.效果;
  const entry =
    rules && typeof rules === "object" ? rules[event.种类] : undefined;
  if (entry && typeof entry === "object" && "自动" in entry) {
    probeEffect(game, seat, id, event, () => {
      startSkillRun(game, {
        seat,
        skill: id,
        event,
        targets: [],
        selected: [],
        automatic: true,
      });
    });
    return;
  }
  const program = game.rules.skills[id].program;
  if ((template && !template.触发) || program?.类型 === "锁定技") {
    const trigger = () => {
      if (
        isLocked(game.rules.skills[id]) &&
        (game.rules.mode.mandatorySkill?.(game, seat, id) ?? true)
      ) {
        activateSkill(game, seat, id, [], event);
      } else {
        const label = { kind: "skill", skill: id } as const;
        game.state.decision = {
          seat,
          title: label,
          activationSkill: id,
          options: [{ id: "activate", label }, pass],
          handler: { kind: "dslSkill", skill: id, event, targets: [] },
        };
      }
    };
    if (program) {
      if (activationFor(program, readContext(game, seat, event, undefined, id)))
        trigger();
    } else if (template && "响应" in template && template.响应) {
      if (automaticResponse(game, seat, id, event)) trigger();
    } else probeEffect(game, seat, id, event, trigger);
    return;
  }
  const available = activation(game, seat, id, event);
  if (!available) return;
  const label = { kind: "skill", skill: id } as const;
  const replacement =
    event.种类 === "判定结果生效前" &&
    available.variants.length === 1 &&
    available.variants[0].quantity === 1 &&
    !available.variants[0].payment?.去向 &&
    !available.variants[0].chooseAP;
  const options = replacement
    ? available.variants[0].cards.map((card) => ({
        id: `card-${card.id}`,
        label: { kind: "card", face: card } as const,
        responseCard: card.id,
      }))
    : available.variants.map((variant, index) => ({
        apChoice: variant.chooseAP ? variant.ap : undefined,
        id: variant.chooseAP
          ? `ap-${variant.ap}-${index}`
          : index === 0
            ? "activate"
            : `activate-${index}`,
        label: activationLabel(game, id, variant),
        targets:
          variant.chooseTargets || variant.targets.length === 1
            ? variant.targets
            : undefined,
        selection: variant.quantity
          ? selectCards(variant.cards, variant.quantity)
          : undefined,
      }));
  const targetOptions = replacement
    ? undefined
    : Object.fromEntries(
        options.map((option, index) => [
          option.id,
          available.variants[index].targets,
        ]),
      );
  const selecting = replacement
    ? []
    : [
        ...new Map(
          available.variants.flatMap(({ cards }) =>
            cards.map((card) => [card.id, card] as const),
          ),
        ).values(),
      ];
  const preview = selecting.some(
    (card) =>
      !game.state.fighters[seat].hand.some((face) => face.id === card.id),
  )
    ? selecting.map((card) =>
        card.faceDown && card.placedBy !== seat
          ? { id: card.id, kind: "", suit: "", rank: 0, faceDown: true }
          : card,
      )
    : undefined;
  game.state.decision = {
    seat,
    title: replacement ? { kind: "replaceJudgmentPrompt", skill: id } : label,
    activationSkill: id,
    options: withPass(options),
    preview,
    handler: {
      kind: "dslSkill",
      skill: id,
      event,
      targets: available.variants[0].targets,
      targetOptions,
    },
  };
}
