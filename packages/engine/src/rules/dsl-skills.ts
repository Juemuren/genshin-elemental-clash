import type { ActivationResult, Event } from "@gec/dsl";
import { 花色 } from "@gec/dsl/domain";
import { suitCodes } from "@gec/dsl/encoding";
import type { Local } from "@gec/dsl/runtime/program";
import { pass, selectCards, withPass } from "../actions/options";
import { pay } from "../actions/payments";
import { activation, activationLabel } from "../actions/skill-offers";
import { activationFor } from "../program/activation";
import { advanceProgram } from "../program/advance";
import { applyCard } from "../program/card-program";
import { readContext } from "../program/dsl";
import { launch } from "../program/launch";
import type { Resolution } from "../resolution/core";
import { responseAt } from "../resolution/triggers";
import { mandatorySkill, revealSkill } from "../state/generals";
import { spendPoints } from "../state/resources";
import { cardId, characterId, scoped } from "../state/zones";
import {
  type Card,
  type Decision,
  type Frame,
  fighterAt,
  hiddenCard,
  requireAt,
  type Seat,
} from "../types";
import { isLocked, requireCardRule, requireSkillRule } from "./rules";

function prepareSkill(game: Resolution, seat: Seat, id: string) {
  revealSkill(game, seat, id);
  return !game.state.result;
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
    const resolveOwner = () => {
      switch (持有者) {
        case "事件角色":
          if (event.种类 === "指定攻击牌目标后") return event.来源;
          return "角色" in event ? event.角色 : undefined;
        case "自己":
          return characterId(game, seat);
        case "阶段角色":
          return event.种类 === "进入阶段" ? event.角色 : undefined;
        case "伤害来源":
          return event.种类 === "伤害结算前" ? event.来源 : undefined;
        default:
          return 持有者 satisfies never;
      }
    };
    const owner = resolveOwner();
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
    if (rule.有牌.距离一的其它角色) {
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
  run: {
    seat: Seat;
    skill: string;
    event?: Event;
    targets: Seat[];
    activation?: Omit<ActivationResult, "目标">;
  },
) {
  const id = game.log(
    {
      kind: "skillActivated",
      character: game.characterRef(run.seat),
      skill: run.skill,
    },
    [run.seat, ...run.targets],
  );
  return game.withActivation(id, () => {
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
    const program = requireSkillRule(game.rules, run.skill).program;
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
  const template = requireCardRule(game.rules, card.kind).template;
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
  const { template, program, pointCost } = requireSkillRule(game.rules, id);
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
    game.push({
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

      activation: { 牌: [], 行动点数: 0 },
    });
    return;
  }
  const available = activation(game, seat, id, event);
  if (!available) return;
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
  if (pointCost && !spendPoints(game, seat, pointCost, 1)) return;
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
    targets: chosen ?? matching.targets,

    activation: {
      牌: cards,
      行动点数: amount,
    },
  });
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
    const rule = requireSkillRule(game.rules, skill);
    if (rule.program)
      return (
        !isLocked(rule) && !responseAt(game, first.seat, skill, first.event)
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
    game.clearDecision();
    triggerSkill(game, next.seat, next.skill, initial.handler.event);
    const decision = game.state.decision;
    if (decision) choices.push(decision);
  }
  if (choices.length === 1) {
    game.waitFor(initial);
    return;
  }
  game.spliceFrames(
    state.stack.length - pending.length + 1,
    pending.length - 1,
  );
  game.waitFor({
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
  });
}

export function triggerSkill(
  game: Resolution,
  seat: Seat,
  id: string,
  event: Event,
) {
  const rule = requireSkillRule(game.rules, id);
  const { template, program } = rule;
  if (
    (!template && !program) ||
    fighterAt(game.state.fighters, seat).dead ||
    (!isLocked(rule) &&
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
  if (program && automaticResponse(game, seat, id, event)) {
    startSkillRun(game, {
      seat,
      skill: id,
      event,
      targets: [],
    });
    return;
  }
  if (template || program?.类型 === "锁定技") {
    const trigger = () => {
      if (isLocked(rule) && mandatorySkill(game, seat, id)) {
        activateSkill(game, seat, id, [], event);
      } else {
        const label = { kind: "skill", skill: id } as const;
        game.waitFor({
          seat,
          title: label,
          activationSkill: id,
          options: [{ id: "activate", label }, pass],
          handler: { kind: "dslSkill", skill: id, event, targets: [] },
        });
      }
    };
    if (program) {
      if (activationFor(program, readContext(game, seat, event, undefined, id)))
        trigger();
    } else if (template && "响应" in template && template.响应) {
      if (automaticResponse(game, seat, id, event)) trigger();
    }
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
    : available.variants.map((variant, index) => {
        const activation = index === 0 ? "activate" : `activate-${index}`;
        const id = variant.chooseAP ? `ap-${variant.ap}-${index}` : activation;
        return {
          apChoice: variant.chooseAP ? variant.ap : undefined,
          id,
          label: activationLabel(game, id, variant),
          targets:
            variant.chooseTargets || variant.targets.length === 1
              ? variant.targets
              : undefined,
          selection: variant.quantity
            ? selectCards(variant.cards, variant.quantity)
            : undefined,
        };
      });
  const targetOptions = replacement
    ? undefined
    : Object.fromEntries(
        options.map((option, index) => [
          option.id,
          requireAt(available.variants, index, "技能备选").targets,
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
      !fighterAt(game.state.fighters, seat).hand.some(
        (face) => face.id === card.id,
      ),
  )
    ? selecting.map((card) =>
        card.faceDown && card.placedBy !== seat ? hiddenCard(card) : card,
      )
    : undefined;
  game.waitFor({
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
  });
}
