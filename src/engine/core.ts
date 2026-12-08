import type { EffectContext, 规则事件 } from "../../data/dsl";
import { characterId as instanceId, phases } from "./dsl";
import { applyRuleEffect, queueSkillTriggers } from "./dsl-skills";
import { isAttack, type Rulebook } from "./rules";
import type {
  Action,
  Answer,
  Card,
  Decision,
  EffectFrame,
  Fighter,
  GameEvent,
  GameMessage,
  Hit,
  Judgment,
  Offer,
  Seat,
  Selection,
  State,
} from "./types";

export const pass = { id: "pass", label: { kind: "pass" } } as const;
export function selectCards(cards: readonly Card[], count: number): Selection {
  return { cards: cards.map((card) => card.id), count };
}

function selectable(offer: Offer, action: Action) {
  const ids = "cards" in action ? action.cards : [];
  const base = "cards" in action ? { ...action, cards: [] } : action;
  if (JSON.stringify(base) !== JSON.stringify(offer.action)) return false;
  const selection = offer.selection;
  return selection
    ? ids.length === selection.count &&
        new Set(ids).size === ids.length &&
        ids.every((id) => selection.cards.includes(id))
    : ids.length === 0;
}

export function isLegal(offers: Offer[], action: Action) {
  return offers.some((offer) => selectable(offer, action));
}

