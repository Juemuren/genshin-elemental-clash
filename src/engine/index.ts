import type { SkillTemplate } from "../../data/dsl";
import { applyCard } from "./card-program";
import {
  adjustedDamage,
  afterAttachment,
  applyAttachment,
  applyHit,
  attach,
  attack,
  attackResponse,
  beginHit,
  defend,
  dying,
  reply,
  rescue,
} from "./combat";
import {
  controlOf,
  excessHand,
  snapshotOf,
  type Transition,
  transitionFor,
} from "./control";
import {
  isLegal,
  Resolution,
  selectCards,
  shuffle,
  wingSlotCards,
  withPass,
} from "./core";
import {
  cardAction,
  cardId,
  characterId as instanceId,
  locations,
  pay,
  readContext,
  seatOf,
  targetBounds,
  targetSets,
  targetsFor,
} from "./dsl";
import {
  activateSkill,
  collectSkillChoices,
  convertedCard,
  queueSkillTriggers,
  runCardEffect,
  runDslSkill,
  skillOffers,
  triggerSkill,
  visionElement,
} from "./dsl-skills";
import { resolveReaction, statusDamage } from "./elements";
import { resume } from "./journal";
import { advanceProgram } from "./program";
import type { Rulebook } from "./rules";
import { registerSkills } from "./skills";
import { selectTargets } from "./targets";
import {
  type Action,
  type ActionPrompt,
  type AnswerOption,
  actionSchema,
  type Card,
  type Fighter,
  type Frame,
  type Offer,
  type PreviewZone,
  type Seat,
  type State,
} from "./types";

export type { Action, Offer, State } from "./types";

function playOffers(game: Resolution, seat: Seat): Offer[] {
  if (!game.canUseCards(seat)) return [];
  const player = game.state.fighters[seat];
  const living = game
    .seatsFrom()
    .filter((target) => !game.state.fighters[target].dead);
  return game.state.fighters[seat].hand.flatMap((card) => {
    const template = game.rules.cards[card.kind].template;
    if (template?.类型 === "装备牌") {
      return game.canEquip(seat, card)
        ? [
            {
              key: `card-${card.id}-${seat}`,
              label: { kind: "playCard", face: card },
              action: { kind: "play", card: card.id, target: seat },
            },
          ]
        : [];
    }
    if (player.ap < game.cost(seat, card)) return [];
    const context = readContext(game, seat, undefined, card);
    const action = cardAction(game, seat, card, "使用");
    const legacy = game.rules.cards[card.kind].use?.play;
    const condition = action ? selectTargets(action.目标, context) : undefined;
    const delayed = template?.子类型 === "延时锦囊牌";
    const candidates = condition
      ? targetsFor(game, condition).filter((target) => {
          if (!game.canBeTargeted(target, card.kind)) return false;
          if (!delayed) return true;
          const cards = game.pile(target, "判定区");
          return (
            cards.length < 3 && cards.every((entry) => entry.kind !== card.kind)
          );
        })
      : legacy
        ? living.filter((target) => legacy.canTarget(game, seat, target))
        : [];
    const bounds = condition ? targetBounds(condition) : { 最少: 1, 最多: 1 };
    const extraDistance =
      template && bounds.最少 === 1 && bounds.最多 === 1
        ? game.extraTargetDistance(seat, card)
        : -1;
    const min = bounds.最少;
    const max = delayed
      ? Math.min(bounds.最多, 1)
      : bounds.最多 + (template ? game.extraTargetCount(seat, card) : 0);
    const sets = targetSets(candidates, max + 1).filter(
      (targets) =>
        targets.length >= min &&
        (targets.length <= max ||
          (targets.length === max + 1 &&
            extraDistance >= 0 &&
            targets.some(
              (target) => game.distance(seat, target) === extraDistance,
            ))),
    );
    return sets.flatMap((targets) => {
      const costs =
        template && "费用" in template && template.费用 === "x"
          ? targets.length <= player.ap
            ? [targets.length]
            : []
          : [undefined];
      return costs.map((cost): Offer => {
        const target = targets[0] ?? seat;
        return {
          key: `card-${card.id}-${targets.join("-")}${cost === undefined ? "" : `-${cost}`}`,
          label: { kind: "playCard", face: card },
          action: {
            kind: "play",
            card: card.id,
            target,
            ...(targets.length === 1 ? {} : { targets }),
            ...(cost === undefined ? {} : { cost }),
          },
        };
      });
    });
  });
}

