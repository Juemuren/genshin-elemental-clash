import {
  type CardTemplate,
  type Context,
  type DamageRequest,
  type DamageResult,
  type DistributionRequest,
  type EffectContext,
  type Event,
  type Payment,
  type PhaseName,
  type QueryScope,
  type Scope,
  type Target,
  type Zone,
  点数,
} from "../../data/dsl";
import { elementCodes, elementName, suitCodes } from "../../data/encoding";
import type { Resolution } from "./core";
import { interactiveOperations } from "./dsl-operations";
import {
  cardConversions,
  convertedCard,
  queueSkillTriggers,
  visionElement,
} from "./dsl-skills";
import { Journal } from "./journal";
import { isAttack } from "./rules";
import { canAct } from "./targets";
import type { Card, Distribution, Hit, Phase, Seat } from "./types";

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

function zone(game: Resolution, name: Zone, seat?: Seat, pile = "角色牌上方") {
  switch (name) {
    case "牌堆":
      return game.state.deck;
    case "弃牌堆":
      return game.state.discard;
  }
  if (seat === undefined) throw new Error(`牌区缺少角色：${name}`);
  const fighter = game.state.fighters[seat];
  if (name === "手牌区") return fighter.hand;
  const key = name === "角色牌上方" ? pile : name;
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
        : "角色牌上方";
    return "seat" in entry &&
      entry.seat === seat &&
      scope.区域列表.includes(name) &&
      (scope.名称 === undefined || entry.name === scope.名称)
      ? entry.cards
      : [];
  });
}

function accepts(
  rule: NonNullable<
    import("../../data/language/cards").CardRequirement["每张"]
  >,
  face: ReturnType<Context["获取卡牌信息"]>,
): boolean {
  if ("名称" in rule) return face.名称 === rule.名称;
  if ("子类型" in rule) return face.子类型 === rule.子类型;
  if ("花色" in rule) return face.花色 === rule.花色;
  if ("花色属于" in rule) return rule.花色属于.includes(face.花色);
  if ("点数" in rule) return rule.点数 === face.点数;
  if ("放置者" in rule) return rule.放置者 === face.放置者;
  if ("类型不属于" in rule) return !rule.类型不属于.includes(face.类型 ?? null);
  return rule satisfies never;
}

