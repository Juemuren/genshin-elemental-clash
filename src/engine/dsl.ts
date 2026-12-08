import {
  type CardTemplate,
  type Context,
  type EffectContext,
  type Event,
  type Payment,
  type PhaseName,
  type Scope,
  type Target,
  type Zone,
  点数,
} from "../../data/dsl";
import { elementCodes, elementName, suitCodes } from "../../data/encoding";
import type { Resolution } from "./core";
import { interactiveOperations } from "./dsl-operations";
import { isAttack } from "./rules";
import type { Card, DslRun, Hit, Phase, Seat } from "./types";

export const phases: Record<Phase, PhaseName> = {
  prepare: "准备阶段",
  start: "开始阶段",
  judgment: "判定阶段",
  draw: "摸牌阶段",
  play: "出牌阶段",
  discard: "弃牌阶段",
  end: "结束阶段",
};
const actionEvent: Event = { 种类: "选择行动" };
export const cardId = (card: Card) => card.instanceId ?? String(card.id);
export const characterId = (game: Resolution, seat: Seat) =>
  game.state.fighters[seat].instanceId ?? String(seat);

export function seatOf(game: Resolution, id: string) {
  const seat = game.seatsFrom().find((seat) => characterId(game, seat) === id);
  if (seat === undefined) throw new Error(`未知角色实例：${id}`);
  return seat;
}

function zone(game: Resolution, name: Zone, seat?: Seat, pile = "角色上方") {
  switch (name) {
    case "牌堆":
      return game.state.deck;
    case "弃牌堆":
      return game.state.discard;
  }
  if (seat === undefined) throw new Error(`牌区缺少角色：${name}`);
  const fighter = game.state.fighters[seat];
  if (name === "手牌区") return fighter.hand;
  const key = name === "角色上方" ? pile : name;
  fighter.piles[key] ??= [];
  return fighter.piles[key];
}

export function locations(game: Resolution) {
  return [
    { name: "牌堆", cards: game.state.deck },
    { name: "弃牌堆", cards: game.state.discard },
    ...game
      .seatsFrom()
      .flatMap((seat) => [
        { seat, name: "手牌区", cards: game.state.fighters[seat].hand },
        ...Object.entries(game.state.fighters[seat].piles).map(
          ([name, cards]) => ({ seat, name, cards }),
        ),
      ]),
  ];
}

function locate(game: Resolution, id: string) {
  return locations(game).find(({ cards }) =>
    cards.some((card) => cardId(card) === id),
  );
}
export function scoped(game: Resolution, scope: Scope) {
  const seat = seatOf(game, scope.持有者);
  return locations(game).flatMap((entry) => {
    const name =
      entry.name === "手牌区" ||
      entry.name === "装备区" ||
      entry.name === "判定区"
        ? entry.name
        : "角色上方";
    return "seat" in entry &&
      entry.seat === seat &&
      scope.区域列表.includes(name) &&
      (scope.名称 === undefined || entry.name === scope.名称)
      ? entry.cards
      : [];
  });
}