function previewZones(
  game: Resolution,
  preview?: Card[],
): PreviewZone[] | undefined {
  if (!preview?.length) return;
  const ids = new Set(preview.map((card) => card.id));
  const groups: PreviewZone[] = [];
  for (const entry of locations(game)) {
    const cards = entry.cards.filter((c) => ids.has(c.id)).map((c) => c.id);
    if (!cards.length) continue;
    if (!("seat" in entry)) {
      groups.push({ zone: entry.name === "弃牌堆" ? "弃牌堆" : "牌堆", cards });
      continue;
    }
    const zone =
      entry.name === "手牌区" ||
      entry.name === "装备区" ||
      entry.name === "判定区"
        ? entry.name
        : "角色牌上方";
    const name = entry.name !== zone ? entry.name : undefined;
    groups.push({ zone, owner: entry.seat, name, cards });
  }
  return groups;
}

type ActionSet =
  | { prompt?: undefined; offers: Offer[] }
  | { prompt: ActionPrompt; offers: [Offer, ...Offer[]] };

// 附加操作（例如投降）本身不构成决策请求。
function withRequiredOffer(
  [first, ...rest]: Offer[],
  required: Offer,
): [Offer, ...Offer[]] {
  return first ? [first, ...rest, required] : [required];
}

function offersFor(game: Resolution, seat: Seat): ActionSet {
  const { state, rules } = game;
  const control = controlOf(game, "snapshot");
  if (
    control.kind === "finished" ||
    control.kind === "resolving" ||
    !state.fighters[seat] ||
    (state.fighters[seat].dead &&
      (control.kind !== "waiting" || control.decision.seat !== seat))
  )
    return { offers: [] };
  const extra: Offer[] = [];
  if (
    !state.fighters[seat].dead &&
    state.round >= rules.mode.surrenderRound &&
    (rules.mode.canSurrender?.(game, seat) ?? true)
  ) {
    extra.push({
      key: "surrender",
      label: { kind: "surrender" },
      action: { kind: "surrender" },
    });
  }

  if (control.kind === "waiting") {
    const { decision } = control;
    if (decision.seat !== seat) return { offers: extra };
    const zones = decision.options.some((o) => o.selection?.distribution)
      ? undefined
      : previewZones(game, decision.preview);
    const answer = (option: AnswerOption): Offer => {
      const choice =
        decision.handler.kind === "skillChoices"
          ? decision.handler.choices.find(
              (choice) => choice.activationSkill === option.activationSkill,
            )
          : undefined;
      return {
        key: option.id,
        apChoice: option.apChoice,
        activationSkill: option.activationSkill ?? decision.activationSkill,
        preview: choice?.preview,
        previewZones: choice ? previewZones(game, choice.preview) : zones,
        prompt: choice?.title,
        label: option.label,
        responseCard: option.responseCard,
        targets:
          option.targets ??
          (decision.handler.kind === "trickResponse" && option.id !== "pass"
            ? decision.handler.options
                .filter(({ id }) => id === option.id)
                .map(({ target }) => target)
            : undefined),
        selection: option.selection,
        action: { kind: "answer", option: option.id, cards: [] },
      };
    };

    const [first, ...others] = decision.options;
    const hit =
      decision.handler.kind === "guard" ? decision.handler.hit : undefined;
    const offers = withRequiredOffer(extra, answer(first));
    offers.push(...others.map(answer));
    return {
      offers,
      prompt: {
        kind: "answer",
        title: decision.title,
        damageByReduction:
          hit && others.length
            ? [0, 1, 2].map(
                (reduction) =>
                  adjustedDamage(game, hit, Math.max(0, hit.amount - reduction))
                    .amount,
              )
            : undefined,
        activationSkill: decision.activationSkill,
        preview: decision.preview ?? [],
        options: decision.options,
      },
    };
  }
  if (state.turn !== seat) return { offers: extra };
  const { prompt } = control;
  extra.push(...(rules.mode.offers?.(game, seat) ?? []));
  if (state.phase === "play")
    for (const [point, { 出牌阶段: use }] of Object.entries(rules.points)) {
      if (use && (state.fighters[seat].points[point] ?? 0) >= use.消耗)
        extra.push({
          key: point,
          label: { kind: "usePoint", point },
          action: { kind: "point", point },
        });
    }
  let offers: [Offer, ...Offer[]];
  switch (prompt.kind) {
    case "draw":
      offers = withRequiredOffer(extra, {
        key: "draw-0",
        label: { kind: "skipDraw" },
        action: prompt.skip,
      });
      for (let count = 1; count <= state.fighters[seat].ap; count++) {
        offers.push({
          key: `draw-${count}`,
          label: { kind: "draw", count },
          action: { kind: "draw", count },
        });
      }
      break;
    case "play":
      offers = withRequiredOffer(extra, {
        key: "end",
        label: { kind: "endPlay" },
        action: prompt.end,
      });
      offers.push(...playOffers(game, seat));
      break;
    case "discard":
      offers = withRequiredOffer(extra, {
        key: "discard",
        label: { kind: "confirmDiscard" },
        action: { kind: "discard", cards: [] },
        selection: prompt.selection,
      });
      break;
  }
  if (game.canUseSkills(seat)) {
    for (const id of game.skillIds(seat)) {
      const skill = rules.skills[id];
      offers.push(
        ...(skill.offers?.(game, seat) ?? skillOffers(game, seat, id)),
      );
    }
  }
  return { offers, prompt };
}

