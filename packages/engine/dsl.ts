import {
  type CardTemplate,
  type Context,
  type Event,
  type Payment,
  type PhaseName,
  type QueryScope,
  type Scope,
  type Target,
  type Zone,
  点数,
} from "@gec/dsl";
import { elementName, suitCodes } from "@gec/dsl/encoding";
import type { CardZones, GameQuery, Resolution } from "./core";
import { queueSkillTriggers, visionElement } from "./dsl-skills";
import { requireCardRule } from "./rules";
import { canAct } from "./targets";
import type { Card, Hit, Phase, Seat } from "./types";
import { fighterAt } from "./types";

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
export const characterId = (game: GameQuery, seat: Seat) =>
  fighterAt(game.state.fighters, seat).instanceId ?? String(seat);

export function seatOf(game: GameQuery, id: string) {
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
  const fighter = fighterAt(game.state.fighters, seat);
  if (name === "手牌区") return fighter.hand;
  const key = name === "角色牌上方" ? pile : name;
  fighter.piles[key] ??= [];
  return fighter.piles[key];
}

type ZoneSource<Cards extends readonly Card[]> = Pick<
  GameQuery,
  "seatsFrom"
> & { readonly state: CardZones<Cards> };

export function locations<Cards extends readonly Card[]>(
  game: ZoneSource<Cards>,
) {
  return [
    { name: "牌堆", cards: game.state.deck },
    { name: "弃牌堆", cards: game.state.discard },
    ...game.seatsFrom().flatMap((seat) => [
      {
        seat,
        name: "手牌区",
        cards: fighterAt(game.state.fighters, seat).hand,
      },
      ...Object.entries(fighterAt(game.state.fighters, seat).piles).map(
        ([name, cards]) => ({ seat, name, cards }),
      ),
    ]),
  ];
}

export function instanceFace(game: GameQuery, id: string) {
  const face = locate(game, id)?.cards.find((c) => cardId(c) === id);
  if (!face) throw new Error("找不到牌实例");
  return face;
}
function locate<Cards extends readonly Card[]>(
  game: ZoneSource<Cards>,
  id: string,
) {
  return locations(game).find(({ cards }) =>
    cards.some((card) => cardId(card) === id),
  );
}
export function scoped(game: GameQuery, scope: Scope) {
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

export function accepts(
  rule: NonNullable<import("@gec/dsl/language/cards").CardRequirement["每张"]>,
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
  requirement: import("@gec/dsl").CardRequirement | undefined,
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
  game: GameQuery,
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
      .filter((target) => !fighterAt(state.fighters, target).dead)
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
      (state.activations ?? []).filter((entry) => {
        if (entry.seat !== seatOf(game, who) || entry.skill !== skill)
          return false;
        if (!period) return true;
        if ("阶段" in period) {
          return entry.phase === period.阶段;
        }
        if ("回合" in period) {
          return entry.turn === period.回合;
        }
        return entry.round === period.轮;
      }).length,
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
        [card, state.previous, state.penultimate].find(
          (candidate) => candidate && cardId(candidate) === id,
        ) ??
        locate(game, id)?.cards.find((card) => cardId(card) === id) ??
        state.stack
          .flatMap((frame) =>
            frame.kind === "judgeResult" ? [frame.card] : [],
          )
          .find((card) => cardId(card) === id);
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
      const fighter = fighterAt(state.fighters, target);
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

export function targetsFor(game: GameQuery, condition: Target) {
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
        !fighterAt(game.state.fighters, seat).dead &&
        condition.候选.includes(characterId(game, seat)),
    );
}

export function targetBounds({ 数量 }: Target) {
  return typeof 数量 === "number" ? { 最少: 数量, 最多: 数量 } : 数量;
}

export function hasTargets(seats: Seat[]): seats is [Seat, ...Seat[]] {
  return seats[0] !== undefined;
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
export function cardRestricted(
  game: GameQuery,
  seat: Seat,
  name: string,
  type: "使用" | "打出",
) {
  return (
    game.state.restrictions?.some(
      (entry) =>
        entry.操作 === (type === "使用" ? "使用手牌" : "打出手牌") &&
        entry.角色 === characterId(game, seat) &&
        entry.牌名 === name,
    ) ?? false
  );
}

export function cardAction<T extends "使用" | "打出">(
  game: GameQuery,
  seat: Seat,
  card: Card,
  type: T,
  event: Event = actionEvent,
): PlayableCard[T] {
  const template = requireCardRule(game.rules, card.kind).template;
  if (!template || !("费用" in template)) return undefined;
  const action = template[type];
  if (cardRestricted(game, seat, card.kind, type)) return undefined;
  return action && canAct(action.触发, readContext(game, seat, event, card))
    ? action
    : undefined;
}

function removeInstance(cards: Card[], id: string) {
  const index = cards.findIndex((card) => cardId(card) === id);
  const card = cards[index];
  if (!card) throw new Error(`待移除的牌不存在：${id}`);
  cards.splice(index, 1);
  return card;
}

export function pay(game: Resolution, seat: Seat, ...payments: Payment[]) {
  applyPayments(game, seat, payments, "discard");
}

export function payMaterials(game: Resolution, seat: Seat, materials: Card[]) {
  applyPayments(
    game,
    seat,
    [{ 种类: "弃置牌", 牌: materials.map(cardId) }],
    "conversion",
  );
}

function applyPayments(
  game: Resolution,
  seat: Seat,
  payments: Payment[],
  mode: "discard" | "conversion",
) {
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
      const fighter = fighterAt(game.state.fighters, payer);
      return fighter.dead || fighter.ap < amount;
    })
  )
    throw new Error("无法支付效果代价");
  for (const [index, id] of cards.entries()) {
    const entry = locationsByCard[index];
    if (!entry) throw new Error(`找不到支付牌：${id}`);
    const face = removeInstance(entry.cards, id);
    if (mode === "conversion") game.moveToDiscard([face]);
    else game.discardCards(seat, [face]);
    if ("seat" in entry && entry.name === "装备区")
      game.equipmentChanged(entry.seat, face, "失去装备");
  }
  for (const [payer, amount] of ap)
    fighterAt(game.state.fighters, payer).ap -= amount;
}

