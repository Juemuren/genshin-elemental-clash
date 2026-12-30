import type { Event, 规则事件 } from "@gec/dsl";
import { phases } from "../program/dsl";
import { ruleEffect } from "../query/modifiers";
import { objectiveMet, onDeath, outcome } from "../rules/mode";
import {
  isAttack,
  isLocked,
  type Rulebook,
  requireCardRule,
  requireCharacterRule,
  requireSkillRule,
} from "../rules/rules";
import { displayName, mandatorySkill } from "../state/generals";
import { cardId, characterId as instanceId } from "../state/zones";
import type {
  Action,
  Card,
  CharacterRef,
  Decision,
  EventMessage,
  ExecutionState,
  Fighter,
  FinishReason,
  Frame,
  GameEvent,
  Hit,
  Judgment,
  Offer,
  Seat,
  State,
} from "../types";
import { fighterAt, requireAt } from "../types";
import type { TraceEntry, TraceSink } from "./trace";
import { queueSkillTriggers } from "./triggers";

export { pass, selectCards, withPass } from "../actions/options";

function selectable(offer: Offer, action: Action) {
  const ids = "cards" in action ? action.cards : [];
  const base = "cards" in action ? { ...action, cards: [] } : action;
  const fields = Object.entries(base).filter(
    ([, value]) => value !== undefined,
  );
  const expected = new Map(
    Object.entries(offer.action).filter(([, value]) => value !== undefined),
  );
  if (
    fields.length !== expected.size ||
    fields.some(
      ([key, value]) =>
        JSON.stringify(value) !== JSON.stringify(expected.get(key)),
    )
  )
    return false;
  const selection = offer.selection;
  if (selection?.distribution?.groupBy) {
    // A grouped offer lists the complete blocks in destination order.
    let offset = 0;
    for (const { count } of selection.distribution.lanes) {
      const block = selection.cards.slice(offset, offset + count);
      if (!ids.slice(offset, offset + count).every((id) => block.includes(id)))
        return false;
      offset += count;
    }
  }
  return selection
    ? ids.length === selection.count &&
        new Set(ids).size === ids.length &&
        ids.every((id) => selection.cards.includes(id))
    : ids.length === 0;
}

export function isLegal(offers: readonly Offer[], action: Action) {
  return offers.some((offer) => selectable(offer, action));
}

export function shuffle<T>(state: Pick<State, "seed">, items: T[]) {
  for (let i = items.length - 1; i > 0; i--) {
    state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((state.seed / 4294967296) * (i + 1));
    [items[i], items[j]] = [
      requireAt(items, j, "洗牌"),
      requireAt(items, i, "洗牌"),
    ];
  }
}

type NumericEvent = Extract<Event, { 种类: `计算${string}` }>;
type PermissionEvent = Exclude<规则事件, NumericEvent>;

function eventCard(rules: Rulebook, card: string): 规则事件["卡牌"] {
  const definition = requireCardRule(rules, card, "构造规则事件");
  return {
    名称: card,
    子类型: definition.template?.子类型,
    是攻击牌: isAttack(definition),
  };
}

const equipmentZone = "装备区";

export function wingSlotCards(
  cards: readonly Card[],
  preferred?: Fighter["wingSlots"],
): [Card | undefined, Card | undefined] {
  const first = cards.find(({ id }) => id === preferred?.[0]);
  const second = cards.find(
    ({ id }) => id === preferred?.[1] && id !== first?.id,
  );
  const remaining = cards.filter(
    ({ id }) => id !== first?.id && id !== second?.id,
  );
  return [first ?? remaining.shift(), second ?? remaining.shift()];
}

function ownedSkills(rules: Rulebook, fighter: Fighter) {
  const equipmentSkills = (fighter.piles[equipmentZone] ?? []).flatMap(
    (card) => {
      const template = requireCardRule(
        rules,
        card.kind,
        "查询装备技能",
      ).template;
      return template?.类型 === "装备牌" ? template.技能 : [];
    },
  );
  return [
    ...new Set([
      ...requireCharacterRule(rules, fighter.character).skills,
      ...equipmentSkills,
    ]),
  ];
}

type QueryFighter<Cards> = Readonly<
  Omit<Fighter, "hand" | "piles" | "points" | "statuses">