function changeTurn(game: Resolution) {
  const state = game.state;
  delete state.distances;
  delete state.restrictions;
  delete state.endPhaseEffects;
  delete state.playDamage;
  delete state.freeCards;
  delete state.extraRanges;
  const turn =
    game
      .seatsFrom((state.turn + 1) % state.fighters.length)
      .find((seat) => !state.fighters[seat].dead) ?? state.turn;
  const next = game.rules.mode.nextTurn?.(game) ?? {
    turn,
    round: state.round + Number(turn <= state.turn),
  };
  if (
    game.rules.mode.roundLimit !== undefined &&
    next.round > game.rules.mode.roundLimit
  ) {
    game.finish("defeat", { kind: "roundLimit" });
    return;
  }
  state.lastTurn = state.turn;
  state.turnNumber = game.turnNumber + 1;
  state.turn = next.turn;
  state.round = next.round;
  game.phase("prepare");
  state.stack.push({ kind: "advance" });
}

function advance(game: Resolution) {
  const { state, rules } = game;
  const seat = state.turn;
  const player = state.fighters[seat];
  if (player.dead) {
    changeTurn(game);
    return;
  }
  switch (state.phase) {
    case "prepare":
      state.previous = undefined;
      state.penultimate = undefined;
      state.used = [];
      for (const { id, rule } of game.statuses(seat)) {
        const effect = rule?.beforeTurn;
        if (!effect) continue;
        if (effect !== "跳过回合") {
          state.stack.push({ kind: "advance" });
          statusDamage(game, seat, id, effect, true);
          return;
        }
        game.clearStatus(seat, id);
        game.log({ kind: "skippedTurn", character: game.characterId(seat) }, [
          seat,
        ]);
        changeTurn(game);
        return;
      }
      if (rules.mode.prepare?.(game, seat)) {
        state.stack.push({ kind: "advance" });
        return;
      }
      player.ap = game.limit(seat, "AP");
      state.stack.push({ kind: "advance" });
      if (game.phase("start")) {
        queueSkillTriggers(
          game,
          { 种类: "进入阶段", 角色: instanceId(game, seat), 阶段: "开始阶段" },
          game.seatsFrom(seat),
        );
        for (const skill of game.skills(seat)) {
          skill.onStart?.(game, seat);
          if (state.decision) break;
        }
      }
      break;
    case "start":
      state.stack.push({ kind: "advance" });
      if (game.phase("judgment")) {
        for (const card of [...game.pile(seat, "判定区")].reverse()) {
          state.stack.push({ kind: "delayed", seat, card });
        }
      }
      break;
    case "judgment": {
      if (!game.phase("draw")) beginPlay(game, seat);
      break;
    }
    case "draw":
      beginPlay(game, seat);
      break;
    case "play": {
      if (!game.phase("discard")) {
        state.stack.push({ kind: "advance" });
        break;
      }
      if (!excessHand(game)) state.stack.push({ kind: "advance" });
      break;
    }
    case "discard":
      player.ap = game.limit(seat, "AP");
      state.stack.push({ kind: "advance" });
      if (game.phase("end")) {
        queueSkillTriggers(
          game,
          { 种类: "进入阶段", 角色: instanceId(game, seat), 阶段: "结束阶段" },
          game.seatsFrom(seat),
        );
        for (const effect of state.endPhaseEffects ?? []) {
          const target = seatOf(game, effect.角色);
          const fighter = state.fighters[target];
          if (fighter.dead) continue;
          if ("摸取牌" in effect) game.draw(target, effect.摸取牌);
          if ("增加生命点数" in effect) game.heal(target, effect.增加生命点数);
          if ("增加护盾点数" in effect)
            fighter.sp = Math.min(8, fighter.sp + effect.增加护盾点数);
        }
        delete state.endPhaseEffects;
        for (const [point, { 结束阶段: endPhase }] of Object.entries(
          rules.points,
        )) {
          if (!endPhase || !game.spendPoints(seat, point, endPhase.消耗))
            continue;
          const amount = endPhase.流失生命点数;
          game.state.fighters[seat].hp -= amount;
          game.log(
            {
              kind: "pointHpLost",
              point,
              amount,
              character: game.characterId(seat),
            },
            [seat],
          );
          dying(game, seat);
        }
      }
      break;
    case "end":
      state.stack.push({ kind: "nextTurn" });
      for (const target of game.seatsFrom(seat + 1).reverse()) {
        for (const { id, rule } of game.statuses(target).reverse())
          if (rule?.afterTurn)
            state.stack.push({
              kind: "afterTurnStatus",
              seat: target,
              status: id,
            });
      }
      break;
  }
}

