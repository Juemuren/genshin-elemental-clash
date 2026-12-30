import type { Event } from "@gec/dsl";
import type { Program } from "@gec/dsl/ir";
import type { Execution, SplitWait } from "@gec/dsl/runtime/program";
import type { Resolution } from "./core";
import { readContext, targetSets } from "./dsl";
import { begin, type Command, step, waitForOrder } from "./interpreter";
import { withPass } from "./options";
import { discardInstances, moveCards } from "./payments";
import { zoneCount } from "./program/activation";
import { promptSplit } from "./program/allocation";
import { applyEffect } from "./program/effects";
import { enqueue } from "./program/queue";
import { promptDuel, promptResponse } from "./program/response";
import { promptSelection, targetCandidates } from "./program/selection";
import { type Distribution, fighterAt, requireAt, type Seat } from "./types";
import { cardId, characterId, instanceFace, scoped, seatOf } from "./zones";

export { resumeAllocation, resumeSplit } from "./program/allocation";
export { resumeDuel, resumeJudgment, resumeResponse } from "./program/response";
export {
  resumeChoice,
  resumeCost,
  resumeSelection,
  resumeTarget,
} from "./program/selection";

export function launch(
  game: Resolution,
  program: Program,
  seat: Seat,
  targets: Seat[],
  activation: Omit<import("@gec/dsl").ActivationResult, "目标">,
  event?: Event,
) {
  const start = begin(program, characterId(game, seat), {
    source: event?.种类 === "伤害结算前" ? event.来源 : undefined,
    paid: activation.行动点数,
    cards: activation.牌,
    targets: targets.map((t) => characterId(game, t)),
  });
  if (
    (event?.种类 === "结束阶段" || event?.种类 === "进入阶段") &&
    event.角色 !== start.self
  )
    return advanceProgram(game, {
      ...start,
      locals: [
        ...start.locals,
        { kind: "character", name: "阶段角色", value: event.角色 },
      ],
    });
  if (
    event?.种类 === "使用手牌后" &&
    program.时机 === "格挡响应后" &&
    event.响应来源
  )
    return advanceProgram(game, {
      ...start,
      locals: [
        ...start.locals,
        { kind: "character", name: "响应来源", value: event.响应来源 },
      ],
    });
  if (event?.种类 === "牌移动后")
    return advanceProgram(game, {
      ...start,
      locals: [
        ...start.locals,
        { kind: "cards", name: "获得的牌", value: event.牌 },
      ],
    });
  if (event?.种类 === "回复生命点数后")
    return advanceProgram(game, {
      ...start,
      locals: [
        ...start.locals,
        { kind: "number", name: "回复点数", value: event.点数 },
        {
          kind: "number",
          name: "后续回复点数",
          value: Math.max(0, event.点数 - 1),
        },
      ],
    });
  if (event?.种类 === "伤害结算后" && program.时机 === "受到伤害后")
    return advanceProgram(game, {
      ...start,
      locals: [
        ...start.locals,
        {
          kind: "number",
          name: "后续受到点数",
          value: Math.max(0, event.点数 - 1),
        },
      ],
    });
  if (event?.种类 === "伤害结算后" && program.时机 === "造成或受到伤害后")
    return advanceProgram(game, {
      ...start,
      locals: [
        ...start.locals,
        {
          kind: "number",
          name: "造成点数",
          value: event.来源 === start.self ? event.点数 : 0,
        },
        {
          kind: "number",
          name: "受到点数",
          value: event.角色 === start.self ? event.点数 : 0,
        },
      ],
    });
  if (event?.种类 === "指定攻击牌目标后")
    return advanceProgram(game, {
      ...start,
      attackCard: event.卡牌,
      locals: [
        ...start.locals,
        { kind: "character", name: "攻击目标", value: event.目标 },
      ],
    });
  if (
    ((program.时机 === "对其他角色造成伤害后" ||
      program.时机 === "存活角色受到伤害后" ||
      program.时机 === "攻击牌造成伤害后" ||
      program.时机 === "对其他存活角色造成伤害后") &&
      event?.种类 === "伤害结算后") ||
    (program.时机 === "任意角色受到伤害前" && event?.种类 === "伤害结算前")
  )
    return advanceProgram(game, {
      ...start,
      locals: [
        ...start.locals,
        { kind: "character", name: "伤害目标", value: event.角色 },
      ],
    });
  advanceProgram(game, start);
}