> & {
  readonly hand: Cards;
  readonly piles: Readonly<Record<string, Cards>>;
  readonly points: Readonly<Fighter["points"]>;
  readonly statuses: readonly string[];
};

export type CardZones<Cards extends readonly Card[]> = {
  readonly deck: Cards;
  readonly discard: Cards;
  readonly fighters: readonly QueryFighter<Cards>[];
};

type QueryState = Readonly<
  Omit<State, "deck" | "discard" | "fighters" | "stack">
> &
  CardZones<readonly Card[]> & { readonly stack: readonly Frame[] };

export type GameQuery = Pick<
  Resolution,
  | "rules"
  | "seatsFrom"
  | "character"
  | "characterId"
  | "skillIds"
  | "activeSkillIds"
  | "canUseCards"
  | "canEquip"
  | "canUseSkills"
  | "canBeTargeted"
  | "skillRestricted"
  | "cost"
  | "extraTargetDistance"
  | "extraTargetCount"
  | "distance"
  | "range"
  | "pile"
  | "modifiers"
  | "limit"
  | "phaseId"
  | "turnNumber"
  | "livingCount"
  | "availableCards"
> & { readonly state: QueryState };

export class Resolution {
  private readonly events: GameEvent[] = [];
  private activationId?: number;

  withActivation<T>(id: number | undefined, run: () => T): T {
    const previous = this.activationId;
    this.activationId = id;
    try {
      return run();
    } finally {
      this.activationId = previous;
    }
  }

  private get attribution() {
    return this.activationId === undefined
      ? {}
      : { activationId: this.activationId };
  }

  takeEvents() {
    return this.events.splice(0);
  }
  readonly state: State;
  readonly rules: Rulebook;
  private traceSeq = 0;
  constructor(
    state: State,
    rules: Rulebook,
    readonly trace?: TraceSink,
  ) {
    this.state = state;
    this.rules = rules;
  }

  recordTrace(entry: Omit<TraceEntry, "seq">) {
    if (!this.trace) return;
    this.trace({ seq: ++this.traceSeq, ...entry });
  }

  private transition(next: ExecutionState) {
    if (this.state.result) throw new Error("终局后不能继续结算");
    const previous: { decision?: Decision } = this.state;
    if (!next.decision) delete previous.decision;
    Object.assign(this.state, next);
  }

  waitFor(decision: Decision) {
    this.transition({
      decision: { ...this.attribution, ...decision },
      stack: this.state.stack,
    });
    this.recordTrace({
      kind: "wait",
      seat: decision.seat,
      decision: decision.title.kind,
      handler: decision.handler.kind,
      options: decision.options.length,
    });
  }

  clearDecision() {
    this.transition({ stack: this.state.stack });
  }

  push(...frames: Frame[]) {
    this.spliceFrames(this.state.stack.length, 0, ...frames);
  }

  spliceFrames(index: number, count: number, ...frames: Frame[]) {
    const { stack, decision } = this.state;
    const updated = stack.toSpliced(
      index,
      count,
      // 跳过当前阶段只结束本阶段，后续阶段不属于该技能。
      ...frames.map((frame) =>
        frame.kind === "advance" || this.activationId === undefined
          ? frame
          : { ...this.attribution, ...frame },
      ),
    );
    this.transition(
      decision ? { decision, stack: updated } : { stack: updated },
    );
  }

  takeFrame() {
    if (this.state.decision) throw new Error("等待回答时不能推进结算");
    if (this.state.stack.length)
      this.transition({ stack: this.state.stack.slice(0, -1) });
  }

  character(seat: Seat) {
    return requireCharacterRule(
      this.rules,
      fighterAt(this.state.fighters, seat).character,
    );
  }

  characterRef(seat: Seat): CharacterRef {
    const { generals } = this.state;
    return {
      seat,
      id: this.characterId(seat),
      ...(generals
        ? { shown: requireAt(generals, seat, "亮将状态").shown }
        : {}),
    };
  }

  characterId(seat: Seat) {
    return (
      displayName(this, seat) ?? fighterAt(this.state.fighters, seat).character
    );
  }