function beginPlay(game: Resolution, seat: Seat) {
  if (!game.phase("play")) {
    game.state.stack.push({ kind: "advance" });
    return;
  }
  if (game.state.fighters[seat].dead) finishPlay(game);
  queueSkillTriggers(
    game,
    {
      种类: "进入阶段",
      角色: instanceId(game, seat),
      阶段: "出牌阶段",
    },
    game.seatsFrom(seat),
  );
}

function finishPlay(game: Resolution) {
  const seat = game.state.turn;
  game.state.stack.push({ kind: "advance" });
  queueSkillTriggers(
    game,
    {
      种类: "结束阶段",
      角色: instanceId(game, seat),
      阶段: "出牌阶段",
    },
    game.seatsFrom(seat),
  );
}

function reveal(game: Resolution, frame: Extract<Frame, { kind: "judge" }>) {
  const [card] = game.take(1);
  if (!card) return;
  const { judgment, remaining } = frame;
  game.log(
    {
      kind: "judged",
      skill: judgment.skill,
      delayed: judgment.delayed,
      face: card,
    },
    [judgment.seat],
  );
  if (remaining > 1)
    game.state.stack.push({ ...frame, remaining: remaining - 1 });
  for (const seat of game.seatsFrom(judgment.seat)) {
    if (!game.canUseSkills(seat)) continue;
    for (const skill of game.skills(seat)) {
      skill.beforeJudgment?.(game, seat, judgment, card);
      if (game.state.decision) return;
    }
  }
  game.state.stack.push({ kind: "judgeResult", judgment, card });
  queueSkillTriggers(
    game,
    {
      种类: "判定结果生效前",
      角色: instanceId(game, judgment.seat),
      判定牌: cardId(card),
    },
    game.seatsFrom(judgment.seat),
  );
}