// 子结算开始前保存父帧。同步移牌只登记后续通知，先完成当前指令序列。
export function advanceProgram(game: Resolution, state: Execution) {
  const seat = seatOf(game, state.self);
  const instruction = state.remaining[0]?.kind;
  const phase = state.locals.find(
    (l) => l.kind === "character" && l.name === "阶段角色",
  );
  const result = step(state, {
    phaseAP:
      phase?.kind === "character"
        ? fighterAt(game.state.fighters, seatOf(game, phase.value)).ap
        : undefined,
    get activated() {
      return (game.state.activations ?? [])
        .filter((a) => a.seat === seat)
        .map((a) => a.skill);
    },
    attached: !!fighterAt(game.state.fighters, seat).aura,
    lostHp: game.limit(seat, "HP") - fighterAt(game.state.fighters, seat).hp,
    zoneCount: zoneCount(
      readContext(game, seat),
      phase?.kind === "character" ? phase.value : undefined,
    ),
    living: game.livingCount,
    hp: fighterAt(game.state.fighters, seat).hp,
    ap: fighterAt(game.state.fighters, seat).ap,
    available: game.availableCards,
    playDamage: game.state.playDamage?.[seat] ?? 0,
  });
  if (result.kind === "done") {
    game.recordTrace({
      kind: "done",
      program: state.program,
      self: state.self,
      instruction,
      remaining: 0,
      locals: state.locals,
    });
    return;
  }
  const { next, command } = result;
  game.recordTrace({
    kind: "step",
    program: state.program,
    self: state.self,
    instruction,
    command: command.kind,
    remaining: next.remaining.length,
    locals: state.locals,
  });
  const skill = state.card ? undefined : state.program;
  switch (command.kind) {
    case "revealTop":
    case "filterSuit":
      return runCardBinding(game, state, next, seat, command);
    case "alternate": {
      const { op, ...actors } = command;
      const site = op.position && game.rules.requests?.[op.position];
      if (!site || !op.position) throw new Error("未链接的打出请求");
      promptResponse(game, {
        ...actors,
        position: op.position,
        version: site.version,
        next,
      });
      return;
    }
    case "duel":
      return runDuel(game, next, command);
    case "select": {
      promptSelection(game, command, next);
      return;
    }
    case "swapEquipment":
      return runSwapEquipment(game, next, command, skill);
    case "eachCard": {
      enqueue(game, next);
      for (const card of [...command.cards].reverse())
        enqueue(game, {
          ...next,
          locals: [
            ...next.locals,
            { kind: "cards", name: command.name, value: [card] },
          ],
          remaining: [command.body],
        });
      return;
    }
    case "extraDiscard": {
      game.push({
        kind: "discardRelay",
        mode: "extra",
        op: command,
        next,
        previous: 0,
      });
      return;
    }
    case "relay":
      return runRelay(game, next, seat, command);
    case "each":
    case "nearby":
      return runEach(game, next, seat, command);
    case "judge": {
      if (!skill) throw new Error("技能判定缺少来源");
      const target = seatOf(game, command.target);
      game.judge(1, {
        kind: "program",
        seat: target,
        skill,
        continuation: { next, op: command.op },
      });
      return;
    }
    case "consume":
      return runConsume(
        game,
        state,
        next,
        seat,
        command,
        phase?.kind === "character" ? phase.value : undefined,
      );
    case "splitColor":
    case "splitDeck":
      return runSplit(game, next, command);
    case "ifSameRank":
      return runIfSameRank(game, state, next, command);
    case "defeat": {
      game.die(seat);
      enqueue(game, next);
      return;
    }
    case "pickTarget":
      return runPickTarget(game, state, next, seat, command);
    case "choose":
      return runChoose(game, next, seat, command);
    case "preview":
      return runPreview(game, state, next, seat, command);
    case "attach":
    case "blockResponses":
    case "boostAttack":
    case "cancel":
    case "clearAura":
    case "clearStatuses":
    case "damage":
    case "discard":
    case "draw":
    case "endPhase":
    case "extraRanges":
    case "freeCards":
    case "gain":
    case "gainPoints":
    case "heal":
    case "healTo":
    case "increaseDamage":
    case "infuseAttack":
    case "loseAP":
    case "loseHp":
    case "move":
    case "reduceAPLimit":
    case "reduceDamage":
    case "reduceHPLimit":
    case "replaceJudgment":
    case "restoreAP":
    case "restrict":
    case "restrictOthers":
    case "reveal":
    case "shield":
    case "skip":
    case "skipPhases":
    case "status":
    case "toDiscard":
    case "turnDistance":
      applyEffect(game, state, next, seat, command);
      break;
    default:
      command satisfies never;
  }
}

