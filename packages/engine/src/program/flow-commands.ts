import type { Execution } from "@gec/dsl/runtime/program";
import { discardInstances } from "../actions/payments";
import type { Resolution } from "../resolution/core";
import { cardId, scoped } from "../state/zones";
import { fighterAt, type Seat } from "../types";
import { readContext } from "./dsl";
import type { Command } from "./interpreter";
import { enqueue } from "./queue";

export function runEach(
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

export function runConsume(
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