function resolveFrame(game: Resolution, frame: Frame) {
  const { state, rules } = game;
  switch (frame.kind) {
    case "advance":
      advance(game);
      break;
    case "nextTurn":
      changeTurn(game);
      break;
    case "afterTurnStatus": {
      const fighter = state.fighters[frame.seat];
      const effect = rules.statuses[frame.status]?.afterTurn;
      if (effect && !fighter.dead && fighter.statuses.includes(frame.status))
        statusDamage(game, frame.seat, frame.status, effect, true);
      break;
    }
    case "attack":
      attack(game, frame.hit);
      break;
    case "attackResponse":
      attackResponse(game, frame.hit);
      break;
    case "hit":
      beginHit(game, frame.hit);
      break;
    case "afterAttachment":
      afterAttachment(game, frame.hit);
      break;
    case "applyAttachment":
      applyAttachment(game, frame.hit, frame.element, frame.direct);
      break;
    case "defend":
      defend(game, frame.hit);
      break;
    case "applyHit":
      applyHit(game, frame.hit);
      break;
    case "reaction":
      resolveReaction(game, frame.target, frame.previous, frame.incoming);
      break;
    case "attach":
      attach(game, { target: frame.target, amount: 0 }, frame.element, true);
      break;
    case "dying":
      dying(game, frame.seat);
      break;
    case "rescue":
      rescue(game, frame.target, frame.responder, frame.source);
      break;
    case "judge":
      reveal(game, frame);
      break;
    case "resolving":
      advanceProgram(game, frame);
      break;
    case "completeSkill":
      game.recordActivation(frame.seat, frame.skill, frame.period);
      break;
    case "dslRun":
      runDslSkill(game, frame);
      break;
    case "afterPlay":
      afterPlay(game, frame.seat, frame.card);
      break;
    case "trickTargets":
      resolveTrickTargets(game, frame);
      break;
    case "damageReceipt":
      state.stack.push(
        resume(frame.continuation, {
          濒死: state.damageDying?.[frame.receipt] ?? false,
        }),
      );
      if (state.damageDying) delete state.damageDying[frame.receipt];
      break;
    case "skillTrigger":
      if (frame.event.种类 === "判定结果生效前") {
        const judgment = [...state.stack]
          .reverse()
          .find((entry) => entry.kind === "judgeResult");
        if (judgment?.kind === "judgeResult")
          triggerSkill(game, frame.seat, frame.skill, {
            ...frame.event,
            判定牌: cardId(judgment.card),
          });
      } else {
        triggerSkill(game, frame.seat, frame.skill, frame.event);
      }
      collectSkillChoices(game, frame);
      break;
    case "delayed": {
      const cards = state.fighters[frame.seat].piles.判定区;
      const index = cards?.findIndex((card) => card.id === frame.card.id) ?? -1;
      if (index >= 0)
        game.judge(1, {
          seat: frame.seat,
          target: frame.seat,
          skill: frame.card.kind,
          delayed: frame.card,
        });
      break;
    }
    case "judgeResult": {
      state.discard.push(frame.card);
      const { judgment } = frame;
      const event = {
        种类: "判定结果生效后",
        角色: instanceId(game, judgment.seat),
        判定牌: cardId(frame.card),
      } as const;
      if (judgment.continuation) {
        state.stack.push(resume(judgment.continuation, cardId(frame.card)));
      } else if (judgment.delayed) {
        const card = judgment.delayed;
        const pile = state.fighters[judgment.seat].piles.判定区;
        const index = pile?.findIndex((entry) => entry.id === card.id) ?? -1;
        if (index < 0) break;
        pile.splice(index, 1);
        state.discard.push(card);
        const template = rules.cards[card.kind].template;
        if (template?.子类型 === "延时锦囊牌" && template.使用) {
          runCardEffect(
            game,
            card.placedBy ?? judgment.seat,
            card,
            [judgment.seat],
            event,
          );
        }
      } else if (judgment.result) {
        game.runEffect({
          kind: "effect",
          id: judgment.result,
          seat: judgment.seat,
          data: { card: frame.card, target: judgment.target },
        });
      }
      queueSkillTriggers(game, event, game.seatsFrom(judgment.seat));
      break;
    }
    case "effect":
      game.runEffect(frame);
      break;
    default:
      frame satisfies never;
  }
}

