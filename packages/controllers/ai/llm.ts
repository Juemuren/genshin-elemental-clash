import { cardText } from "@gec/content/cards";
import {
  type GameMessage,
  isKnownCard,
  type Offer,
  type PreviewCard,
} from "@gec/engine/types";
import { human } from "../human";
import type { DecisionRequest } from "../types";

function face(card: PreviewCard) {
  return isKnownCard(card)
    ? [card.id, card.kind, card.suit, card.rank]
    : [card.id, "暗牌"];
}

function question(title: GameMessage) {
  switch (title.kind) {
    case "guardPrompt":
      return `受到 ${title.amount} 点伤害，是否抵御？`;
    case "dodgePrompt":
      return "是否闪避？";
    case "rescuePrompt":
      return `是否救援${title.character}？`;
    case "modePrompt":
      return title.prompt;
    case "chooseSkillTarget":
      return `为${title.skill}选择目标`;
    case "deckOrderPrompt":
      return `为${title.skill}排列牌序`;
    default:
      return title;
  }
}

function operation(action: Offer["action"], label: GameMessage) {
  switch (action.kind) {
    case "draw":
      return `摸 ${action.count} 张`;
    case "end":
      return "结束出牌";
    case "discard":
      return "弃牌";
    case "play":
      return {
        使用牌: action.card,
        目标: action.targets ?? [action.target],
        费用: action.cost,
      };
    case "skill":
      return {
        发动技能: action.skill,
        目标: action.targets,
        当作: action.当作,
        数量: action.count,
      };
    case "point":
      return { 消耗点数: action.point };
    case "answer":
      if (action.option === "pass") return "放弃";
      if ("face" in label) return { 打出: face(label.face) };
      return label;
    case "mode":
      return label;
    case "surrender":
      return "投降";
  }
}

function describe(
  {
    action,
    selection,
    targets,
    activationSkill,
    responseCard,
    preview,
    label,
    apChoice,
  }: Offer,
  index: number,
) {
  return {
    编号: index,
    操作: operation(action, label),
    目标: targets,
    技能: activationSkill,
    响应牌: responseCard,
    行动点: apChoice,
    展示牌: preview?.map(face),
    选牌: selection && {
      必选张数: selection.count,
      可选牌编号: selection.cards,
      分配: selection.distribution,
    },
  };
}

function promptFor(
  { state, prompt }: DecisionRequest,
  offers: Offer[],
  skillText: (name: string) => string | undefined,
) {
  const { player } = state;
  const rules = new Map<string, string>();
  for (const card of player.hand) {
    const text = cardText[card.kind]?.description;
    if (text) rules.set(card.kind, text);
  }
  for (const name of player.skills) {
    const text = skillText(name);
    if (text) rules.set(name, text);
  }
  const seats = state.fighters.map(
    ({ fighter, role, team, character, deputy, hp, ap, handCount }, seat) => ({
      座位: seat,
      角色: character,
      副将: deputy,
      身份: role,
      阵营: team,
      阵亡: fighter.dead,
      HP: [fighter.hp, hp],
      AP: [fighter.ap, ap],
      SP: fighter.sp,
      点数: fighter.points,
      附着: fighter.aura,
      状态: fighter.statuses,
      手牌数: handCount,
      牌区: Object.fromEntries(
        Object.entries(fighter.piles)
          .filter(([, cards]) => cards.length)
          .map(([zone, cards]) => [zone, cards.map(face)]),
      ),
    }),
  );
  const response =
    prompt.kind === "answer"
      ? {
          询问: question(prompt.title),
          展示牌: prompt.preview.map(face),
          减伤后伤害: prompt.damageByReduction,
        }
      : undefined;
  return [
    "你是卡牌游戏玩家。根据胜利目标选择一个合法操作，优先确保生存、击败敌人并保护队友。未知身份和暗牌不能当作已知信息。",
    "座位和候选编号从 0 开始。HP 与 AP 为[当前值,上限]，伤害优先扣 SP。每摸一张牌消耗 1 AP，留足出牌费用。持牌上限为当前 HP 加剩余 AP，结束阶段 AP 回满。",
    "牌为[牌编号,牌名,花色,点数]。choice 填候选编号。无选牌要求时 cards 返回空数组；需要选牌时，从可选牌编号中取足规定张数，不重复，按分配中的 lanes 顺序排列，有 groupBy 时只在各组内排序。",
    JSON.stringify({
      模式: state.mode,
      目标: state.objective,
      自己: state.seat,
      身份: player.role,
      阵营: player.team,
      当前回合: state.turn,
      轮数: state.round,
      阶段: state.phase,
      牌堆剩余: state.deckCount,
      角色: seats,
      手牌: player.hand.map(face),
      说明: Object.fromEntries(rules),
      ...response,
      候选: offers.map(describe),
    }),
  ].join("\n");
}

// 只允许选择当前请求中的模板。编号仅在本次调用有效，模型不能构造任意引擎指令。
export function languageDecision(
  request: DecisionRequest,
  skillText: (name: string) => string | undefined,
) {
  const offers = request.offers.filter(
    ({ action }) =>
      action.kind !== "surrender" &&
      !(action.kind === "mode" && action.option === "offerTruce"),
  );
  const first = offers[0];
  if (!first) throw new Error("缺少可执行的候选操作");
  if (offers.length === 1 && !first.selection)
    return { kind: "forced" as const, action: first.action };
  return {
    kind: "choice" as const,
    prompt: promptFor(request, offers, skillText),
    count: offers.length,
    needsCards: offers.some((offer) => offer.selection !== undefined),
    resolve(choice: number, cards: number[]) {
      const offer = offers[choice];
      if (!offer || (!offer.selection && cards.length)) return;
      const action = offer.selection
        ? { ...offer.action, cards }
        : offer.action;
      return human({ ...request, offers: [offer] })(action);
    },
  };
}
