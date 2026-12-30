import type { Execution, SplitWait } from "@gec/dsl/runtime/program";
import { withPass } from "../actions/options";
import type { Resolution } from "../resolution/core";
import { returnToDeck, takeCards } from "../state/cards";
import { instanceFace, scoped, seatOf } from "../state/zones";
import { type Distribution, fighterAt, type Seat } from "../types";
import { promptSplit } from "./allocation";
import { targetSets } from "./dsl";
import { type Command, waitForOrder } from "./interpreter";
import { enqueue } from "./queue";
import { targetCandidates } from "./selection";

export function runSplit(
  game: Resolution,
  next: Execution,
  command: Extract<Command, { kind: "splitColor" | "splitDeck" }>,
) {
  const cards =
    command.kind === "splitDeck"
      ? takeCards(game, command.count)
      : command.cards.map((id) => instanceFace(game, id));
  if (command.kind === "splitDeck") returnToDeck(game, cards, "top");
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

export function runIfSameRank(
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

export function runPickTarget(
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

export function runChoose(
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

export function runPreview(
  game: Resolution,
  state: Execution,
  next: Execution,
  seat: Seat,
  command: Extract<Command, { kind: "preview" }>,
) {
  const discard = command.source === "discard";
  const preview = discard
    ? game.state.discard.slice(0, command.count)
    : takeCards(game, command.count);
  if (game.state.result) return;
  if (!discard) returnToDeck(game, preview, "top");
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