async function settle(game: Resolution) {
  for (;;) {
    // 同一帧产生的异步工作要先完成，之后才能观察决策或终局。
    if (game.hasWork) await game.drain();
    const control = controlOf(game, "settling");
    switch (control.kind) {
      case "finished":
      case "waiting":
      case "turn":
        return { state: snapshotOf(game.state, control), events: game.events };
      case "resolving":
        game.state.stack.pop();
        resolveFrame(game, control.frame);
        break;
      default:
        control satisfies never;
    }
  }
}

function play(
  game: Resolution,
  seat: Seat,
  action: Extract<Action, { kind: "play" }>,
  conversion?: { card: Card; materials: number[] },
) {
  const { target, targets = [target], cost } = action;
  const card =
    conversion?.card ??
    game.state.fighters[seat].hand.find((card) => card.id === action.card);
  if (!card) return;
  const use = cardAction(game, seat, card, "使用");
  if (conversion)
    pay(game, seat, {
      种类: "弃置牌",
      牌: conversion.materials.map((id) => {
        const material = locations(game)
          .flatMap(({ cards }) => cards)
          .find((face) => face.id === id);
        if (!material) throw new Error("找不到当作所用的牌");
        return cardId(material);
      }),
    });
  else game.removeForUse(seat, action.card);
  const template = game.rules.cards[card.kind].template;
  if (template?.类型 !== "装备牌") game.payForCard(seat, card, cost);
  game.log(game.played(seat, targets, card), [seat, ...targets]);
  if (template?.类型 === "装备牌") {
    game.state.discard.pop();
    const matching = game
      .pile(seat, "装备区")
      .filter(
        (face) =>
          game.rules.cards[face.kind].template?.子类型 === template.子类型,
      );
    const wings = template.子类型 === "翅膀牌";
    if (matching.length >= (wings ? 2 : 1)) {
      const preview = wings
        ? wingSlotCards(matching, game.state.fighters[seat].wingSlots).filter(
            (face): face is Card => !!face,
          )
        : matching;
      game.state.stack.push({ kind: "afterPlay", seat, card });
      game.state.decision = {
        seat,
        title: { kind: "selectCards" },
        handler: { kind: "replaceEquipment", card },
        preview,
        options: [
          {
            id: "replace",
            label: { kind: "confirmCardSelection" },
            selection: selectCards(preview, 1),
          },
        ],
      };
      return;
    }
    game.equip(seat, card);
  } else if (template?.类型 === "锦囊牌" && use) {
    game.state.stack.push({
      kind: "trickTargets",
      seat,
      card,
      targets,
      cursor: 0,
    });
    return;
  } else if (use) {
    applyCard(game, seat, use.效果, { card, targets });
  } else game.rules.cards[card.kind].use?.play?.resolve(game, seat, target);
  game.schedule(() => afterPlay(game, seat, card));
}