export function cardGroups<T>(
  cards: readonly T[],
  info: (card: T) => ReturnType<Context["获取卡牌信息"]>,
  requirement: import("../../data/dsl").CardRequirement | undefined,
) {
  if (!requirement) return [{ key: undefined, cards }];
  const { 每张, 同组 } = requirement;
  const groups = new Map<string | undefined, T[]>();
  for (const card of cards) {
    const face = info(card);
    if (每张 && !accepts(每张, face)) continue;
    const key = 同组 ? face[同组] : undefined;
    const group = groups.get(key) ?? [];
    group.push(card);
    groups.set(key, group);
  }
  return Array.from(groups, ([key, cards]) => ({ key, cards }));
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
  function query(范围: Scope): string[];
  function query(范围: QueryScope, 选项: { 仅计数: true }): number;
  function query(范围: QueryScope, 选项?: { 仅计数: true }): string[] | number {
    if ("持有者" in 范围) {
      const cards = scoped(game, 范围);
      return 选项?.仅计数 ? cards.length : cards.map(cardId);
    }
    return locations(game)
      .filter(
        (entry) =>
          !("seat" in entry) &&
          范围.区域列表.some((区域) => 区域 === entry.name),
      )
      .reduce((数量, { cards }) => 数量 + cards.length, 0);
  }
  return {
    自己: characterId(game, seat),
    当前卡牌: card && cardId(card),
    当前技能: skill,
    当前角色: characterId(game, state.turn),
    当前阶段: { 名称: phases[state.phase], 标识: game.phaseId },
    当前回合: game.turnNumber,
    当前轮: state.round,
    事件: event,
    查询牌: query,
    检查打出权限: (id) => game.canUseCards(seatOf(game, id)),
    存活角色: game
      .seatsFrom()
      .filter((target) => !state.fighters[target].dead)
      .map((target) => characterId(game, target)),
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
      ) <= game.range(seatOf(game, from), from === self ? card : undefined),
    查询技能发动次数: (who, skill, period) =>
      (state.activations ?? []).filter(
        (entry) =>
          entry.seat === seatOf(game, who) &&
          entry.skill === skill &&
          (!period ||
            ("阶段" in period
              ? entry.phase === period.阶段
              : "回合" in period
                ? entry.turn === period.回合
                : entry.round === period.轮)),
      ).length,
    查询技能发动选牌: (who, skill, turn) =>
      (state.activations ?? [])
        .filter(
          (entry) =>
            entry.seat === seatOf(game, who) &&
            entry.skill === skill &&
            entry.turn === turn,
        )
        .flatMap((entry) => entry.cards ?? []),
    获取卡牌信息: (id) => {
      const face =
        card && cardId(card) === id
          ? card
          : state.previous && cardId(state.previous) === id
            ? state.previous
            : state.penultimate && cardId(state.penultimate) === id
              ? state.penultimate
              : (locate(game, id)?.cards.find((card) => cardId(card) === id) ??
                state.stack
                  .flatMap((frame) =>
                    frame.kind === "judgeResult" ? [frame.card] : [],
                  )
                  .find((card) => cardId(card) === id));
      const suit = (Object.keys(suitCodes) as (keyof typeof suitCodes)[]).find(
        (suit) => suitCodes[suit] === face?.suit,
      );
      const rank = face && 点数[face.rank - 1];
      if (!face || !rank || !suit) throw new Error(`未知卡牌实例：${id}`);
      return {
        名称: face.kind,
        类型: game.rules.cards[face.kind]?.template?.类型,
        放置者:
          face.placedBy === undefined
            ? undefined
            : characterId(game, face.placedBy),
        子类型: game.rules.cards[face.kind]?.template?.子类型,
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
        存活: !fighter.dead,
        生命点数上限: game.limit(target, "HP"),
        行动点数: fighter.ap,
        行动点数上限: game.limit(target, "AP"),
        护盾点数: fighter.sp,
        附着元素: fighter.aura ? elementName(fighter.aura) : undefined,
        状态: [...fighter.statuses],
        积分: { ...fighter.points },
        神之眼属性: elementName(visionElement(game, target)),
      };
    },
    查询出牌阶段伤害: (id) => state.playDamage?.[seatOf(game, id)] ?? 0,
  };
}

