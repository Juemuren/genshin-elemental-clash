import type { Rulebook } from "./rules";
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

export const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);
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

export function shuffle<T>(state: State, items: T[]) {
  for (let i = items.length - 1; i > 0; i--) {
    state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((state.seed / 4294967296) * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
}

export function cardCost(rules: Rulebook, fighter: Fighter, card: Card) {
  const definition = rules.cards[card.kind];
  return Math.max(
    0,
    rules.characters[fighter.character].skills.reduce(
      (cost, id) =>
        cost + (rules.skills[id].costModifier?.(fighter, definition) ?? 0),
      definition.cost,
    ),
  );
}

export class Resolution {
  readonly events: GameEvent[] = [];
  readonly state: State;
  readonly rules: Rulebook;

  constructor(state: State, rules: Rulebook) {
    this.state = state;
    this.rules = rules;
  }

  character(seat: Seat) {
    return this.rules.characters[this.state.fighters[seat].character];
  }

  characterId(seat: Seat) {
    return this.state.fighters[seat].character;
  }

  skills(seat: Seat) {
    return this.character(seat).skills.map((id) => this.rules.skills[id]);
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
      rule.block?.includes(capability),
    );
  }

  canUseCards(seat: Seat) {
    return (
      !this.state.fighters[seat].dead &&
      !this.skills(seat).some((skill) => skill.forbidCards) &&
      !this.blocked(seat, "cards")
    );
  }

  canUseSkills(seat: Seat) {
    return !this.state.fighters[seat].dead && !this.blocked(seat, "skills");
  }

  cost(seat: Seat, card: Card) {
    return cardCost(this.rules, this.state.fighters[seat], card);
  }

  distance(seat: Seat, target: Seat) {
    const base = seat === target ? 1 : this.state.fighters.length - 1;
    return Math.max(
      1,
      this.skills(seat).reduce(
        (distance, skill) =>
          distance + (skill.distanceModifier?.(this, seat, target) ?? 0),
        base,
      ),
    );
  }

  range(seat: Seat) {
    return Math.max(
      1,
      this.skills(seat).reduce(
        (range, skill) =>
          range + (skill.rangeModifier?.(this.state.fighters[seat]) ?? 0),
        1,
      ),
    );
  }

  runEffect(frame: EffectFrame, answer?: Answer) {
    this.rules.effects[frame.id].run(this, frame, answer);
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
    this.log({
      kind: "phase",
      character: this.characterId(this.state.turn),
      phase: value,
    });
  }

  log(message: GameMessage) {
    this.events.push({ id: this.state.nextEvent++, message });
  }

  finish(result: NonNullable<State["result"]>, reason: GameMessage) {
    const pending = this.state.decision;
    if (pending?.preview) this.state.deck.unshift(...pending.preview);
    if (pending?.heldJudgment) this.state.discard.push(pending.heldJudgment);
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
  }

  die(seat: Seat) {
    const fighter = this.state.fighters[seat];
    fighter.dead = true;
    this.remove(
      seat,
      fighter.hand.map((card) => card.id),
    );
    this.log({ kind: "died", character: this.characterId(seat) });
    this.finish(this.rules.mode.defeat[seat], {
      kind: "died",
      character: this.characterId(seat),
    });
  }
}