  skillIds(seat: Seat) {
    return ownedSkills(this.rules, fighterAt(this.state.fighters, seat));
  }

  activeSkillIds(seat: Seat) {
    return this.skillIds(seat).filter((id) =>
      isLocked(requireSkillRule(this.rules, id))
        ? mandatorySkill(this, seat, id)
        : this.canUseSkills(seat) && !this.skillRestricted(seat, id),
    );
  }

  permits(seat: Seat, event: PermissionEvent) {
    for (const owner of this.seatsFrom(seat)) {
      if (fighterAt(this.state.fighters, owner).dead) continue;
      for (const skill of this.activeSkillIds(owner)) {
        const result = ruleEffect(this, owner, skill, event, owner !== seat);
        if (result && "禁止" in result) return false;
      }
    }
    return true;
  }

  canEquip(seat: Seat, card?: Card) {
    return this.permits(seat, {
      种类: "检查装备",
      卡牌: card ? eventCard(this.rules, card.kind) : undefined,
    });
  }

  equip(seat: Seat, card: Card, replaceId?: number) {
    const template = requireCardRule(
      this.rules,
      card.kind,
      "查询装备",
    ).template;
    if (template?.类型 !== "装备牌" || !this.canEquip(seat, card)) return;
    const fighter = fighterAt(this.state.fighters, seat);
    fighter.piles[equipmentZone] ??= [];
    const equipment = fighter.piles[equipmentZone];
    const matching = equipment.filter(
      (entry) =>
        requireCardRule(this.rules, entry.kind, "查询装备").template?.子类型 ===
        template.子类型,
    );
    const isWing = template.子类型 === "翅膀牌";
    const replaced =
      matching.length >= (isWing ? 2 : 1)
        ? (matching.find((entry) => entry.id === replaceId) ?? matching[0])
        : undefined;
    if (isWing) {
      const slots = wingSlotCards(matching, fighter.wingSlots);
      const second = replaced
        ? slots[1]?.id === replaced.id
        : Boolean(slots[0]);
      slots[second ? 1 : 0] = card;
      fighter.wingSlots = [slots[0]?.id ?? null, slots[1]?.id ?? null];
    }
    if (replaced) {
      equipment.splice(equipment.indexOf(replaced), 1);
      this.discardCards(seat, [replaced]);
    }
    equipment.push(card);
    this.equipmentChanged(seat, card, "装备后");
    if (replaced) this.equipmentChanged(seat, replaced, "失去装备");
  }

  moveToDiscard(cards: readonly Card[]) {
    const faces = cards.map(({ faceDown: _faceDown, ...face }) => face);
    this.state.discard.push(...faces);
    return faces;
  }

  discardCards(seat: Seat, cards: readonly Card[], actor = seat) {
    if (!cards.length) return;
    const faces = this.moveToDiscard(cards);
    const character = this.characterRef(seat);
    const seats = actor === seat ? [seat] : [seat, actor];
    if (faces.length === 1 && faces[0])
      this.log({ kind: "discardedCard", character, face: faces[0] }, seats);
    else
      this.log(
        { kind: "discarded", character, count: faces.length },
        seats,
        faces,
      );
  }

  equipmentChanged(seat: Seat, card: Card, 种类: "装备后" | "失去装备") {
    const template = requireCardRule(
      this.rules,
      card.kind,
      "查询装备",
    ).template;
    if (template?.类型 !== "装备牌") return;
    for (const skill of [...template.技能].reverse()) {
      this.push({
        kind: "skillTrigger",
        seat,
        skill,
        event: { 种类, 角色: instanceId(this, seat), 卡牌: card.kind },
      });
    }
  }

  removeForUse(seat: Seat, id: number) {
    const [fromHand] = this.remove(seat, [id]);
    if (fromHand) return fromHand;
    throw new Error(`找不到使用或打出的牌：${id}`);
  }

  statuses(seat: Seat) {
    return fighterAt(this.state.fighters, seat).statuses.map((id) => ({
      id,
      rule: this.rules.statuses[id],
    }));
  }

  blocked(
    seat: Seat,
    capability: NonNullable<Rulebook["statuses"][string]["block"]>[number],
  ) {
    return this.statuses(seat).some(({ rule }) =>
      rule?.block?.includes(capability),
    );
  }