export function shuffle<T>(state: Pick<State, "seed">, items: T[]) {
  for (let i = items.length - 1; i > 0; i--) {
    state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((state.seed / 4294967296) * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
}

type NumericEvent = Extract<
  规则事件,
  { 种类: "计算费用" | "计算距离" | "计算攻击范围" | "计算额外目标距离" }
>;
type PermissionEvent = Exclude<规则事件, NumericEvent>;

function eventCard(rules: Rulebook, card: string): 规则事件["卡牌"] {
  const definition = rules.cards[card];
  return {
    名称: card,
    子类型: definition.template?.子类型,
    是攻击牌: isAttack(definition),
  };
}

const equipmentZone = "装备区";

function ownedSkills(rules: Rulebook, fighter: Fighter) {
  const equipmentSkills = (fighter.piles[equipmentZone] ?? []).flatMap(
    (card) => {
      const template = rules.cards[card.kind].template;
      return template?.类型 === "装备牌" ? template.技能 : [];
    },
  );
  return [
    ...new Set([
      ...rules.characters[fighter.character].skills,
      ...equipmentSkills,
    ]),
  ];
}

export class Resolution {
  readonly events: GameEvent[] = [];
  readonly state: State;
  readonly rules: Rulebook;
  pending?: Promise<void>;
  constructor(state: State, rules: Rulebook) {
    this.state = state;
    this.rules = rules;
  }

  character(seat: Seat) {
    return this.rules.characters[this.state.fighters[seat].character];
  }

  characterId(seat: Seat) {
    return (
      this.rules.mode.displayName?.(this, seat) ??
      this.state.fighters[seat].character
    );
  }

  skillIds(seat: Seat) {
    return ownedSkills(this.rules, this.state.fighters[seat]);
  }

  activeSkillIds(seat: Seat) {
    return this.skillIds(seat).filter(
      (id) =>
        this.rules.skills[id].template?.类型 !== "锁定技" ||
        (this.rules.mode.mandatorySkill?.(this, seat, id) ?? true),
    );
  }

  skills(seat: Seat) {
    return this.activeSkillIds(seat).map((id) => this.rules.skills[id]);
  }

  permits(seat: Seat, event: PermissionEvent) {
    let permitted = true;
    for (const skill of this.activeSkillIds(seat)) {
      applyRuleEffect(this, seat, skill, event, {
        禁止操作: () => {
          permitted = false;
        },
      });
      if (!permitted) break;
    }
    return permitted;
  }

  canEquip(seat: Seat) {
    return this.permits(seat, { 种类: "检查装备" });
  }

  equip(seat: Seat, card: Card) {
    const template = this.rules.cards[card.kind].template;
    if (template?.类型 !== "装备牌" || !this.canEquip(seat)) return;
    const fighter = this.state.fighters[seat];
    fighter.piles[equipmentZone] ??= [];
    const equipment = fighter.piles[equipmentZone];
    const matching = equipment.filter(
      (entry) =>
        this.rules.cards[entry.kind].template?.子类型 === template.子类型,
    );
    if (matching.length >= (template.子类型 === "翅膀牌" ? 2 : 1)) {
      this.state.discard.push(
        ...equipment.splice(equipment.indexOf(matching[0]), 1),
      );
    }
    equipment.push(card);
  }

  statuses(seat: Seat) {
    return this.state.fighters[seat].statuses.map((id) => ({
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
      !this.state.fighters[seat].dead &&
      this.permits(seat, { 种类: "检查用牌" }) &&
      !this.blocked(seat, "cards")
    );
  }

  canUseSkills(seat: Seat) {
    return !this.state.fighters[seat].dead && !this.blocked(seat, "skills");
  }

  cost(seat: Seat, card: Card) {
    const definition = this.rules.cards[card.kind];
    const template = definition.template;
    const base = template
      ? "费用" in template && typeof template.费用 === "number"
        ? template.费用
        : 0
      : (definition.cost ?? 0);
    const { adjustment, override } = this.modifiers(seat, {
      种类: "计算费用",
      卡牌: eventCard(this.rules, card.kind),
    });
    return Math.max(0, override ?? base + adjustment);
  }

  canBeTargeted(seat: Seat, card: string) {
    return this.permits(seat, {
      种类: "检查卡牌目标",
      卡牌: eventCard(this.rules, card),
    });
  }

  seatsFrom(first: Seat = 0): Seat[] {
    const count = this.state.fighters.length;
    return this.state.fighters.map((_, offset) => (first + offset) % count);
  }

  modifiers(seat: Seat, event: NumericEvent) {
    let adjustment = 0;
    let override: number | undefined;
    for (const skill of this.activeSkillIds(seat)) {
      applyRuleEffect(this, seat, skill, event, {
        修改数值(value) {
          if (typeof value === "number") adjustment += value;
          else override = value.设为;
        },
      });
    }
    return { adjustment, override };
  }

  extraTargetDistance(seat: Seat, card: Card) {
    const { adjustment, override } = this.modifiers(seat, {
      种类: "计算额外目标距离",
      卡牌: eventCard(this.rules, card.kind),
    });
    return override ?? -1 + adjustment;
  }

  distance(seat: Seat, target: Seat, card?: Card) {
    const living = this.seatsFrom(seat).filter(
      (position) => !this.state.fighters[position].dead,
    );
    const offset = living.indexOf(target);
    const base = offset < 0 ? 1 : Math.min(offset, living.length - offset);
    const { adjustment, override } = this.modifiers(seat, {
      种类: "计算距离",
      目标: instanceId(this, target),
      卡牌: card ? eventCard(this.rules, card.kind) : undefined,
    });
    const fixed = this.state.distances?.[`${seat}:${target}`];
    return Math.max(1, override ?? fixed ?? base + adjustment);
  }

  range(seat: Seat) {
    const weapon = this.pile(seat, equipmentZone).find(
      (card) => this.rules.cards[card.kind].template?.子类型 === "武器牌",
    );
    const template = weapon && this.rules.cards[weapon.kind].template;
    const range = template?.子类型 === "武器牌" ? template.攻击范围 : 1;
    const { adjustment, override } = this.modifiers(seat, {
      种类: "计算攻击范围",
    });
    return Math.max(1, override ?? range + adjustment);
  }

  runDsl(
    effect: (context: EffectContext) => void | Promise<void>,
    context: EffectContext,
  ) {
    const pending = effect(context);
    if (pending) {
      this.pending = this.pending
        ? Promise.all([this.pending, pending]).then(() => {})
        : pending;
    }
  }

  runEffect(frame: EffectFrame, answer?: Answer) {
    this.rules.effects[frame.id].run(this, frame, answer);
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

  fighter(seat: Seat): Readonly<Pick<Fighter, "hp" | "ap" | "limited">> & {
    readonly hand: readonly Card[];
  } {
    return this.state.fighters[seat];
  }

  pile(seat: Seat, name: string): readonly Card[] {
    return this.state.fighters[seat].piles[name] ?? [];
  }

  placeInPile(seat: Seat, name: string, card: Card) {
    const piles = this.state.fighters[seat].piles;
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
  ) {
    this.state.activations ??= [];
    this.state.activations.push({ seat, skill, ...period });
  }

  spendAP(seat: Seat, amount: number) {
    this.state.fighters[seat].ap -= amount;
  }

  spendLimited(seat: Seat) {
    this.state.fighters[seat].limited--;
  }

  giveCards(seat: Seat, cards: readonly Card[]) {
    this.state.fighters[seat].hand.push(...cards);
  }

  returnToDeck(cards: readonly Card[], position: "top" | "bottom") {
    if (position === "top") this.state.deck.unshift(...cards);
    else this.state.deck.push(...cards);
  }

  ask(decision: Omit<Decision, "handler">, continuation: EffectFrame) {
    this.state.decision = { ...decision, handler: continuation };
  }

  askToActivate(seat: Seat, skill: string, continuation: EffectFrame) {
    const label = { kind: "skill", skill } as const;
    this.ask(
      {
        seat,
        activationSkill: skill,
        title: label,
        options: [{ id: "activate", label }, pass],
      },
      continuation,
    );
  }

  attack(hit: Hit) {
    this.state.stack.push({ kind: "attack", hit });
  }

  damage(hit: Hit) {
    this.state.stack.push({ kind: "hit", hit });
  }

  continueDefense(hit: Hit) {
    this.state.stack.push({ kind: "defend", hit });
  }

  judge(remaining: number, judgment: Judgment) {
    this.state.stack.push({ kind: "judge", remaining, judgment });
  }

  resolveJudgment(judgment: Judgment, card: Card) {
    this.state.stack.push({ kind: "judgeResult", judgment, card });
  }

  replaceJudgment(seat: Seat, card: Card, replacement: number) {
    const [result] = this.remove(seat, [replacement]);
    if (!result) return card;
    this.state.discard.pop();
    this.state.discard.push(card);
    return result;
  }

  phase(value: State["phase"]) {
    this.state.phase = value;
    const skips = this.state.skippedPhases?.[this.activeSeat];
    const index = skips?.indexOf(phases[value]) ?? -1;
    if (index >= 0 && skips) {
      skips.splice(index, 1);
      return false;
    }
    this.log({
      kind: "phase",
      character: this.characterId(this.state.turn),
      phase: value,
    });
    return true;
  }

  log(message: GameMessage) {
    this.events.push({ id: this.state.nextEvent++, message });
  }

  finish(result: NonNullable<State["result"]>, reason: GameMessage) {
    const pending = this.state.decision;
    if (pending?.preview && !pending.previewInDeck)
      this.state.deck.unshift(...pending.preview);
    if (pending?.heldJudgment) this.state.discard.push(pending.heldJudgment);
    for (const frame of this.state.stack) {
      if (frame.kind === "judgeResult") this.state.discard.push(frame.card);
    }
    for (const frame of this.state.stack) {
      if (frame.kind === "judgeResult") this.state.discard.push(frame.card);
    }
    this.state.result = result;
    this.state.stack = [];
    delete this.state.decision;
    this.log({ kind: "finished", result, reason });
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

  draw(seat: Seat, count: number) {
    if (!count) return;
    const drawn = this.take(count);
    if (drawn.length) {
      this.state.fighters[seat].hand.push(...drawn);
      this.log({ kind: "drew", character: this.characterId(seat), count });
    }
  }

  remove(seat: Seat, ids: number[]) {
    const fighter = this.state.fighters[seat];
    const removed = fighter.hand.filter((card) => ids.includes(card.id));
    fighter.hand = fighter.hand.filter((card) => !ids.includes(card.id));
    this.state.discard.push(...removed);
    return removed;
  }

  heal(seat: Seat, amount: number) {
    const fighter = this.state.fighters[seat];
    const healed = Math.min(amount, this.character(seat).hp - fighter.hp);
    if (healed <= 0) return;
    fighter.hp += healed;
    this.log({
      kind: "healed",
      character: this.characterId(seat),
      amount: healed,
    });
  }

  restoreAP(seat: Seat, amount: number) {
    const fighter = this.state.fighters[seat];
    const restored = Math.min(amount, this.character(seat).ap - fighter.ap);
    fighter.ap += restored;
    this.log({
      kind: "restored",
      character: this.characterId(seat),
      amount: restored,
    });
  }

  clearStatus(seat: Seat, status: string) {
    const fighter = this.state.fighters[seat];
    if (!fighter.statuses.includes(status)) return false;
    fighter.statuses = fighter.statuses.filter((value) => value !== status);
    this.log({
      kind: "statusCleared",
      character: this.characterId(seat),
      status,
    });
    return true;
  }

  status(seat: Seat, status: string) {
    const fighter = this.state.fighters[seat];
    if (fighter.statuses.includes(status)) return;
    fighter.statuses.push(status);
    this.log({
      kind: "statusApplied",
      character: this.characterId(seat),
      status,
    });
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
    this.remove(
      seat,
      this.state.fighters[seat].hand.map((card) => card.id),
    );
    const equipment = this.state.fighters[seat].piles.装备区;
    if (equipment) this.state.discard.push(...equipment.splice(0));
  }

  die(seat: Seat, source?: Seat) {
    const fighter = this.state.fighters[seat];
    if (fighter.dead) return;
    fighter.dead = true;
    this.remove(
      seat,
      fighter.hand.map((card) => card.id),
    );
    for (const cards of Object.values(fighter.piles))
      this.state.discard.push(...cards.splice(0));
    this.log({ kind: "died", character: this.characterId(seat) });
    const mode = this.rules.mode;
    const result = mode.outcome?.(this, seat) ?? mode.defeat?.[seat];
    if (result) {
      this.finish(result, { kind: "died", character: this.characterId(seat) });
    } else {
      mode.onDeath?.(this, seat, source);
    }
  }
}