function runCardBinding(
  game: Resolution,
  state: Execution,
  next: Execution,
  seat: Seat,
  command: Extract<Command, { kind: "revealTop" | "filterSuit" }>,
) {
  let value: string[];
  if (command.kind === "revealTop") {
    const cards = game.take(command.count);
    game.returnToDeck(cards, "top");
    if (cards.length)
      game.log(
        {
          kind: "showCards",
          character: game.characterRef(seat),
          materials: cards,
        },
        [seat],
      );
    value = cards.map(cardId);
  } else {
    const suits = command.cards.map((id) => instanceFace(game, id).suit);
    value = command.cards.filter((_, i) => {
      const suit = requireAt(suits, i, "花色");
      return command.match === "current"
        ? suit === state.card?.suit
        : suits.indexOf(suit) !== suits.lastIndexOf(suit);
    });
  }
  enqueue(game, next);
  enqueue(game, {
    ...next,
    remaining: [command.body],
    ...(command.kind === "revealTop"
      ? { revealedCards: [...(next.revealedCards ?? []), ...value] }
      : {}),
    locals: [...next.locals, { kind: "cards", name: command.name, value }],
  });
}

function runDuel(
  game: Resolution,
  next: Execution,
  command: Extract<Command, { kind: "duel" }>,
) {
  const a = seatOf(game, command.initiator),
    b = seatOf(game, command.opponent);
  if (
    !fighterAt(game.state.fighters, a).hand.length ||
    !fighterAt(game.state.fighters, b).hand.length
  ) {
    enqueue(game, next);
    return;
  }
  const { 赢, 平, 输 } = command;
  promptDuel(
    game,
    { kind: "duel", seats: [a, b], next, branches: { 赢, 平, 输 } },
    a,
  );
}

function runSwapEquipment(
  game: Resolution,
  next: Execution,
  command: Extract<Command, { kind: "swapEquipment" }>,
  skill: string | undefined,
) {
  const [a, b] = command.actors;
  if (a === undefined || b === undefined) throw new Error("交换装备缺少角色");
  const equipment = (owner: string) =>
    fighterAt(game.state.fighters, seatOf(game, owner)).piles.装备区 ?? [];
  const value = Math.abs(equipment(a).length - equipment(b).length);
  const transfer = (from: string, to: string) => ({
    来源: { 持有者: from, 区域列表: ["装备区"] as const },
    去向: { 区域: "装备区" as const, 持有者: to },
  });
  moveCards(
    game,
    seatOf(game, next.self),
    skill,
    transfer(a, b),
    transfer(b, a),
  );
  enqueue(game, next);
  enqueue(game, {
    ...next,
    locals: [...next.locals, { kind: "number", name: command.name, value }],
    remaining: [command.body],
  });
}

function runRelay(
  game: Resolution,
  next: Execution,
  seat: Seat,
  command: Extract<Command, { kind: "relay" }>,
) {
  const remaining = readContext(game, seat)
    .存活角色.filter((t) => t !== next.self)
    .map((t) => seatOf(game, t));
  const relay = {
    kind: "discardRelay" as const,
    mode: "others" as const,
    op: command.op,
    next,
    previous: command.initial,
    remaining,
  };
  if (remaining.length === 1 && remaining[0] !== undefined) {
    const [target] = remaining;
    game.waitFor({
      seat,
      title: { kind: "chooseSkillTarget", skill: next.program },
      handler: { kind: "relayTarget", relay, target },
      options: [
        {
          id: "0",
          label: {
            kind: "targetOption",
            characters: [game.characterId(target)],
          },
          targets: [target],
        },
      ],
    });
  } else game.push(relay);
}

function runEach(
  game: Resolution,
  next: Execution,
  seat: Seat,
  command: Extract<Command, { kind: "each" | "nearby" }>,
) {
  enqueue(game, next);
  const c = readContext(game, seat);
  const actors =
    command.kind === "each"
      ? command.actors
      : c.存活角色.filter(
          (t) => t !== command.center && c.查询距离(command.center, t) === 1,
        );
  for (const value of [...actors].reverse())
    enqueue(game, {
      ...next,
      locals: [
        ...next.locals,
        { kind: "character", name: command.name, value },
      ],
      remaining: [command.body],
    });
}

function runConsume(
  game: Resolution,
  state: Execution,
  next: Execution,
  seat: Seat,
  command: Extract<Command, { kind: "consume" }>,
  phase: string | undefined,
) {
  const fighter = fighterAt(game.state.fighters, seat);
  const r = command.resource;
  let owner = state.self;
  if (typeof r === "object" && r.owner) {
    if (phase === undefined) throw new Error("缺少阶段角色");
    owner = phase;
  }
  const value =
    r === "护盾"
      ? fighter.sp
      : discardInstances(
          game,
          seat,
          scoped(game, {
            持有者: owner,
            区域列表: [r === "装备区" ? "装备区" : "角色牌上方"],
            名称: typeof r === "object" ? r.pile : undefined,
          }).map(cardId),
        );
  if (r === "护盾") fighter.sp = 0;
  enqueue(game, next);
  enqueue(game, {
    ...next,
    remaining: [command.body],
    locals: [...next.locals, { kind: "number", name: command.name, value }],
  });
}