  canUseCards(seat: Seat) {
    return (
      !fighterAt(this.state.fighters, seat).dead &&
      this.permits(seat, { 种类: "检查用牌" }) &&
      !this.blocked(seat, "cards")
    );
  }

  canUseSkills(seat: Seat) {
    return (
      !fighterAt(this.state.fighters, seat).dead &&
      !this.blocked(seat, "skills")
    );
  }

  skillRestricted(seat: Seat, id: string) {
    return this.state.restrictions?.some(
      (entry) =>
        entry.操作 === "发动普通技" &&
        entry.角色 === instanceId(this, seat) &&
        (entry.对象 === undefined || entry.对象 === id),
    );
  }

  cost(seat: Seat, card: Card) {
    const definition = requireCardRule(this.rules, card.kind, "计算费用");
    if (this.state.freeCards?.[seat]) return 0;
    const template = definition.template;
    let base: number;
    if (template) {
      if ("费用" in template && typeof template.费用 === "number") {
        base = template.费用;
      } else {
        base = 0;
      }
    } else {
      base = definition.cost ?? 0;
    }
    const { adjustment, override } = this.modifiers(seat, {
      种类: "计算费用",
      卡牌: eventCard(this.rules, card.kind),
    });
    return Math.max(0, override ?? base + adjustment);
  }

  canBeTargeted(seat: Seat, card: string) {
    const cardType = requireCardRule(this.rules, card, "检查目标").template
      ?.子类型;
    if (
      this.state.restrictions?.some(
        (entry) =>
          entry.操作 === "成为目标" &&
          entry.角色 === instanceId(this, seat) &&
          entry.子类型 === cardType,
      )
    )
      return false;
    return this.permits(seat, {
      种类: "检查卡牌目标",
      卡牌: eventCard(this.rules, card),
    });
  }

  seatsFrom(first: Seat = 0): Seat[] {
    const count = this.state.fighters.length;
    return this.state.fighters.map((_, offset) => (first + offset) % count);
  }

  modifiers(seat: Seat, event: NumericEvent, target?: Seat) {
    let adjustment = 0;
    let override: number | undefined;
    const sources: { owner: Seat; skill: string }[] = [];
    for (const owner of this.seatsFrom(seat)) {
      if (fighterAt(this.state.fighters, owner).dead) continue;
      for (const skill of this.activeSkillIds(owner)) {
        const result = ruleEffect(
          this,
          owner,
          skill,
          event,
          owner !== seat && owner !== target,
        );
        if (result && "增减" in result) adjustment += result.增减;
        if (result && "设为" in result) override = result.设为;
        if (event.种类 === "计算伤害" && result) {
          if ("设为" in result) {
            sources.length = 0;
            sources.push({ owner, skill });
          } else if (
            "增减" in result &&
            result.增减 &&
            override === undefined
          ) {
            sources.push({ owner, skill });
          }
        }
      }
    }
    return { adjustment, override, sources };
  }

  extraTargetDistance(seat: Seat, card: Card) {
    const { adjustment, override } = this.modifiers(seat, {
      种类: "计算额外目标距离",
      卡牌: eventCard(this.rules, card.kind),
    });
    return override ?? -1 + adjustment;
  }

  extraTargetCount(seat: Seat, card: Card) {
    const { adjustment, override } = this.modifiers(seat, {
      种类: "计算额外目标数",
      卡牌: eventCard(this.rules, card.kind),
    });
    return Math.max(0, override ?? adjustment);
  }

  distance(seat: Seat, target: Seat, card?: Card) {
    if (seat === target) return 1;
    const living = this.seatsFrom(seat).filter(
      (position) => !fighterAt(this.state.fighters, position).dead,
    );
    const offset = living.indexOf(target);
    const base = offset < 0 ? 1 : Math.min(offset, living.length - offset);
    const { adjustment, override } = this.modifiers(
      seat,
      {
        种类: "计算距离",
        从: instanceId(this, seat),
        目标: instanceId(this, target),
        卡牌: card ? eventCard(this.rules, card.kind) : undefined,
      },
      target,
    );
    const fixed = this.state.distances?.[`${seat}:${target}`];
    return Math.max(1, override ?? fixed ?? base + adjustment);
  }