export function targetsFor(game: Resolution, condition: Target) {
  const { 最少, 最多 } = targetBounds(condition);
  if (
    !Number.isSafeInteger(最少) ||
    !Number.isSafeInteger(最多) ||
    最少 < 0 ||
    最多 < 最少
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

export function targetBounds({ 数量 }: Target) {
  return typeof 数量 === "number" ? { 最少: 数量, 最多: 数量 } : 数量;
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
  if (
    game.state.restrictions?.some(
      (entry) =>
        entry.操作 === (type === "使用" ? "使用手牌" : "打出手牌") &&
        entry.角色 === characterId(game, seat) &&
        entry.牌名 === card.kind,
    )
  )
    return undefined;
  return action && canAct(action.触发, readContext(game, seat, event, card))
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
    const entry = locationsByCard[index];
    if (!entry) continue;
    const [face] = entry.cards.splice(
      entry.cards.findIndex((card) => cardId(card) === id),
      1,
    );
    game.discardCards(seat, [face]);
    if ("seat" in entry && entry.name === "装备区")
      game.equipmentChanged(entry.seat, face, "失去装备");
  }
  for (const [payer, amount] of ap) game.state.fighters[payer].ap -= amount;
}

export function guardedEffectContext(
  game: Resolution,
  seat: Seat,
  event: Event,
  skill: string,
  unavailable: () => never,
): EffectContext {
  const context = {
    ...readContext(game, seat, event, undefined, skill),
  };
  return new Proxy(context, {
    get(target, property, receiver) {
      return Reflect.has(target, property)
        ? Reflect.get(target, property, receiver)
        : unavailable;
    },
  }) as EffectContext;
}

function distributionPlans(
  lanes: readonly Pick<DistributionRequest["去向"][number], "数量">[],
  preview: string[],
  blocks?: string[][],
) {
  const plans: { counts: number[]; cards: string[] }[] = [];
  const bounds = lanes.map(({ 数量 }) =>
    typeof 数量 === "number"
      ? { 最少: 数量, 最多: 数量 }
      : (数量 ?? { 最少: 0, 最多: preview.length }),
  );
  function visit(
    counts: number[],
    remaining: number,
    groups?: string[][],
    cards: string[] = [],
  ) {
    const index = counts.length;
    if (index === lanes.length) {
      if (!remaining) plans.push({ counts, cards: groups ? cards : preview });
      return;
    }
    const { 最少, 最多 } = bounds[index];
    if (groups) {
      if (!最少) visit([...counts, 0], remaining, groups, cards);
      for (const group of groups) {
        if (group.length < 最少 || group.length > 最多) continue;
        visit(
          [...counts, group.length],
          remaining - group.length,
          groups.filter((g) => g !== group),
          [...cards, ...group],
        );
      }
      return;
    }
    const rest = bounds.slice(index + 1);
    const min = Math.max(
      最少,
      remaining - rest.reduce((sum, b) => sum + b.最多, 0),
    );
    const max = Math.min(
      最多,
      remaining - rest.reduce((sum, b) => sum + b.最少, 0),
    );
    for (let count = min; count <= max; count++)
      visit([...counts, count], remaining - count);
  }
  visit([], preview.length, blocks);
  return plans;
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
    journal?: Journal;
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
      game.discardCards(location.seat, [card], seat);
      if (location.name === "装备区")
        game.equipmentChanged(location.seat, card, "失去装备");
      count++;
    }
    return count;
  };
  const journal = options.journal ?? new Journal();
  const { run } = journal;
  const operations = interactiveOperations(game, seat, journal, (...payments) =>
    pay(game, seat, ...payments),
  );
  const once = (args: readonly unknown[], operation: () => void) => {
    journal.step("command", args, () => {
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
    const preview = "牌堆顶" in 范围 || "已展示" in 范围;
    const candidates =
      "牌堆顶" in 范围
        ? operations.观看牌堆顶(范围.牌堆顶)
        : "已展示" in 范围
          ? [...范围.已展示]
          : journal.step("cards", [范围], () => scoped(game, 范围).map(cardId));
    if (candidates.length < 数量 || !数量) return [];
    const eligible =
      options.selected && !run
        ? candidates.filter((id) => {
            const card = locate(game, id)?.cards.find(
              (card) => cardId(card) === id,
            );
            return card && options.selected?.includes(card.id);
          })
        : candidates;
    const groups = cardGroups(
      eligible,
      (id) => journal.step("card", [id], () => context.获取卡牌信息(id)),
      要求,
    );
    const choices = groups.filter(({ cards }) => cards.length >= 数量);
    const conceal =
      game.rules.mode.concealResponses &&
      可放弃 &&
      !preview &&
      范围.区域列表.includes("手牌区");
    if (!choices.length && !conceal) return [];
    if (!run) return choices[0].cards.slice(0, 数量);
    const chooser = seatOf(game, 选择者);
    const { external, hidden } = journal.step(
      "visibility",
      [chooser, candidates, preview],
      () => {
        const external = candidates.some(
          (id) =>
            !state.fighters[chooser].hand.some((card) => cardId(card) === id),
        );
        const hidden = preview
          ? []
          : candidates.filter((id) => {
              const entry = locate(game, id);
              const card = entry?.cards.find((item) => cardId(item) === id);
              return (
                (entry?.name === "手牌区" &&
                  "seat" in entry &&
                  entry.seat !== chooser) ||
                (card?.faceDown && card.placedBy !== chooser)
              );
            });
        return { external, hidden };
      },
    );
    return operations.决定({
      选择者,
      可放弃,
      预览: preview || external ? candidates : undefined,
      隐藏: hidden,
      提示: run.card
        ? { kind: "selectCards", card: run.card.kind }
        : { kind: "selectCards", skill: run.skill },
      选项: choices.map(({ key, cards }) => ({
        标识: key ?? "confirm",
        标签: { kind: "confirmCardSelection" },
        候选牌: cards,
        张数: 数量,
      })),
    }).牌;
  };
  async function damage(
    request: DamageRequest & { 记录结果: true },
  ): Promise<DamageResult>;
  async function damage(
    request: Omit<DamageRequest, "目标"> & { 目标: string | readonly string[] },
  ): Promise<undefined>;
  async function damage({
    来源,
    目标,
    元素,
    点数,
    记录结果,
  }: Omit<DamageRequest, "目标"> & {
    目标: string | readonly string[];
    记录结果?: true;
  }): Promise<DamageResult | undefined> {
    if (记录结果 && typeof 目标 === "string")
      return operations.记录伤害({ 来源, 目标, 元素, 点数 });
    const targets = typeof 目标 === "string" ? [目标] : [...目标];
    if (run) {
      for (const 目标 of targets)
        operations.结算伤害({ 来源, 目标, 元素, 点数 });
      return;
    }
    for (const 目标 of targets.reverse()) {
      const hit = {
        source: 来源 === undefined ? undefined : seatOf(game, 来源),
        target: seatOf(game, 目标),
        element: 元素 === undefined ? undefined : elementCodes[元素],
        amount: 点数,
        card: options.card,
      };
      if (options.card && isAttack(game.rules.cards[options.card.kind]))
        game.attack(hit);
      else game.damage(hit);
    }
  }
  function query(范围: Scope): string[];
  function query(范围: QueryScope, 选项: { 仅计数: true }): number;
  function query(范围: QueryScope, 选项?: { 仅计数: true }): string[] | number {
    return 选项
      ? journal.step("count", [范围], () => context.查询牌(范围, 选项))
      : journal.step("cards", [范围], () => [...context.查询牌(范围 as Scope)]);
  }
  const move: EffectContext["移动牌"] = async (...移动) =>
    once(["move", 移动], () => {
      moveCards(game, seat, options.skill, ...移动);
    });
  const distribute: EffectContext["选择分配"] = async ({
    来源,
    去向,
    分组,
    可放弃,
  }) => {
    const skill = options.skill;
    if (!skill) throw new Error("分配牌需要当前技能");
    const preview =
      "牌堆顶" in 来源
        ? operations.观看牌堆顶(来源.牌堆顶)
        : "已展示" in 来源
          ? [...来源.已展示]
          : journal.step("cards", [来源], () => {
              const ids =
                "持有者" in 来源 ? scoped(game, 来源).map(cardId) : [];
              if (来源.区域列表.includes("牌堆"))
                ids.push(...state.deck.map(cardId));
              if (来源.区域列表.includes("弃牌堆"))
                ids.push(...state.discard.map(cardId));
              return ids;
            });
    if (!preview.length) return;
    const hidden =
      "区域列表" in 来源
        ? journal.step("hidden", [来源, preview], () =>
            preview.filter((id) => {
              const entry = locate(game, id);
              const card = entry?.cards.find((c) => cardId(c) === id);
              return (
                (entry?.name === "手牌区" &&
                  "seat" in entry &&
                  entry.seat !== seat) ||
                (card?.faceDown && card.placedBy !== seat)
              );
            }),
          )
        : [];
    const source: Distribution["source"] =
      "牌堆顶" in 来源
        ? "top"
        : "已展示" in 来源
          ? "shown"
          : {
              zones: 来源.区域列表,
              owner: "持有者" in 来源 ? seatOf(game, 来源.持有者) : undefined,
              name: "名称" in 来源 ? 来源.名称 : undefined,
            };
    const lanes = 去向.map(
      (zone): Omit<Distribution["lanes"][number], "count"> => {
        if ("待选" in zone) return { zone: zone.区域, owner: "other" };
        return {
          zone: zone.区域,
          owner:
            zone.持有者 === undefined ? undefined : seatOf(game, zone.持有者),
          name: zone.名称,
          order:
            zone.区域 === "牌堆"
              ? zone.位置 === "顶"
                ? "top"
                : "bottom"
              : undefined,
          faceDown: zone.区域 === "角色牌上方" && zone.朝向 === "背面",
        };
      },
    );
    const blocks = 分组
      ? cardGroups(
          preview,
          (id) => journal.step("card", [id], () => context.获取卡牌信息(id)),
          { 同组: 分组 },
        ).map((group) => [...group.cards])
      : undefined;
    const plans = distributionPlans(去向, preview, blocks);
    if (!plans.length) return;
    const deckOrder =
      lanes.length === 2 &&
      lanes[0].order === "top" &&
      lanes[1].order === "bottom";
    const { 选项, 牌 } = operations.决定({
      提示: deckOrder
        ? { kind: "deckOrderPrompt", skill }
        : { kind: "orderCards", skill, count: preview.length },
      预览: preview,
      隐藏: hidden,
      可放弃,
      选项: plans.map(({ counts, cards }, index) => ({
        标识: plans.length === 1 && !deckOrder ? "confirm" : String(index),
        标签: deckOrder
          ? { kind: "deckSplit", top: counts[0], bottom: counts[1] }
          : { kind: "confirmOrder" },
        候选牌: cards,
        张数: preview.length,
        分配: {
          source,
          groupBy: 分组,
          lanes: lanes.map((lane, i) => ({ ...lane, count: counts[i] })),
        },
      })),
    });
    if (选项 === "pass") return;
    let offset = 0;
    return plans[选项 === "confirm" ? 0 : Number(选项)].counts.map((count) => {
      const chunk = 牌.slice(offset, offset + count);
      offset += count;
      return chunk;
    });
  };
  return {
    ...context,
    检查打出权限: (who) =>
      journal.step("canPlay", [who], () => context.检查打出权限(who)),
    检查攻击范围: (from, to) =>
      journal.step("range", [from, to], () => context.检查攻击范围(from, to)),
    查询技能发动次数: (...args) =>
      journal.step("activations", args, () =>
        context.查询技能发动次数(...args),
      ),
    查询技能发动选牌: (...args) =>
      journal.step("selected", args, () => [
        ...context.查询技能发动选牌(...args),
      ]),
    查询出牌阶段伤害: (who) =>
      journal.step("playDamage", [who], () => context.查询出牌阶段伤害(who)),
    存活角色: journal.step("living", [], () => [...context.存活角色]),
    目标: game
      .seatsFrom(seat)
      .filter((target) => options.targets?.includes(target))
      .map((target) => characterId(game, target)),
    选择分配: distribute,
    分配牌: async (request) => {
      const groups = await distribute(request);
      if (groups)
        await move(
          ...request.去向.map((去向, index) => ({ 来源: groups[index], 去向 })),
        );
    },
    查询牌: query,
    获取卡牌信息: (id) =>
      journal.step("card", [id], () => context.获取卡牌信息(id)),
    获取角色信息: (id) =>
      journal.step("fighter", [id], () => context.获取角色信息(id)),
    查询距离: (from, to) =>
      journal.step("distance", [from, to], () => context.查询距离(from, to)),
    结算角色阵亡: (who) =>
      once(["die", who], () => game.die(seatOf(game, who))),
    支付代价: async (...payments) => operations.支付(...payments),
    选择目标: async (condition) => {
      const { 最少, 最多 } = targetBounds(condition);
      const candidates = journal.step("targets", [condition], () =>
        targetsFor(game, condition),
      );
      if (candidates.length < 最少) return undefined;
      const sets = targetSets(candidates, 最多).filter(
        (set) => set.length >= 最少,
      );
      if (!sets.length) return undefined;
      const targets =
        run && (sets.length > 1 || sets[0].length === 1)
          ? sets[
              Number(
                operations.决定({
                  提示: { kind: "chooseSkillTarget", skill: run.skill },
                  可放弃: 最少 === 0,
                  选项: sets.flatMap((set, index) =>
                    set.length
                      ? [
                          {
                            标识: String(index),
                            目标座位: set,
                            标签: {
                              kind: "targetOption" as const,
                              characters: set.map((target) =>
                                game.characterId(target),
                              ),
                            },
                          },
                        ]
                      : [],
                  ),
                }).选项,
              )
            ]
          : sets.at(-1);
      return (
        targets &&
        game
          .seatsFrom(seat)
          .flatMap((target) =>
            targets.includes(target) ? [characterId(game, target)] : [],
          )
      );
    },
    造成伤害: damage,
    修改点数: async (change) => {
      const amount = "增减" in change ? change.增减 : change.设为;
      if (!Number.isSafeInteger(amount) || ("设为" in change && amount < 0))
        throw new Error("无效的点数");
      const seat = seatOf(game, change.角色);
      const target = state.fighters[seat];
      const next = (current: number) =>
        "增减" in change ? current + amount : amount;
      switch (change.属性) {
        case "HP":
          if ("增减" in change && amount >= 0)
            once(["points", change], () => game.heal(seat, amount));
          else
            operations.结算(["points", change], () => {
              const difference = next(target.hp) - target.hp;
              if (difference > 0) game.heal(seat, difference);
              else {
                target.hp += difference;
                if (target.hp <= 0) state.stack.push({ kind: "dying", seat });
              }
            });
          break;
        case "AP":
          once(["points", change], () => {
            const difference = next(target.ap) - target.ap;
            if (difference > 0) game.restoreAP(seat, difference);
            else target.ap = Math.max(0, target.ap + difference);
          });
          break;
        case "SP":
          once(["points", change], () => {
            target.sp = Math.max(0, Math.min(8, next(target.sp)));
          });
          break;
        case "HP上限":
          operations.结算(["points", change], () => {
            target.hpLimit = Math.max(0, next(game.limit(seat, "HP")));
            target.hp = Math.min(target.hp, target.hpLimit);
            if (target.hp <= 0) state.stack.push({ kind: "dying", seat });
          });
          break;
        case "AP上限":
          once(["points", change], () => {
            target.apLimit = Math.max(0, next(game.limit(seat, "AP")));
            target.ap = Math.min(target.ap, target.apLimit);
          });
          break;
      }
    },
    附着元素: async (who, element) =>
      once(["attach", who, element], () => {
        state.stack.push({
          kind: "attach",
          target: seatOf(game, who),
          element: elementCodes[element],
        });
      }),
    褪去元素: async (who, element) =>
      once(["removeAura", who, element], () => {
        if (fighter(who).aura === elementCodes[element])
          delete fighter(who).aura;
      }),
    进入状态: async (who, status) =>
      once(["status", who, status], () =>
        game.status(seatOf(game, who), status),
      ),
    脱离状态: async (who, status) =>
      once(["clearStatus", who, status], () => {
        game.clearStatus(seatOf(game, who), status);
      }),
    修改积分: async (who, name, change) =>
      once(["score", who, name, change], () =>
        game.changePoints(seatOf(game, who), name, change),
      ),
    摸取牌: async (who, amount) =>
      once(["draw", who, amount], () => {
        if (options.skill)
          game.log({ kind: "skillDraw", skill: options.skill, count: amount }, [
            seat,
            seatOf(game, who),
          ]);
        game.draw(seatOf(game, who), amount);
      }),
    请求打出: async (角色, 要求) => {
      const target = seatOf(game, 角色);
      const event = { 种类: "请求打出手牌", 角色, 来源: context.自己 } as const;
      if (!journal.step("canPlay", [角色], () => game.canUseCards(target)))
        return false;
      const candidates = journal.step("responses", [角色], () =>
        state.fighters[target].hand
          .filter(
            (card) =>
              accepts(要求, context.获取卡牌信息(cardId(card))) &&
              cardAction(game, target, card, "打出", event),
          )
          .map(cardId),
      );
      const conversions = journal.step("conversions", [角色], () =>
        game.skillIds(target).flatMap((skill) =>
          cardConversions(game, target, skill, "打出").flatMap(
            ({ cards, count, as }) => {
              const virtual = convertedCard(game, cards.slice(0, count), as);
              if (!cardAction(game, target, virtual, "打出", event)) return [];
              const info = context.获取卡牌信息(cardId(cards[0]));
              const 子类型 = game.rules.cards[as].template?.子类型;
              if (!accepts(要求, { ...info, 名称: as, 子类型 })) return [];
              return [{ cards: cards.map(cardId), count, virtual }];
            },
          ),
        ),
      );
      if (
        !candidates.length &&
        !conversions.length &&
        !game.rules.mode.concealResponses
      )
        return false;
      const { 选项, 牌 } = operations.决定({
        选择者: 角色,
        提示: { kind: "playResponse" },
        可放弃: true,
        选项: [
          ...candidates.map((id) => ({ 标识: id, 响应牌: id })),
          ...conversions.map(({ cards, count, virtual }, index) => ({
            标识: `当作:${index}`,
            标签: { kind: "playCard" as const, face: virtual },
            候选牌: cards,
            张数: count,
          })),
        ],
      });
      if (选项 === "pass") return false;
      once(["respond", 角色, 选项, 牌], () => {
        if (选项.startsWith("当作:")) {
          const conversion = conversions[Number(选项.slice(3))];
          if (!conversion) throw new Error("找不到当作的手牌");
          const materials = 牌.map((id) =>
            locate(game, id)?.cards.find((card) => cardId(card) === id),
          );
          if (materials.some((card) => !card))
            throw new Error("找不到当作所用的牌");
          pay(game, target, { 种类: "弃置牌", 牌 });
          game.log(
            {
              kind: "playedResponse",
              character: game.characterId(target),
              face: convertedCard(
                game,
                materials as Card[],
                conversion.virtual.kind,
              ),
            },
            [target, seat],
          );
          return;
        }
        const card = state.fighters[target].hand.find(
          (face) => cardId(face) === 选项,
        );
        if (!card) throw new Error("打出的牌已离开手牌");
        game.removeForUse(target, card.id);
        game.log(
          {
            kind: "playedResponse",
            character: game.characterId(target),
            face: card,
          },
          [target, seat],
        );
      });
      return true;
    },
    选取牌: select,
    选择一项: async (选项, 选择者) => {
      if (选项.length <= 1) return 选项.length - 1;
      const { 选项: selected } = operations.决定({
        选择者,
        提示: { kind: "chooseEffectOption" },
        选项: 选项.map((内容, index) => ({
          标识: String(index),
          标签: { kind: "effectOption", option: 内容 },
        })),
      });
      return Number(selected);
    },
    弃置牌: async (cards) =>
      journal.step("discard", [cards], () =>
        discard("持有者" in cards ? scoped(game, cards).map(cardId) : cards),
      ),
    展示牌: (source) => {
      const ids =
        typeof source === "string"
          ? [source]
          : operations.观看牌堆顶(source.牌堆顶, true);
      once(["reveal", ids], () => {
        for (const id of ids) {
          const face = locate(game, id)?.cards.find(
            (card) => cardId(card) === id,
          );
          if (face) game.log({ kind: "card", face }, [seat]);
        }
      });
      return ids;
    },
    移动牌: move,
    进行判定: async (who) => {
      if (run) return operations.进行判定(who);
      const judged = seatOf(game, who);
      const [face] = game.take(1);
      if (!face) throw new Error("牌堆已耗尽");
      game.log(
        {
          kind: "judged",
          skill: options.skill ?? options.card?.kind ?? "",
          face,
        },
        [seat, judged],
      );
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
      return journal.step("duel", [from, to], () => {
        if (!from || !to) throw new Error("拼点双方须有手牌");
        const fromFace = locate(game, from)?.cards.find(
          (card) => cardId(card) === from,
        );
        const toFace = locate(game, to)?.cards.find(
          (card) => cardId(card) === to,
        );
        if (!fromFace || !toFace) throw new Error("拼点牌已离开手牌");
        game.log(
          { kind: "duel", first: fromFace.rank, second: toFace.rank },
          [seatOf(game, initiator), seatOf(game, opponent)],
          [fromFace, toFace],
        );
        discard([from, to]);
        return fromFace.rank === toFace.rank
          ? "平"
          : fromFace.rank > toFace.rank
            ? "赢"
            : "输";
      });
    },
    跳过阶段: async (who, request) =>
      once(["skip", who, request], () => {
        skipPhases(game, who, request);
      }),
    修改距离: async ({ 从, 到, 距离 }) =>
      once(["distance", 从, 到, 距离], () => {
        setTurnDistance(game, seat, options.skill, 从, 到, 距离);
      }),
    减少此次伤害: async (amount) =>
      once(["reduce", amount], () => {
        if (options.hit) options.hit.amount -= amount;
      }),
    移除目标: async (target, card) =>
      once(["removeTarget", target, card], () => {
        if (card === undefined) {
          if (target === context.自己) options.cancel?.();
          return;
        }
        const frame = [...state.stack]
          .reverse()
          .find(
            (entry) =>
              entry.kind === "trickTargets" && cardId(entry.card) === card,
          );
        if (frame?.kind !== "trickTargets") return;
        const position = seatOf(game, target);
        frame.targets = frame.targets.filter((seat) => seat !== position);
      }),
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
  return {
    种类: "进入状态",
    角色: characterId(game, target),
    状态: game.rules.rescueStatus,
  };
}

export function setTurnDistance(
  game: Resolution,
  seat: Seat,
  skill: string | undefined,
  从: string,
  到: string,
  距离: number,
) {
  const { state } = game;
  if (!Number.isSafeInteger(距离) || 距离 < 1) throw new Error("无效的距离");
  const target = seatOf(game, 到);
  state.distances ??= {};
  state.distances[`${seatOf(game, 从)}:${target}`] = 距离;
  if (skill)
    game.log(
      {
        kind: "distanceSet",
        skill: skill,
        distance: 距离,
        character: game.characterId(target),
      },
      [target, seat],
    );
}
export function moveCards(
  game: Resolution,
  seat: Seat,
  skill: string | undefined,
  ...移动: Parameters<EffectContext["移动牌"]>
) {
  const { state } = game;
  const seen = new Set<string>();
  const changes = 移动.map(({ 来源, 去向 }) => {
    const seat =
      去向.持有者 === undefined ? undefined : seatOf(game, 去向.持有者);
    const target = zone(game, 去向.区域, seat, 去向.名称);
    const ids = "持有者" in 来源 ? scoped(game, 来源).map(cardId) : 来源;
    const cards = ids.map((id) => {
      const entry = locate(game, id);
      const face = entry?.cards.find((card) => cardId(card) === id);
      if (!entry || !face || seen.has(id))
        throw new Error("移动牌包含无效或重复的卡牌");
      seen.add(id);
      if (
        去向.区域 === "装备区" &&
        game.rules.cards[face.kind].template?.类型 !== "装备牌"
      )
        throw new Error("装备区只能移入装备牌");
      return { source: entry.cards, entry, face };
    });
    return { cards, target, seat, 去向 };
  });
  for (const { cards } of changes) {
    for (const { source, entry, face } of cards) {
      source.splice(source.indexOf(face), 1);
      if ("seat" in entry && entry.name === "装备区")
        game.equipmentChanged(entry.seat, face, "失去装备");
    }
  }
  const actor = seat;
  for (const { cards, target, seat, 去向 } of changes) {
    const faces = cards.map(({ face }): Card => {
      if (去向.区域 === "角色牌上方")
        return {
          ...face,
          faceDown: 去向.朝向 === "背面",
          placedBy: face.placedBy ?? actor,
        };
      const { faceDown: _faceDown, ...shown } = face;
      return shown;
    });
    if (去向.区域 === "装备区" && seat !== undefined) {
      for (const face of faces) {
        if (game.canEquip(seat, face)) game.equip(seat, face);
        else game.discardCards(actor, [face]);
      }
    } else if (去向.区域 === "弃牌堆") game.discardCards(actor, faces);
    else if (去向.位置 === "顶") target.unshift(...faces);
    else target.push(...faces);
    if (去向.区域 === "手牌区" && seat !== undefined) {
      const counts = new Map<Seat, number>();
      for (const { entry } of cards) {
        if ("seat" in entry && entry.seat !== seat)
          counts.set(entry.seat, (counts.get(entry.seat) ?? 0) + 1);
      }
      for (const [from, count] of counts)
        game.log(
          {
            kind: "gainedCardsFrom",
            character: game.characterId(seat),
            opponent: game.characterId(from),
            count,
          },
          [seat, from],
        );
    }
    if (skill && 去向.区域 === "角色牌上方") {
      const pile = 去向.名称 ?? "角色牌上方";
      for (const face of faces)
        game.log(
          face.faceDown
            ? { kind: "placedAboveHidden", skill: skill, pile }
            : { kind: "placedAbove", skill: skill, face, pile },
          seat === undefined ? [actor] : [actor, seat],
        );
    }
    if (skill && 去向.区域 === "手牌区") {
      const count = cards.filter(({ source }) => source === state.deck).length;
      if (count)
        game.log(
          {
            kind: "skillCardsGained",
            skill,
            count,
          },
          seat === undefined ? [actor] : [actor, seat],
        );
    }
    if (seat !== undefined && faces.length)
      queueSkillTriggers(
        game,
        {
          种类: "牌移动后",
          角色: characterId(game, seat),
          区域: 去向.区域,
          名称: 去向.名称,
          牌: faces.map(cardId),
        },
        game.seatsFrom(seat),
      );
  }
}
export function skipPhases(
  game: Resolution,
  ...[who, request]: Parameters<EffectContext["跳过阶段"]>
) {
  const { state } = game;
  const target = seatOf(game, who);
  const requested = typeof request === "string" ? [request] : request;
  const phasesToSkip = [...new Set(requested)].filter((phase) =>
    game.permits(target, { 种类: "检查跳过阶段", 阶段: phase }),
  );
  if (!phasesToSkip.length) return;
  const current = phases[state.phase];
  const endCurrent =
    target === state.turn &&
    phasesToSkip.includes(current) &&
    (state.phase === "draw" ||
      state.phase === "play" ||
      state.phase === "discard");
  if (endCurrent) state.stack.push({ kind: "advance" });
  state.skippedPhases ??= {};
  state.skippedPhases[target] ??= [];
  state.skippedPhases[target].push(
    ...phasesToSkip.filter((phase) => !endCurrent || phase !== current),
  );
}