function runSplit(
  game: Resolution,
  next: Execution,
  command: Extract<Command, { kind: "splitColor" | "splitDeck" }>,
) {
  const cards =
    command.kind === "splitDeck"
      ? game.take(command.count)
      : command.cards.map((id) => instanceFace(game, id));
  if (command.kind === "splitDeck") game.returnToDeck(cards, "top");
  if (!cards.length) return enqueue(game, next);
  const wait: SplitWait = {
    kind: "split",
    preview: cards.map((c) => c.id),
    next,
    op:
      command.kind === "splitDeck"
        ? { kind: "splitDeck", group: command.group }
        : command.op,
  };
  return promptSplit(game, wait);
}

function runIfSameRank(
  game: Resolution,
  state: Execution,
  next: Execution,
  command: Extract<Command, { kind: "ifSameRank" }>,
) {
  const { op, cards } = command;
  const ranks = new Set(cards.map((id) => instanceFace(game, id).rank));
  const found = scoped(game, {
    持有者: state.self,
    名称: op.pile,
    区域列表: ["角色牌上方"],
  }).some((c) => ranks.has(c.rank));
  enqueue(game, {
    ...next,
    remaining: [found ? op.yes : op.no, ...next.remaining],
  });
}

function runPickTarget(
  game: Resolution,
  state: Execution,
  next: Execution,
  seat: Seat,
  command: Extract<Command, { kind: "pickTarget" }>,
) {
  const { op, maximum } = command;
  const options = targetSets(
    targetCandidates(game, seat, op.pool, next),
    maximum,
  ).filter((set) => set.length);
  const [first, ...rest] = options.map((targets, i) => ({
    id: String(i + (op.required ? 0 : 1)),
    targets,
    label: {
      kind: "targetOption" as const,
      characters: targets.map((t) => game.characterId(t)),
    },
  }));
  if (!first) return enqueue(game, next);
  game.waitFor({
    seat,
    title: { kind: "chooseSkillTarget", skill: state.program },
    handler: { kind: "pickTarget", options, next, op },
    options: op.required ? [first, ...rest] : withPass([first, ...rest]),
  });
}

function runChoose(
  game: Resolution,
  next: Execution,
  seat: Seat,
  command: Extract<Command, { kind: "choose" }>,
) {
  const who = seatOf(game, command.chooser);
  const options = command.options.filter(
    (branch) =>
      branch.discard <= fighterAt(game.state.fighters, who).hand.length &&
      (branch.body.kind !== "pickTarget" ||
        !branch.body.required ||
        targetCandidates(game, seat, branch.body.pool, next).length > 0),
  );
  const [first, ...rest] = options.map(({ label }, i) => ({
    id: String(i),
    label: { kind: "effectOption" as const, option: label },
  }));
  if (!first) throw new Error("选择缺少合法分支");
  game.waitFor({
    seat: who,
    title: { kind: "chooseEffectOption" },
    handler: { kind: "branchChoice", next, options },
    options: [first, ...rest],
  });
}

function runPreview(
  game: Resolution,
  state: Execution,
  next: Execution,
  seat: Seat,
  command: Extract<Command, { kind: "preview" }>,
) {
  const discard = command.source === "discard";
  const preview = discard
    ? game.state.discard.slice(0, command.count)
    : game.take(command.count);
  if (game.state.result) return;
  if (!discard) game.returnToDeck(preview, "top");
  const ids = preview.map((c) => c.id);
  const lanes = command.lanes.map((lane): Distribution["lanes"][number] =>
    lane.kind === "hand"
      ? {
          zone: "手牌区",
          owner: seatOf(game, lane.owner),
          count: lane.count,
          faceDown: false,
        }
      : {
          zone: "牌堆",
          order: lane.kind,
          count: lane.count,
          faceDown: false,
        },
  );
  game.waitFor({
    seat,
    title: { kind: "orderCards", skill: state.program, count: command.count },
    preview,
    handler: {
      ...waitForOrder(next, command.lanes, ids),
      ...(discard ? { source: "discard" as const } : {}),
    },
    options: [
      {
        id: "confirm",
        label: { kind: "confirmOrder" },
        selection: {
          count: command.count,
          cards: ids,
          distribution: {
            source: discard ? { zones: ["弃牌堆"] } : "top",
            lanes,
          },
        },
      },
    ],
  });
}