export function readContext(
  game: Resolution,
  seat: Seat,
  event: Event = actionEvent,
  card?: Card,
  skill?: string,
): Context {
  const { state } = game;
  const self = characterId(game, seat);
  return {
    自己: characterId(game, seat),
    当前卡牌: card && cardId(card),
    当前技能: skill,
    当前角色: characterId(game, state.turn),
    当前阶段: { 名称: phases[state.phase], 标识: game.phaseId },
    当前回合: game.turnNumber,
    当前轮: state.round,
    事件: event,
    查询牌数: (范围) =>
      "持有者" in 范围
        ? scoped(game, 范围).length
        : locations(game)
            .filter(
              (entry) =>
                !("seat" in entry) &&
                范围.区域列表.some((区域) => 区域 === entry.name),
            )
            .reduce((数量, { cards }) => 数量 + cards.length, 0),
    查询牌: (范围) => scoped(game, 范围).map(cardId),
    检查打出权限: (id) => game.canUseCards(seatOf(game, id)),
    存活角色: game
      .seatsFrom()
      .filter((target) => !state.fighters[target].dead)
      .map((target) => characterId(game, target)),
    检查存活状态: (id) => !state.fighters[seatOf(game, id)].dead,
    查询距离: (from, to) =>
      game.distance(
        seatOf(game, from),
        seatOf(game, to),
        from === self ? card : undefined,
      ),
    检查攻击范围: (from, to) =>
      game.distance(
        seatOf(game, from),
        seatOf(game, to),
        from === self ? card : undefined,
      ) <= game.range(seatOf(game, from)),
    查询技能发动次数: (who, skill, period) =>
      (state.activations ?? []).filter(
        (entry) =>
          entry.seat === seatOf(game, who) &&
          entry.skill === skill &&
          ("阶段" in period
            ? entry.phase === period.阶段
            : "回合" in period
              ? entry.turn === period.回合
              : entry.round === period.轮),
      ).length,
    获取卡牌信息: (id) => {
      const face =
        card && cardId(card) === id
          ? card
          : state.previous && cardId(state.previous) === id
            ? state.previous
            : locate(game, id)?.cards.find((card) => cardId(card) === id);
      const suit = (Object.keys(suitCodes) as (keyof typeof suitCodes)[]).find(
        (suit) => suitCodes[suit] === face?.suit,
      );
      const rank = face && 点数[face.rank - 1];
      if (!rank || !suit) throw new Error(`未知卡牌实例：${id}`);
      return {
        花色: suit,
        点数: rank,
        颜色: suit === "红桃" || suit === "方片" ? "红色" : "黑色",
      };
    },
    获取角色信息: (id) => {
      const target = seatOf(game, id);
      const fighter = state.fighters[target];
      return {
        名称: game.character(target).template?.名称 ?? fighter.character,
        生命点数: fighter.hp,
        生命点数上限: game.character(target).hp,
        行动点数: fighter.ap,
        神之眼属性: elementName(
          fighter.element ?? game.character(target).element,
        ),
      };
    },
  };
}

export function targetsFor(game: Resolution, condition: Target) {
  if (
    !Number.isSafeInteger(condition.至少) ||
    !Number.isSafeInteger(condition.至多) ||
    condition.至少 < 0 ||
    condition.至多 < condition.至少
  )
    throw new Error("无效的目标数量");
  return game
    .seatsFrom()
    .filter(
      (seat) =>
        !game.state.fighters[seat].dead &&
        condition.候选.includes(characterId(game, seat)),
    );
}

export function targetSets(candidates: readonly Seat[], maximum: number) {
  const sets: Seat[][] = [[]];
  for (const target of candidates) {
    sets.push(
      ...sets
        .filter((set) => set.length < maximum)
        .map((set) => [...set, target]),
    );
  }
  return sets;
}

type PlayableCard = Extract<CardTemplate, { 费用: number | "x" }>;
export function cardAction<T extends "使用" | "打出">(
  game: Resolution,
  seat: Seat,
  card: Card,
  type: T,
  event: Event = actionEvent,
): PlayableCard[T] {
  const template = game.rules.cards[card.kind].template;
  if (!template || !("费用" in template)) return undefined;
  const action = template[type];
  return action?.触发(readContext(game, seat, event, card))
    ? action
    : undefined;
}