function resolveTrickTargets(
  game: Resolution,
  frame: Extract<Frame, { kind: "trickTargets" }>,
) {
  const { state } = game;
  const { seat, card, targets } = frame;
  const remaining = targets.filter((target) => !state.fighters[target].dead);
  const event = {
    种类: "成为锦囊牌目标后",
    来源: instanceId(game, seat),
    卡牌: cardId(card),
    目标: remaining.map((target) => instanceId(game, target)),
  } as const;
  if (remaining.length) {
    const seats = game.seatsFrom(seat);
    for (let index = frame.cursor; index < seats.length; index++) {
      const responder = seats[index];
      if (!game.canUseCards(responder)) continue;
      const choices = state.fighters[responder].hand.flatMap((face) => {
        const template = game.rules.cards[card.kind].template;
        if (
          !game.permits(seat, {
            种类: "检查手牌响应",
            响应牌: face.kind,
            卡牌: {
              名称: card.kind,
              子类型: template?.子类型,
              是攻击牌: false,
            },
          })
        )
          return [];
        const use = cardAction(game, responder, face, "使用", event);
        if (!use || game.cost(responder, face) > state.fighters[responder].ap)
          return [];
        const context = readContext(game, responder, event, face);
        const target = selectTargets(use.目标, context);
        const { 最少, 最多 } = targetBounds(target);
        if (最少 > 1 || 最多 < 1) return [];
        return targetsFor(game, target)
          .filter((recipient) => game.canBeTargeted(recipient, face.kind))
          .map((recipient) => ({
            id: `${face.id}-${recipient}`,
            card: face.id,
            responseCard: face.id,
            target: recipient,
            label: {
              kind: "playCardAtTarget",
              face,
              character: game.characterId(recipient),
            } as const,
          }));
      });
      if (!choices.length && !game.rules.mode.concealResponses) continue;
      state.stack.push({ ...frame, cursor: index + 1, targets: remaining });
      state.decision = {
        seat: responder,
        title: { kind: "useTrickResponse" },
        responseContext: game.played(seat, remaining, card),
        responseSeats: [seat, ...remaining],
        handler: { kind: "trickResponse", event, options: choices },
        options: withPass(choices),
      };
      return;
    }
  }
  state.stack.push({ kind: "afterPlay", seat, card });
  if (!remaining.length) return;
  if (game.rules.cards[card.kind].template?.子类型 === "延时锦囊牌") {
    const index = state.discard.findIndex((face) => face.id === card.id);
    if (index >= 0) state.discard.splice(index, 1);
    game.placeInPile(remaining[0], "判定区", { ...card, placedBy: seat });
  } else runCardEffect(game, seat, card, remaining, frame.event);
}

function afterPlay(game: Resolution, seat: Seat, card: Card) {
  if (game.state.result) return;
  if (game.canUseSkills(seat)) {
    const event = {
      种类: "使用手牌后",
      角色: instanceId(game, seat),
      卡牌: cardId(card),
      上一张牌: game.state.previous && cardId(game.state.previous),
    } as const;
    queueSkillTriggers(game, event, game.seatsFrom(seat));
    for (const skill of game.skills(seat)) {
      skill.afterPlay?.(game, seat, card);
      if (game.state.decision) break;
    }
  }
  game.state.penultimate = game.state.previous;
  game.state.previous = card;
}

