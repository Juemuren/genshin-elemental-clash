import type { Execution } from "@gec/dsl/runtime/program";
import { moveCards } from "../actions/payments";
import type { Resolution } from "../resolution/core";
import { returnToDeck, takeCards } from "../state/cards";
import { cardId, instanceFace, seatOf } from "../state/zones";
import { fighterAt, requireAt, type Seat } from "../types";
import { readContext } from "./dsl";
import type { Command } from "./interpreter";
import { enqueue } from "./queue";
import { promptDuel } from "./response";

export function runCardBinding(
  game: Resolution,
  state: Execution,
  next: Execution,
  seat: Seat,
  command: Extract<Command, { kind: "revealTop" | "filterSuit" }>,
) {
  let value: string[];
  if (command.kind === "revealTop") {
    const cards = takeCards(game, command.count);
    returnToDeck(game, cards, "top");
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

export function runDuel(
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

export function runSwapEquipment(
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

export function runRelay(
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