export function pay(game: Resolution, seat: Seat, ...payments: Payment[]) {
  const cards = payments.flatMap((payment) =>
    payment.种类 === "弃置牌" ? payment.牌 : [],
  );
  const locationsByCard = cards.map((id) => locate(game, id));
  const ap = new Map<Seat, number>();
  for (const payment of payments) {
    if (payment.种类 !== "减少行动点数") continue;
    if (!Number.isSafeInteger(payment.点数) || payment.点数 < 0)
      throw new Error("无效的 AP 代价");
    const payer = seatOf(game, payment.角色);
    ap.set(payer, (ap.get(payer) ?? 0) + payment.点数);
  }
  if (
    new Set(cards).size !== cards.length ||
    locationsByCard.some(
      (location) =>
        !location || !("seat" in location) || location.seat !== seat,
    ) ||
    [...ap].some(([payer, amount]) => {
      const fighter = game.state.fighters[payer];
      return fighter.dead || fighter.ap < amount;
    })
  )
    throw new Error("无法支付效果代价");
  for (const [index, id] of cards.entries()) {
    const source = locationsByCard[index]?.cards;
    if (!source) continue;
    game.state.discard.push(
      ...source.splice(
        source.findIndex((card) => cardId(card) === id),
        1,
      ),
    );
  }
  for (const [payer, amount] of ap) game.state.fighters[payer].ap -= amount;
}

export function guardedEffectContext(
  game: Resolution,
  seat: Seat,
  event: Event,
  skill: string,
  operations: Partial<EffectContext>,
  unavailable: () => never,
): EffectContext {
  const context = {
    ...readContext(game, seat, event, undefined, skill),
    ...operations,
  };
  return new Proxy(context, {
    get(target, property, receiver) {
      return Reflect.has(target, property)
        ? Reflect.get(target, property, receiver)
        : unavailable;
    },
  }) as EffectContext;
}