  range(seat: Seat, card?: Card) {
    const weapon = this.pile(seat, equipmentZone).find(
      (card) =>
        requireCardRule(this.rules, card.kind, "查询装备").template?.子类型 ===
        "武器牌",
    );
    const template =
      weapon && requireCardRule(this.rules, weapon.kind, "查询装备").template;
    const range = template?.子类型 === "武器牌" ? template.攻击范围 : 1;
    const { adjustment, override } = this.modifiers(seat, {
      种类: "计算攻击范围",
      角色: instanceId(this, seat),
      卡牌: card ? eventCard(this.rules, card.kind) : undefined,
    });
    return Math.max(
      1,
      override ?? range + adjustment + (this.state.extraRanges?.[seat] ?? 0),
    );
  }

  get turnNumber() {
    return (
      this.state.turnNumber ??
      (this.state.round - 1) * this.state.fighters.length + this.state.turn + 1
    );
  }

  get phaseId() {
    return `${this.turnNumber}:${this.state.phase}`;
  }

  get currentPhase() {
    return this.state.phase;
  }

  get activeSeat() {
    return this.state.turn;
  }

  get availableCards() {
    return this.state.deck.length + this.state.discard.length;
  }

  get livingCount() {
    return this.state.fighters.filter((fighter) => !fighter.dead).length;
  }

  get previousCard(): Readonly<Card> | undefined {
    return this.state.previous;
  }

  fighter(seat: Seat): Readonly<Pick<Fighter, "hp" | "ap">> & {
    readonly hand: readonly Card[];
  } {
    return fighterAt(this.state.fighters, seat);
  }

  pile(seat: Seat, name: string): readonly Card[] {
    return fighterAt(this.state.fighters, seat).piles[name] ?? [];
  }

  placeInPile(seat: Seat, name: string, card: Card) {
    const piles = fighterAt(this.state.fighters, seat).piles;
    piles[name] ??= [];
    piles[name].push(card);
  }

  usedSkill(id: string) {
    return this.state.used.includes(id);
  }

  markSkillUsed(id: string) {
    this.state.used.push(id);
    this.recordActivation(this.activeSeat, id);
  }

  recordActivation(
    seat: Seat,
    skill: string,
    period = {
      phase: this.phaseId,
      turn: this.turnNumber,
      round: this.state.round,
    },
    cards?: string[],
  ) {
    this.state.activations ??= [];
    this.state.activations.push({ seat, skill, ...period, cards });
  }

  spendAP(seat: Seat, amount: number) {
    fighterAt(this.state.fighters, seat).ap -= amount;
  }

  payForCard(seat: Seat, card: Card, cost?: number) {
    if (this.state.freeCards?.[seat]) this.state.freeCards[seat]--;
    else this.spendAP(seat, cost ?? this.cost(seat, card));
  }

  giveCards(seat: Seat, cards: readonly Card[]) {
    fighterAt(this.state.fighters, seat).hand.push(...cards);
    if (cards.length)
      queueSkillTriggers(
        this,
        {
          种类: "牌移动后",
          角色: instanceId(this, seat),
          区域: "手牌区",
          牌: cards.map(cardId),
        },
        this.seatsFrom(seat),
      );
  }

  returnToDeck(cards: readonly Card[], position: "top" | "bottom") {
    if (position === "top") this.state.deck.unshift(...cards);
    else this.state.deck.push(...cards);
  }

  attack(hit: Hit) {
    this.push({ kind: "attack", hit });
  }

  damage(hit: Hit) {
    this.push({ kind: "hit", hit });
  }

  continueDefense(hit: Hit) {
    this.push({ kind: "defend", hit });
  }

  judge(remaining: number, judgment: Judgment) {
    this.push({ kind: "judge", remaining, judgment });
  }

  phase(value: State["phase"]) {
    this.state.phase = value;
    const skips = this.state.skippedPhases?.[this.activeSeat];
    const index = skips?.indexOf(phases[value]) ?? -1;
    if (index >= 0 && skips) {
      skips.splice(index, 1);
      return false;
    }
    this.log(
      {
        kind: "phase",
        character: this.characterRef(this.state.turn),
        phase: value,
      },
      [this.state.turn],
    );
    return true;
  }