export function createEngine(
  rulebook: Rulebook,
  templates: Iterable<SkillTemplate> = [],
) {
  const rules = registerSkills(rulebook, templates);
  function fighter(character: string, index: number): Fighter {
    if (!Object.hasOwn(rules.characters, character))
      throw new Error(`Unknown character: ${character}`);
    const { hp, ap, skills, template, element } = rules.characters[character];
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
          skills.filter((id) => rules.skills[id].pointCost === point).length,
        ]),
      ),
      dead: false,
    };
  }

  function begin(characters: readonly string[], seed: number) {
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
      deck: rules.makeDeck(),
      discard: [],
      stack: [{ kind: "advance" }],
      used: [],
      nextEvent: 1,
    };
    shuffle(state, state.deck);
    const game = new Resolution(state, rules);
    rules.mode.initialize?.(game);
    game.log({ kind: "started" }, game.seatsFrom());
    for (const seat of game.seatsFrom()) {
      if (!state.result) game.draw(seat, rules.mode.initialHand[seat]);
    }
    return game;
  }

  type Command =
    | { kind: "start"; characters: readonly string[]; seed: number }
    | { kind: "submit"; state: State; transition: Transition; seat: Seat };

  // 规则只解释指令数据，对外不泄漏草稿和运行中的异步任务。
  async function interpret(command: Command) {
    switch (command.kind) {
      case "start":
        return settle(begin(command.characters, command.seed));
      case "submit":
        return settle(
          applyAction(command.state, command.transition, command.seat),
        );
    }
  }

  function start(characters: readonly string[], seed: number) {
    return interpret({ kind: "start", characters, seed });
  }

  function actionsAt(state: State, seat: Seat) {
    return offersFor(new Resolution(state, rules), seat);
  }

  function legalActions(state: State, seat: Seat = 0) {
    return actionsAt(state, seat).offers;
  }

  function validateAction(state: State, input: unknown, seat: Seat) {
    const parsed = actionSchema.safeParse(input);
    if (!parsed.success) return;
    const { prompt, offers } = actionsAt(state, seat);
    if (isLegal(offers, parsed.data)) return transitionFor(prompt, parsed.data);
  }

  function applyAction(state: State, { action }: Transition, seat: Seat) {
    const next = structuredClone(state);
    const game = new Resolution(next, rules);
    switch (action.kind) {
      case "surrender":
        game.finish(
          rules.mode.outcome?.(game, seat) ??
            rules.mode.defeat?.[seat] ??
            "defeat",
          {
            kind: "surrendered",
            character: game.characterId(seat),
          },
          seat,
        );
        break;
      case "point": {
        const use = rules.points[action.point].出牌阶段;
        if (use && game.spendPoints(seat, action.point, use.消耗)) {
          switch (use.增加) {
            case "HP":
              game.heal(seat, use.点数);
              break;
            case "AP":
              game.state.fighters[seat].ap += use.点数;
              break;
            default:
              use.增加 satisfies never;
          }
        }
        break;
      }
      case "mode":
        rules.mode.choose?.(game, seat, action.option);
        break;
      case "answer":
        reply(game, action);
        break;
      case "draw":
        next.fighters[seat].ap -= action.count;
        game.draw(seat, action.count);
        if (!next.result) beginPlay(game, seat);
        break;
      case "play":
        play(game, seat, action);
        break;
      case "skill":
        if (action.当作) {
          const available = locations(game).flatMap(({ cards }) => cards);
          const materials = action.cards
            .map((id) => available.find((card) => card.id === id))
            .filter((card): card is Card => !!card);
          const card = convertedCard(game, materials, action.当作);
          play(
            game,
            seat,
            {
              kind: "play",
              card: card.id,
              target: action.targets?.[0] ?? seat,
              targets: action.targets,
            },
            { card, materials: action.cards },
          );
        } else if (rules.skills[action.skill].activate)
          rules.skills[action.skill].activate?.(game, seat, action);
        else
          activateSkill(
            game,
            seat,
            action.skill,
            action.cards,
            undefined,
            action.targets,
            action.count,
          );
        break;
      case "discard":
        game.log(
          {
            kind: "discarded",
            character: game.characterId(seat),
            count: action.cards.length,
          },
          [seat],
          game.remove(seat, action.cards),
        );
        next.stack.push({ kind: "advance" });
        break;
      case "end":
        finishPlay(game);
        break;
      default:
        action satisfies never;
    }
    return game;
  }

  async function dispatch(state: State, input: unknown, seat: Seat = 0) {
    const transition = validateAction(state, input, seat);
    if (!transition) {
      return {
        ok: false as const,
        state,
        events: [],
        error: { kind: "illegalAction" } as const,
      };
    }
    const step = await interpret({ kind: "submit", state, transition, seat });
    return { ok: true as const, ...step };
  }

  return {
    start,
    actionsAt,
    legalActions,
    dispatch,
    displayNameAt: (state: State, seat: Seat) =>
      new Resolution(state, rules).characterId(seat),
    skillIdsAt: (state: State, seat: Seat) =>
      new Resolution(state, rules).skillIds(seat),
    costAt: (state: State, seat: Seat, card: Card) =>
      new Resolution(state, rules).cost(seat, card),
    elementAt: (state: State, seat: Seat) =>
      visionElement(new Resolution(state, rules), seat),
  };
}