export function effectContext(
  game: Resolution,
  seat: Seat,
  options: {
    event?: Event;
    card?: Card;
    skill?: string;
    targets?: readonly Seat[];
    selected?: readonly number[];
    run?: DslRun;
    hit?: Hit;
    cancel?: () => void;
  } = {},
): EffectContext {
  const { state } = game;
  const context = readContext(
    game,
    seat,
    options.event,
    options.card,
    options.skill,
  );
  const fighter = (id: string) => state.fighters[seatOf(game, id)];
  const discard = (ids: readonly string[]) => {
    let count = 0;
    for (const id of new Set(ids)) {
      const location = locate(game, id);
      if (!location || !("seat" in location)) continue;
      const [card] = location.cards.splice(
        location.cards.findIndex((card) => cardId(card) === id),
        1,
      );
      state.discard.push(card);
      count++;
    }
    return count;
  };
  const operations = interactiveOperations(
    game,
    seat,
    options.run,
    (...payments) => pay(game, seat, ...payments),
  );
  const once = (operation: () => void) => {
    operations.checkpoint(() => {
      operation();
      return null;
    });
  };
  const select: EffectContext["选取牌"] = async ({
    选择者,
    范围,
    数量,
    可放弃,
    要求,
  }) => {
    const preview = "牌堆顶" in 范围;
    const candidates = preview
      ? operations.观看牌堆顶(范围.牌堆顶)
      : operations.checkpoint(() => scoped(game, 范围).map(cardId));
    if (candidates.length < 数量 || !数量) return [];
    const eligible =
      options.selected && !options.run
        ? candidates.filter((id) => {
            const card = locate(game, id)?.cards.find(
              (card) => cardId(card) === id,
            );
            return card && options.selected?.includes(card.id);
          })
        : candidates;
    const groups =
      要求 === "同花色"
        ? Object.values(suitCodes).map((suit) => ({
            suit,
            cards: eligible.filter(
              (id) =>
                operations.checkpoint(
                  () => suitCodes[context.获取卡牌信息(id).花色],
                ) === suit,
            ),
          }))
        : [{ suit: undefined, cards: eligible }];
    const choices = groups.filter(({ cards }) => cards.length >= 数量);
    if (!choices.length) return [];
    if (!options.run) return choices[0].cards.slice(0, 数量);
    const skill = options.run.skill;
    return operations.决定({
      选择者,
      可放弃,
      预览: preview ? candidates : undefined,
      提示: preview
        ? { kind: "selectDeckCards", skill, count: 数量 }
        : 要求 === "同花色" && context.事件.种类 === "伤害结算前"
          ? {
              kind: "matchingSuitDefensePrompt",
              skill,
              required: 数量,
              amount: context.事件.点数,
            }
          : { kind: "confirmDiscard" },
      选项: choices.map(({ suit, cards }) => ({
        标识: suit ?? "confirm",
        标签: suit
          ? { kind: "skillSuitOption", skill, suit }
          : preview
            ? { kind: "confirmOrder" }
            : undefined,
        候选牌: cards,
        张数: 数量,
      })),
    }).牌;
  };
  return {
    ...context,
    修改数值: () => {
      throw new Error("当前事件没有待修正的数值");
    },
    禁止操作: () => {
      throw new Error("当前事件没有待检查的操作");
    },
    抵消伤害: operations.抵消伤害,
    取消附着: operations.取消附着,
    修改判定结果: operations.修改判定结果,
    整理牌堆: async (张数) => {
      const skill = options.skill;
      if (!skill) throw new Error("整理牌堆需要当前技能");
      const preview = operations.观看牌堆顶(张数);
      if (!preview.length) return;
      const selection = { 候选牌: preview, 张数: preview.length };
      const { 选项, 牌 } = operations.决定({
        提示: { kind: "deckOrderPrompt", skill },
        预览: preview,
        可放弃: true,
        选项: Array.from({ length: preview.length + 1 }, (_, top) => ({
          标识: String(top),
          标签: { kind: "deckSplit", top, bottom: preview.length - top },
          ...selection,
        })),
      });
      if (选项 === "pass") return;
      const top = Number(选项);
      operations.整理牌堆({ 置顶: 牌.slice(0, top), 置底: 牌.slice(top) });
      operations.记录({
        kind: "skillActivated",
        skill,
        character: game.characterId(seat),
      });
    },
    查询牌: (范围) => operations.checkpoint(() => [...context.查询牌(范围)]),
    查询牌数: (范围) => operations.checkpoint(() => context.查询牌数(范围)),
    获取卡牌信息: (id) => operations.checkpoint(() => context.获取卡牌信息(id)),
    获取角色信息: (id) => operations.checkpoint(() => context.获取角色信息(id)),
    查询距离: (from, to) =>
      operations.checkpoint(() => context.查询距离(from, to)),
    亮出牌堆顶: () => {
      const [face] = game.take(1);
      if (!face) return;
      state.discard.push(face);
      return cardId(face);
    },
    结算角色阵亡: (who) => game.die(seatOf(game, who)),
    交换装备: (first, second) => {
      const firstSeat = seatOf(game, first);
      const secondSeat = seatOf(game, second);
      const from = zone(game, "装备区", firstSeat);
      const to = zone(game, "装备区", secondSeat);
      const difference = Math.abs(from.length - to.length);
      if (firstSeat !== secondSeat) {
        const firstCards = from.splice(0);
        const secondCards = to.splice(0);
        for (const card of firstCards) {
          if (game.canEquip(secondSeat)) game.equip(secondSeat, card);
          else state.discard.push(card);
        }
        for (const card of secondCards) {
          if (game.canEquip(firstSeat)) game.equip(firstSeat, card);
          else state.discard.push(card);
        }
      }
      if (options.skill && !from.length && !to.length)
        game.log({ kind: "emptyEquipmentSwap", skill: options.skill });
      return difference;
    },
    支付代价: async (...payments) => operations.支付(...payments),
    遍历目标: async (
      condition: Target | ((target: string) => void | Promise<void>),
      callback?: (target: string) => void | Promise<void>,
    ) => {
      const run = typeof condition === "function" ? condition : callback;
      if (!run) return;
      let targets = options.targets ?? [];
      if (typeof condition !== "function") {
        const candidates = operations.checkpoint(() =>
          targetsFor(game, condition),
        );
        if (candidates.length < condition.至少) return;
        targets = candidates.slice(0, condition.至多);
        if (
          options.run &&
          targets.length &&
          candidates.length > condition.至少
        ) {
          const sets = targetSets(candidates, condition.至多).filter(
            (set) => set.length && set.length >= condition.至少,
          );
          const { 选项 } = operations.决定({
            提示: { kind: "chooseSkillTarget", skill: options.run.skill },
            可放弃: condition.至少 === 0,
            选项: sets.map((set, index) => ({
              标识: String(index),
              标签: {
                kind: "targetOption",
                characters: set.map((target) => game.characterId(target)),
              },
            })),
          });
          targets = sets[Number(选项)] ?? [];
        }
      }
      const ordered = game.seatsFrom(seat);
      for (const target of ordered) {
        if (
          targets.includes(target) &&
          !state.fighters[target].dead &&
          !state.result
        ) {
          await run(characterId(game, target));
        }
      }
    },
    造成伤害: async ({ 来源, 目标, 元素, 点数 }) => {
      if (options.run) {
        operations.结算伤害({ 来源, 目标, 元素, 点数 });
        return;
      }
      const hit = {
        source: 来源 === undefined ? undefined : seatOf(game, 来源),
        target: seatOf(game, 目标),
        element: 元素 === undefined ? undefined : elementCodes[元素],
        amount: 点数,
      };
      if (options.card && isAttack(game.rules.cards[options.card.kind]))
        game.attack(hit);
      else game.damage(hit);
    },
    增加生命点数: async (who, amount) => {
      operations.checkpoint(() => {
        game.heal(seatOf(game, who), amount);
        return null;
      });
    },
    减少生命点数: async (who, amount) =>
      once(() => {
        fighter(who).hp -= amount;
        state.stack.push({ kind: "dying", seat: seatOf(game, who) });
      }),
    增加行动点数: async (who, amount) =>
      once(() => game.restoreAP(seatOf(game, who), amount)),
    减少行动点数: async (who, amount) =>
      once(() => {
        fighter(who).ap = Math.max(0, fighter(who).ap - amount);
      }),
    增加护盾点数: async (who, amount) =>
      once(() => {
        fighter(who).sp += amount;
      }),
    减少护盾点数: async (who, amount) =>
      once(() => {
        fighter(who).sp = Math.max(0, fighter(who).sp - amount);
      }),
    附着元素: async (who, element) =>
      once(() => {
        state.stack.push({
          kind: "attach",
          target: seatOf(game, who),
          element: elementCodes[element],
        });
      }),
    褪去元素: async (who, element) =>
      once(() => {
        if (fighter(who).aura === elementCodes[element])
          delete fighter(who).aura;
      }),
    进入状态: async (who, status) =>
      once(() => game.status(seatOf(game, who), status)),
    脱离状态: async (who, status) =>
      once(() => {
        game.clearStatus(seatOf(game, who), status);
      }),
    摸取牌: async (who, amount) =>
      once(() => {
        if (options.skill)
          game.log({ kind: "skillDraw", skill: options.skill, count: amount });
        game.draw(seatOf(game, who), amount);
      }),
    选取牌: select,
    弃置牌: async (cards) =>
      operations.checkpoint(() =>
        discard("持有者" in cards ? scoped(game, cards).map(cardId) : cards),
      ),
    展示牌: async (id) =>
      once(() => {
        const face = locate(game, id)?.cards.find(
          (card) => cardId(card) === id,
        );
        if (face) game.log({ kind: "card", face });
      }),
    移动牌: async (cards, destination) =>
      once(() => {
        const target = zone(
          game,
          destination.区域,
          destination.持有者 === undefined
            ? undefined
            : seatOf(game, destination.持有者),
          destination.名称,
        );
        const ids = typeof cards === "string" ? [cards] : cards;
        const deckCards = new Set(state.deck.map(cardId));
        const moved = [...new Set(ids)].flatMap((id) => {
          const source = locate(game, id)?.cards;
          if (!source || (source === target && !destination.位置)) return [];
          return source.splice(
            source.findIndex((card) => cardId(card) === id),
            1,
          );
        });
        if (destination.位置 === "顶") target.unshift(...moved);
        else target.push(...moved);
        if (options.skill && destination.区域 === "角色上方") {
          for (const face of moved)
            game.log({
              kind: "placedAbove",
              skill: options.skill,
              face,
              pile: destination.名称 ?? "角色上方",
            });
        }
        if (options.skill && destination.区域 === "手牌区") {
          const count = moved.filter((card) =>
            deckCards.has(cardId(card)),
          ).length;
          if (count)
            game.log({ kind: "skillCardsGained", skill: options.skill, count });
        }
      }),
    进行判定: async (who) => {
      if (options.run) return operations.进行判定(who);
      seatOf(game, who);
      const [face] = game.take(1);
      if (!face) throw new Error("牌堆已耗尽");
      game.log({
        kind: "judged",
        skill: options.skill ?? options.card?.kind ?? "",
        face,
      });
      state.discard.push(face);
      return cardId(face);
    },
    进行拼点: async (initiator, opponent) => {
      const [from] = await select({
        选择者: initiator,
        范围: { 持有者: initiator, 区域列表: ["手牌区"] },
        数量: 1,
      });
      const [to] = await select({
        选择者: opponent,
        范围: { 持有者: opponent, 区域列表: ["手牌区"] },
        数量: 1,
      });
      return operations.checkpoint(() => {
        if (!from || !to) throw new Error("拼点双方须有手牌");
        const fromFace = locate(game, from)?.cards.find(
          (card) => cardId(card) === from,
        );
        const toFace = locate(game, to)?.cards.find(
          (card) => cardId(card) === to,
        );
        if (!fromFace || !toFace) throw new Error("拼点牌已离开手牌");
        game.log({ kind: "card", face: fromFace });
        game.log({ kind: "card", face: toFace });
        discard([from, to]);
        return fromFace.rank === toFace.rank
          ? "平"
          : fromFace.rank > toFace.rank
            ? "赢"
            : "输";
      });
    },
    跳过阶段: async (who, phase) =>
      once(() => {
        const target = seatOf(game, who);
        if (
          target === state.turn &&
          phases[state.phase] === phase &&
          (state.phase === "draw" ||
            state.phase === "play" ||
            state.phase === "discard")
        ) {
          state.stack.push({ kind: "advance" });
          return;
        }
        state.skippedPhases ??= {};
        state.skippedPhases[target] ??= [];
        state.skippedPhases[target].push(phase);
      }),
    修改距离: async ({ 从, 到, 距离 }) =>
      once(() => {
        if (!Number.isSafeInteger(距离) || 距离 < 1)
          throw new Error("无效的距离");
        const target = seatOf(game, 到);
        state.distances ??= {};
        state.distances[`${seatOf(game, 从)}:${target}`] = 距离;
        if (options.skill)
          game.log({
            kind: "distanceSet",
            skill: options.skill,
            distance: 距离,
            character: game.characterId(target),
          });
      }),
    减少此次伤害: async (amount) =>
      once(() => {
        if (options.hit) options.hit.amount -= amount;
      }),
    取消自身目标: async () => options.cancel?.(),
  };
}

export function guardEvent(game: Resolution, hit: Hit): Event | undefined {
  return hit.source === undefined
    ? undefined
    : {
        种类: "受到有来源伤害后",
        角色: characterId(game, hit.target),
        来源: characterId(game, hit.source),
      };
}
export function dodgeEvent(game: Resolution, hit: Hit): Event {
  return {
    种类: "成为攻击牌目标后",
    角色: characterId(game, hit.target),
    来源: hit.source === undefined ? undefined : characterId(game, hit.source),
  };
}
export function rescueEvent(game: Resolution, target: Seat): Event {
  return { 种类: "进入状态", 角色: characterId(game, target), 状态: "濒死" };
}