  played(
    source: Seat,
    [first, ...rest]: [Seat, ...Seat[]],
    face: Card,
    conversion?: { skill: string; materials: Card[] },
  ): Extract<EventMessage, { kind: "played" | "convertedUse" }> {
    const characters: [CharacterRef, ...CharacterRef[]] = [
      this.characterRef(first),
      ...rest.map((seat) => this.characterRef(seat)),
    ];
    const common = { character: this.characterRef(source), characters, face };
    return conversion
      ? {
          kind: "convertedUse",
          ...common,
          skill: conversion.skill,
          materials: conversion.materials,
        }
      : { kind: "played", ...common };
  }

  logUse(
    source: Seat,
    targets: [Seat, ...Seat[]],
    face: Card,
    conversion?: { skill: string; materials: Card[] },
  ) {
    const message = this.played(source, targets, face, conversion);
    const seats = [source, ...targets];
    if (message.kind === "convertedUse") this.logConversion(message, seats);
    else this.log(message, seats);
  }

  logConversion(
    message: Extract<
      EventMessage,
      { kind: "convertedUse" | "convertedResponse" }
    >,
    seats: Seat[],
  ) {
    const { character, skill } = message;
    const id = this.log({ kind: "skillActivated", character, skill }, seats);
    this.withActivation(id, () => this.log(message, seats));
  }

  log(message: EventMessage, seats?: Seat[], cards?: Card[]) {
    const id = this.state.nextEvent++;
    this.events.push({
      ...this.attribution,
      id,
      message,
      ...(seats?.length ? { seats: [...seats] } : {}),
      ...(cards?.length ? { cards } : {}),
    });
    return id;
  }

  finish(
    result: NonNullable<State["result"]>,
    reason: FinishReason,
    seat?: Seat,
  ) {
    const pending = this.state.decision;
    if (pending?.handler.kind === "replaceEquipment")
      this.state.discard.push(pending.handler.card);
    for (const frame of this.state.stack) {
      if (frame.kind === "judgeResult") this.state.discard.push(frame.card);
    }
    if (result === "victory" && !objectiveMet(this)) {
      result = "defeat";
      reason = { kind: "missingObjective" };
    }
    this.transition({ result, stack: [] });
    this.recordTrace({ kind: "finish", result });
    this.log(
      { kind: "finished", result, reason },
      seat === undefined ? undefined : [seat],
    );
  }

  take(count: number) {
    const state = this.state;
    if (state.deck.length + state.discard.length < count) {
      this.finish("draw", { kind: "deckExhausted" });
      return [];
    }
    if (state.deck.length < count) {
      shuffle(state, state.discard);
      state.deck.push(...state.discard.splice(0));
      this.log({ kind: "reshuffled" });
    }
    return state.deck.splice(0, count);
  }

  draw(seat: Seat, count: number, source?: { skill: string; seat: Seat }) {
    if (!count) return;
    const drawn = this.take(count);
    if (drawn.length) {
      this.giveCards(seat, drawn);
      const character = this.characterRef(seat);
      if (source)
        this.log(
          {
            kind: "skillDraw",
            character: this.characterRef(source.seat),
            skill: source.skill,
            opponent: character,
            count: drawn.length,
          },
          [source.seat, seat],
        );
      else this.log({ kind: "drew", character, count: drawn.length }, [seat]);
    }
  }

  remove(seat: Seat, ids: number[]) {
    const fighter = fighterAt(this.state.fighters, seat);
    const removed = fighter.hand.filter((card) => ids.includes(card.id));
    fighter.hand = fighter.hand.filter((card) => !ids.includes(card.id));
    this.state.discard.push(...removed);
    return removed;
  }

  heal(seat: Seat, amount: number) {
    const fighter = fighterAt(this.state.fighters, seat);
    const healed = Math.min(amount, this.limit(seat, "HP") - fighter.hp);
    if (healed <= 0) return;
    fighter.hp += healed;
    this.log(
      {
        kind: "healed",
        character: this.characterRef(seat),
        amount: healed,
      },
      [seat],
    );
    queueSkillTriggers(
      this,
      { 种类: "回复生命点数后", 角色: instanceId(this, seat), 点数: healed },
      [seat],
    );
  }

