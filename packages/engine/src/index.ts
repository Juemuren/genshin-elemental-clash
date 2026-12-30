import type { SkillTemplate } from "@gec/dsl";
import { advanceRelay } from "./actions/discard-relay";
import { offersFor } from "./actions/offers";
import {
  afterPlay,
  play,
  playConverted,
  resolveTrickTargets,
} from "./actions/play";
import {
  afterAttachment,
  applyAttachment,
  applyHit,
  attach,
  attack,
  attackResponse,
  beginHit,
  checkReaction,
  defend,
  dying,
  reply,
  rescue,
} from "./combat/combat";
import { resolveReaction, statusDamage } from "./combat/elements";
import { advanceProgram } from "./program/advance";
import { promptResponse, resumeJudgment } from "./program/response";
import { visionElement } from "./query/modifiers";
import {
  controlOf,
  snapshotOf,
  type Transition,
  transitionFor,
} from "./resolution/control";
import { isLegal, Resolution } from "./resolution/core";
import { queueJudgment } from "./resolution/hits";
import { queueSkillTriggers } from "./resolution/triggers";
import {
  activateSkill,
  collectSkillChoices,
  runCardEffect,
  triggerSkill,
} from "./rules/dsl-skills";
import { chooseMode, outcome } from "./rules/mode";
import type { Rulebook } from "./rules/rules";
import { requireCardRule } from "./rules/rules";
import { registerSkills } from "./rules/skills";
import { takeCards } from "./state/cards";
import { heal, spendPoints } from "./state/resources";
import { cardId, characterId as instanceId } from "./state/zones";
import { dealOpening, prepareGame } from "./turn/opening";
import {
  advance,
  changeTurn,
  discardForTurn,
  drawForTurn,
  finishPlay,
} from "./turn/turn";
import {
  actionSchema,
  type Card,
  type Frame,
  fighterAt,
  type Seat,
  type State,
} from "./types";

export { dealOpening, prepareGame } from "./turn/opening";
export type { Action, Offer, State } from "./types";

function reveal(game: Resolution, frame: Extract<Frame, { kind: "judge" }>) {
  const [card] = takeCards(game, 1);
  if (!card) return;
  const { judgment, remaining } = frame;
  game.log(
    {
      kind: "judged",
      character: game.characterRef(judgment.seat),
      skill: judgment.skill,
      delayed: judgment.kind === "delayed" ? judgment.delayed : undefined,
      face: card,
    },
    [judgment.seat],
  );
  if (remaining > 1) game.push({ ...frame, remaining: remaining - 1 });
  game.push({ kind: "judgeResult", judgment, card });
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
      const fighter = fighterAt(state.fighters, frame.seat);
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
    case "checkReaction":
      checkReaction(game, frame);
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
    case "discardRelay":
      advanceRelay(game, frame);
      break;
    case "alternate":
      promptResponse(game, frame);
      break;
    case "resolving":
      advanceProgram(game, frame);
      break;
    case "completeSkill":
      game.recordActivation(frame.seat, frame.skill, frame.period);
      break;
    case "afterPlay":
      afterPlay(game, frame.seat, frame.card);
      break;
    case "trickTargets":
      resolveTrickTargets(game, frame);
      break;
    case "damageReceipt":
      if (!state.damageDying?.[frame.receipt]) game.push(frame.continuation);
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
      const cards = fighterAt(state.fighters, frame.seat).piles.判定区;
      const index = cards?.findIndex((card) => card.id === frame.card.id) ?? -1;
      if (index >= 0)
        queueJudgment(game, 1, {
          seat: frame.seat,
          kind: "delayed",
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
      if (judgment.kind === "program") {
        resumeJudgment(game, judgment.continuation, frame.card);
      } else {
        const card = judgment.delayed;
        const pile = fighterAt(state.fighters, judgment.seat).piles.判定区;
        const index = pile?.findIndex((entry) => entry.id === card.id) ?? -1;
        if (!pile || index < 0) break;
        pile.splice(index, 1);
        state.discard.push(card);
        const template = requireCardRule(rules, card.kind).template;
        if (template?.子类型 === "延时锦囊牌" && template.使用) {
          runCardEffect(
            game,
            card.placedBy ?? judgment.seat,
            card,
            [judgment.seat],
            event,
          );
        }
      }
      queueSkillTriggers(game, event, game.seatsFrom(judgment.seat));
      break;
    }

    default:
      frame satisfies never;
  }
}

