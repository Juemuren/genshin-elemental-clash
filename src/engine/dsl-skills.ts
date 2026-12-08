import type { EffectContext, Event } from "../../data/dsl";
import { suitCodes } from "../../data/encoding";
import { pass, type Resolution, selectCards } from "./core";
import {
  cardId,
  characterId,
  effectContext,
  guardedEffectContext,
  pay,
  readContext,
  scoped,
  targetsFor,
} from "./dsl";
import { suspended } from "./dsl-operations";
import type { DslRun, Offer, Seat } from "./types";

function activation(game: Resolution, seat: Seat, id: string, event?: Event) {
  const template = game.rules.skills[id].template;
  if (!template?.发动) return;
  const context = readContext(game, seat, event, undefined, id);
  if (
    template.类型 === "限定技" &&
    game.state.activations?.some(
      (entry) => entry.seat === seat && entry.skill === id,
    )
  )
    return;
  if (!template.触发(context)) return;
  const condition = template.目标(context);
  const candidates = targetsFor(game, condition);
  if (candidates.length < condition.至少) return;
  const targets = candidates.slice(0, condition.至多);
  const { 牌, 行动点数 = 0 } = template.发动(context);
  if (牌 && (!Number.isSafeInteger(牌.数量) || 牌.数量 < 0)) return;
  const ap = game.state.fighters[seat].ap;
  const variable = typeof 行动点数 !== "number";
  const { 最少, 最多 } =
    typeof 行动点数 === "number"
      ? { 最少: 行动点数, 最多: 行动点数 }
      : 行动点数;
  const maximum = Math.min(最多, ap);
  if (
    !Number.isSafeInteger(最少) ||
    !Number.isSafeInteger(最多) ||
    最少 < 0 ||
    maximum < 最少
  )
    return;
  const amounts = Array.from(
    { length: maximum - 最少 + 1 },
    (_, index) => 最少 + index,
  );
  const cardPool = 牌
    ? scoped(game, { 持有者: context.自己, 区域列表: 牌.区域列表 })
    : [];
  const suit = 牌?.花色 && suitCodes[牌.花色];
  const eligibleCards = suit
    ? cardPool.filter((card) => card.suit === suit)
    : cardPool;
  const groups =
    牌?.要求 === "同花色"
      ? Object.values(suitCodes).map((suit) => ({
          suit,
          cards: eligibleCards.filter((card) => card.suit === suit),
        }))
      : [{ suit: undefined, cards: eligibleCards }];
  const choices = groups.filter(({ cards }) => cards.length >= (牌?.数量 ?? 0));
  if (!choices.length) return;
  return {
    template,
    targets,
    choices,
    amounts,
    variable,
    cards: 牌,
  };
}

export function skillOffers(game: Resolution, seat: Seat, id: string): Offer[] {
  const available = activation(game, seat, id);
  if (!available) return [];
  return available.amounts.flatMap((count) =>
    available.choices.map(
      ({ suit, cards }): Offer => ({
        key: [
          id,
          ...(available.variable ? [count] : []),
          ...(suit ? [suit] : []),
        ].join("-"),
        label: available.variable
          ? { kind: "skillApOption", skill: id, count }
          : suit
            ? { kind: "skillSuitOption", skill: id, suit }
            : { kind: "skill", skill: id },
        action: available.variable
          ? { kind: "skill", skill: id, cards: [], count }
          : { kind: "skill", skill: id, cards: [] },
        selection: available.cards && selectCards(cards, available.cards.数量),
      }),
    ),
  );
}

export function applyRuleEffect(
  game: Resolution,
  seat: Seat,
  skill: string,
  event: Event,
  operations: Pick<EffectContext, "修改数值"> | Pick<EffectContext, "禁止操作">,
) {
  const template = game.rules.skills[skill].template;
  if (!template || template.发动) return;
  const result = template.效果(
    guardedEffectContext(game, seat, event, skill, operations, () => {
      throw new Error("数值与权限事件只允许修正当前判定");
    }),
  );
  if (result) {
    void result.catch(() => {});
    throw new Error("数值与权限修正必须同步完成");
  }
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
  if (!template || template.发动) return;
  const finish = (error: unknown) => {
    if (error !== operationRequested) throw error;
    onMatch();
  };
  try {
    const pending = template.效果(
      guardedEffectContext(game, seat, event, skill, {}, () => {
        throw operationRequested;
      }),
    );
    if (pending)
      game.runDsl(() => pending.catch(finish), effectContext(game, seat));
  } catch (error) {
    finish(error);
  }
}

function prepareSkill(game: Resolution, seat: Seat, id: string) {
  game.rules.mode.revealSkill?.(game, seat, id);
  return !game.state.result;
}