  restoreAP(seat: Seat, amount: number) {
    const fighter = fighterAt(this.state.fighters, seat);
    const restored = Math.min(amount, this.limit(seat, "AP") - fighter.ap);
    fighter.ap += restored;
    this.log(
      {
        kind: "restored",
        character: this.characterRef(seat),
        amount: restored,
      },
      [seat],
    );
  }

  clearStatus(seat: Seat, status: string) {
    const fighter = fighterAt(this.state.fighters, seat);
    if (!fighter.statuses.includes(status)) return false;
    fighter.statuses = fighter.statuses.filter((value) => value !== status);
    this.log(
      {
        kind: "statusCleared",
        character: this.characterRef(seat),
        status,
      },
      [seat],
    );
    return true;
  }

  limit(seat: Seat, attribute: "HP" | "AP") {
    const fighter = fighterAt(this.state.fighters, seat);
    return attribute === "HP"
      ? (fighter.hpLimit ?? this.character(seat).hp)
      : (fighter.apLimit ?? this.character(seat).ap);
  }

  changePoints(seat: Seat, point: string, amount: number) {
    const { points } = fighterAt(this.state.fighters, seat);
    if (
      !Object.hasOwn(this.rules.points, point) ||
      !Number.isSafeInteger(amount)
    )
      throw new Error("无效的积分变动");
    const previous = points[point] ?? 0;
    const change = Math.max(-previous, amount);
    if (!change) return;
    points[point] = previous + change;
    this.log(
      {
        kind: change > 0 ? "pointsGained" : "pointsLost",
        character: this.characterRef(seat),
        point,
        count: Math.abs(change),
      },
      [seat],
    );
    if (change < 0)
      queueSkillTriggers(
        this,
        {
          种类: "失去积分",
          角色: instanceId(this, seat),
          名称: point,
          数量: -change,
        },
        [seat],
      );
  }

  spendPoints(seat: Seat, point: string, cost: number) {
    if ((fighterAt(this.state.fighters, seat).points[point] ?? 0) < cost)
      return false;
    this.changePoints(seat, point, -cost);
    return true;
  }

  status(seat: Seat, status: string) {
    if (
      !Object.hasOwn(this.rules.statuses, status) ||
      status === this.rules.rescueStatus
    )
      throw new Error(`不能直接进入状态：${status}`);
    const fighter = fighterAt(this.state.fighters, seat);
    if (fighter.statuses.includes(status)) return;
    fighter.statuses.push(status);
    this.log(
      {
        kind: "statusApplied",
        character: this.characterRef(seat),
        status,
      },
      [seat],
    );
    queueSkillTriggers(
      this,
      {
        种类: "进入状态",
        角色: instanceId(this, seat),
        状态: status,
      },
      [seat],
    );
  }

  discardHandAndEquipment(seat: Seat) {
    this.discardCards(
      seat,
      fighterAt(this.state.fighters, seat).hand.splice(0),
    );
    this.discardEquipment(seat);
  }

  discardEquipment(seat: Seat) {
    delete fighterAt(this.state.fighters, seat).wingSlots;
    const equipment = fighterAt(this.state.fighters, seat).piles.装备区;
    if (equipment) {
      const removed = equipment.splice(0);
      this.discardCards(seat, removed);
      for (const card of removed) this.equipmentChanged(seat, card, "失去装备");
    }
  }

  die(seat: Seat, source?: Seat) {
    const fighter = fighterAt(this.state.fighters, seat);
    if (fighter.dead) return;
    fighter.dead = true;
    this.discardCards(seat, fighter.hand.splice(0));
    for (const cards of Object.values(fighter.piles))
      this.discardCards(seat, cards.splice(0));
    this.log(
      { kind: "died", character: this.characterRef(seat) },
      source === undefined ? [seat] : [seat, source],
    );
    const mode = this.rules.mode;
    const result = outcome(this, seat) ?? mode.defeat?.[seat];
    if (result) {
      this.finish(
        result,
        { kind: "died", character: this.characterRef(seat) },
        seat,
      );
    } else {
      onDeath(this, seat, source);
    }
  }
}