export function discardInstances(
  game: Resolution,
  seat: Seat,
  ids: readonly string[],
) {
  let count = 0;
  let owner = seat;
  const discarded: Card[] = [];
  for (const id of new Set(ids)) {
    const location = locate(game, id);
    if (!location || !("seat" in location)) continue;
    const card = removeInstance(location.cards, id);
    if (owner !== location.seat) {
      game.discardCards(owner, discarded, seat);
      discarded.length = 0;
      owner = location.seat;
    }
    discarded.push(card);
    if (location.name === "装备区")
      game.equipmentChanged(location.seat, card, "失去装备");
    count++;
  }
  game.discardCards(owner, discarded, seat);
  return count;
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
        character: game.characterRef(target),
      },
      [target, seat],
    );
}
export function moveCards(
  game: Resolution,
  seat: Seat,
  skill: string | undefined,
  ...移动: (import("@gec/dsl").CardMove & {
    revealedCards?: readonly string[];
  })[]
) {
  const { state } = game;
  const seen = new Set<string>();
  const changes = 移动.map(({ 来源, 去向, revealedCards }) => {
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
        requireCardRule(game.rules, face.kind).template?.类型 !== "装备牌"
      )
        throw new Error("装备区只能移入装备牌");
      return { source: entry.cards, entry, face };
    });
    return { cards, target, seat, 去向, revealedCards };
  });
  for (const { cards } of changes) {
    for (const { source, entry, face } of cards) {
      source.splice(source.indexOf(face), 1);
      if ("seat" in entry && entry.name === "装备区")
        game.equipmentChanged(entry.seat, face, "失去装备");
    }
  }
  const actor = seat;
  for (const { cards, target, seat, 去向, revealedCards } of changes) {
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
            character: game.characterRef(seat),
            opponent: game.characterRef(from),
            count,
          },
          [seat, from],
        );
    }
    if (skill && 去向.区域 === "角色牌上方" && faces.length) {
      const context = {
        character: game.characterRef(actor),
        opponent: game.characterRef(seat ?? actor),
        skill,
        pile: 去向.名称 ?? "角色牌上方",
      };
      game.log(
        去向.朝向 === "背面"
          ? { kind: "placedAboveHidden", ...context, count: faces.length }
          : { kind: "placedAbove", ...context, materials: faces },
        [actor, seat ?? actor],
      );
    }
    if (skill && 去向.区域 === "手牌区") {
      const gained = cards.filter(({ source }) => source === state.deck);
      const count = gained.length;
      const materials = gained
        .filter(({ face }) => revealedCards?.includes(cardId(face)))
        .map(({ face }) => face);
      if (count)
        game.log(
          {
            kind: "skillCardsGained",
            ...(materials.length ? { materials } : {}),
            character: game.characterRef(actor),
            opponent: game.characterRef(seat ?? actor),
            skill,
            count,
          },
          [actor, seat ?? actor],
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
  who: string,
  request: PhaseName | readonly PhaseName[],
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
  if (endCurrent) game.push({ kind: "advance" });
  state.skippedPhases ??= {};
  state.skippedPhases[target] ??= [];
  state.skippedPhases[target].push(
    ...phasesToSkip.filter((phase) => !endCurrent || phase !== current),
  );
}