export function settle(game: Resolution) {
  for (;;) {
    const control = controlOf(game, "settling");
    switch (control.kind) {
      case "finished":
      case "waiting":
      case "turn":
        return {
          state: snapshotOf(game.state, control),
          events: game.takeEvents(),
        };
      case "resolving":
        game.takeFrame();
        game.withActivation(control.frame.activationId, () =>
          resolveFrame(game, control.frame),
        );
        break;
      default:
        control satisfies never;
    }
  }
}

export function createEngine(
  rulebook: Rulebook,
  templates: Iterable<SkillTemplate> = [],
  options: { trace?: import("./resolution/trace").TraceSink } = {},
) {
  const rules = registerSkills(rulebook, templates);
  let traceSeq = 0;
  const trace = options.trace
    ? (entry: import("./resolution/trace").TraceEntry) =>
        options.trace?.({ ...entry, seq: ++traceSeq })
    : undefined;
  type Command =
    | { kind: "start"; characters: readonly string[]; seed: number }
    | { kind: "submit"; state: State; transition: Transition; seat: Seat };

  // 规则只解释指令数据，对外不泄漏草稿和运行中的异步任务。
  function interpret(command: Command) {
    switch (command.kind) {
      case "start":
        return settle(
          dealOpening(
            prepareGame(rules, command.characters, command.seed, trace),
          ),
        );
      case "submit":
        return settle(
          applyAction(command.state, command.transition, command.seat),
        );
      default:
        return command satisfies never;
    }
  }

  async function start(characters: readonly string[], seed: number) {
    return interpret({ kind: "start", characters, seed });
  }

  function actionsAt(state: State, seat: Seat) {
    return offersFor(new Resolution(state, rules, trace), seat);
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
    const game = new Resolution(next, rules, trace);
    switch (action.kind) {
      case "surrender":
        game.finish(
          outcome(game, seat) ?? rules.mode.defeat?.[seat] ?? "defeat",
          {
            kind: "surrendered",
            character: game.characterRef(seat),
          },
          seat,
        );
        break;
      case "point": {
        const point = rules.points[action.point];
        if (!point) throw new Error(`积分未注册：${action.point}`);
        const use = point.出牌阶段;
        if (use && spendPoints(game, seat, action.point, use.消耗)) {
          switch (use.增加) {
            case "HP":
              heal(game, seat, use.点数);
              break;
            case "AP":
              fighterAt(game.state.fighters, seat).ap += use.点数;
              break;
            default:
              use.增加 satisfies never;
          }
        }
        break;
      }
      case "mode":
        chooseMode(game, seat, action.option);
        break;
      case "answer":
        game.withActivation(next.decision?.activationId, () =>
          reply(game, action, seat),
        );
        break;
      case "draw":
        drawForTurn(game, seat, action.count);
        break;
      case "play":
        play(game, seat, action);
        break;
      case "skill":
        if (action.当作 !== undefined) {
          playConverted(game, seat, action);
        } else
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
        discardForTurn(game, seat, action.cards);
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
    const step = interpret({ kind: "submit", state, transition, seat });
    return { ok: true as const, ...step };
  }

  return {
    start,
    actionsAt,
    legalActions,
    dispatch,
    displayNameAt: (state: State, seat: Seat) =>
      new Resolution(state, rules, trace).characterId(seat),
    skillIdsAt: (state: State, seat: Seat) =>
      new Resolution(state, rules, trace).skillIds(seat),
    costAt: (state: State, seat: Seat, card: Card) =>
      new Resolution(state, rules, trace).cost(seat, card),
    elementAt: (state: State, seat: Seat) =>
      visionElement(new Resolution(state, rules, trace), seat),
  };
}
