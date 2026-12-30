import {
  cardAction,
  hasTargets,
  readContext,
  targetBounds,
  targetSets,
  targetsFor,
} from "../program/dsl";
import { adjustedDamage } from "../query/modifiers";
import {
  extraTargetCount,
  extraTargetDistance,
  seatDistance,
} from "../query/range";
import { controlOf } from "../resolution/control";
import type { GameQuery } from "../resolution/core";
import { canSurrender, modeOffers } from "../rules/mode";
import { requireCardRule } from "../rules/rules";
import { locations } from "../state/zones";
import {
  type ActionPrompt,
  type AnswerOption,
  decisionFor,
  fighterAt,
  type Offer,
  type PreviewCard,
  type PreviewZone,
  type Seat,
} from "../types";
import { skillOffers } from "./skill-offers";
import { selectTargets } from "./targets";

function playOffers(game: GameQuery, seat: Seat): Offer[] {
  if (!game.canUseCards(seat)) return [];
  const player = fighterAt(game.state.fighters, seat);
  return player.hand.flatMap((card) => {
    const template = requireCardRule(game.rules, card.kind).template;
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
      : [];
    const bounds = condition ? targetBounds(condition) : { 最少: 1, 最多: 1 };
    const extraDistance =
      template && bounds.最少 === 1 && bounds.最多 === 1
        ? extraTargetDistance(game, seat, card)
        : -1;
    const min = bounds.最少;
    const max = delayed
      ? Math.min(bounds.最多, 1)
      : bounds.最多 + (template ? extraTargetCount(game, seat, card) : 0);
    const sets = targetSets(candidates, max + 1)
      .filter(hasTargets)
      .filter(
        (targets) =>
          targets.length >= min &&
          (targets.length <= max ||
            (targets.length === max + 1 &&
              extraDistance >= 0 &&
              targets.some(
                (target) => seatDistance(game, seat, target) === extraDistance,
              ))),
      );
    return sets.flatMap((targets) => {
      let costs: (number | undefined)[];
      if (template && "费用" in template && template.费用 === "x") {
        if (targets.length <= player.ap) {
          costs = [targets.length];
        } else {
          costs = [];
        }
      } else {
        costs = [undefined];
      }
      return costs.map((cost): Offer => {
        const target = targets[0];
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
  game: GameQuery,
  preview?: PreviewCard[],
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

export function offersFor(game: GameQuery, seat: Seat): ActionSet {
  const { state, rules } = game;
  const player = state.fighters[seat];
  const control = controlOf(game, "snapshot");
  if (
    control.kind === "finished" ||
    control.kind === "resolving" ||
    !player ||
    (player.dead &&
      (control.kind !== "waiting" || control.decision.seat !== seat))
  )
    return { offers: [] };
  const extra: Offer[] = [];
  if (
    !player.dead &&
    state.round >= rules.mode.surrenderRound &&
    canSurrender(game, seat)
  ) {
    extra.push({
      key: "surrender",
      label: { kind: "surrender" },
      action: { kind: "surrender" },
    });
  }

  if (control.kind === "waiting") {
    const decision = decisionFor(state, seat);
    if (!decision) return { offers: extra };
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
  extra.push(...modeOffers(game, seat));
  if (state.phase === "play")
    for (const [point, { 出牌阶段: use }] of Object.entries(rules.points)) {
      if (use && (player.points[point] ?? 0) >= use.消耗)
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
      for (let count = 1; count <= player.ap; count++) {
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
    default:
      throw new Error("未知的操作询问", { cause: prompt satisfies never });
  }
  if (game.canUseSkills(seat)) {
    for (const id of game.skillIds(seat)) {
      offers.push(...skillOffers(game, seat, id));
    }
  }
  return { offers, prompt };
}