function startSkillRun(
  game: Resolution,
  run: Omit<DslRun, "kind" | "period" | "results">,
) {
  runDslSkill(game, {
    ...run,
    kind: "dslRun",
    period: {
      phase: game.phaseId,
      turn: game.turnNumber,
      round: game.state.round,
    },
    results: [],
  });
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
  if (template && !template.发动) {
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
  const { template: activated, targets } = available;
  const amount = available.variable ? count : available.amounts[0];
  if (amount === undefined || !available.amounts.includes(amount)) return;
  const matching = available.choices.find(({ cards }) =>
    selected.every((id) => cards.some((card) => card.id === id)),
  );
  if (
    !matching ||
    selected.length !== (available.cards?.数量 ?? 0) ||
    new Set(selected).size !== selected.length
  )
    return;
  if (!prepareSkill(game, seat, id)) return;
  const cards = selected.flatMap((id) =>
    matching.cards.filter((card) => card.id === id).map(cardId),
  );
  pay(
    game,
    seat,
    ...(available.cards?.去向 === "弃牌堆"
      ? [{ 种类: "弃置牌", 牌: cards } as const]
      : []),
    { 种类: "减少行动点数", 角色: characterId(game, seat), 点数: amount },
  );
  if (activated.类型 === "限定技") game.spendLimited(seat);
  startSkillRun(game, {
    seat,
    skill: id,
    event,
    selected,
    targets: chosen ?? targets,
    count,
    activation: {
      牌: available.cards?.去向 === "弃牌堆" ? [] : cards,
      行动点数: amount,
    },
  });
}

export function runDslSkill(game: Resolution, run: DslRun) {
  const { seat, skill, event, selected, targets } = run;
  const template = game.rules.skills[skill].template;
  const effect = template?.效果;
  if (!effect) return;
  const completed = () => {
    if (!run.declined && !game.state.result)
      game.recordActivation(seat, skill, run.period);
  };
  const failed = (reason: unknown) => {
    if (reason !== suspended) throw reason;
  };
  try {
    const pending = effect(
      effectContext(game, seat, { event, skill, selected, targets, run }),
      {
        ...(run.activation ?? { 牌: [], 行动点数: run.count ?? 0 }),
        目标: targets.map((target) => characterId(game, target)),
      },
    );
    if (pending)
      game.runDsl(
        () => pending.then(completed, failed),
        effectContext(game, seat),
      );
    else completed();
  } catch (error) {
    failed(error);
  }
}

export function queueSkillTriggers(
  game: Resolution,
  event: Event,
  seats: readonly Seat[],
) {
  for (const seat of [...seats].reverse()) {
    for (const skill of [...game.skillIds(seat)].reverse()) {
      if (game.rules.skills[skill].template)
        game.state.stack.push({ kind: "skillTrigger", seat, skill, event });
    }
  }
}

export function triggerSkill(
  game: Resolution,
  seat: Seat,
  id: string,
  event: Event,
) {
  if (!game.canUseSkills(seat) || !game.skillIds(seat).includes(id)) return;
  const template = game.rules.skills[id].template;
  if (template && !template.发动) {
    probeEffect(game, seat, id, event, () => {
      if (
        template.类型 === "锁定技" &&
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
    });
    return;
  }
  const available = activation(game, seat, id, event);
  if (!available) return;
  const label = { kind: "skill", skill: id } as const;
  const replacement =
    event.种类 === "判定结果生效前" &&
    available.cards?.数量 === 1 &&
    !available.cards.去向 &&
    !available.variable;
  const matchingSuit =
    event.种类 === "伤害结算前" && available.cards?.要求 === "同花色";
  const options = replacement
    ? available.choices.flatMap(({ cards }) =>
        cards.map((card) => ({
          id: `card-${card.id}`,
          label: { kind: "card", face: card } as const,
          responseCard: card.id,
        })),
      )
    : available.amounts.flatMap((count) =>
        available.choices.map(({ suit, cards }) => ({
          id: available.variable
            ? `ap-${count}-${suit ?? ""}`
            : (suit ?? "activate"),
          label: available.variable
            ? ({ kind: "skillApOption", skill: id, count } as const)
            : suit
              ? ({ kind: "skillSuitOption", skill: id, suit } as const)
              : label,
          selection:
            available.cards && selectCards(cards, available.cards.数量),
        })),
      );
  game.state.decision = {
    seat,
    title: replacement
      ? { kind: "replaceJudgmentPrompt", skill: id }
      : matchingSuit && available.cards
        ? {
            kind: "matchingSuitDefensePrompt",
            skill: id,
            required: available.cards.数量,
            amount: event.点数,
          }
        : label,
    activationSkill: id,
    options: [...options, pass],
    handler: { kind: "dslSkill", skill: id, event, targets: available.targets },
  };
}
