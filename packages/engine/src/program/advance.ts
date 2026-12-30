import type { Execution } from "@gec/dsl/runtime/program";
import { resolveDeath } from "../combat/death";
import type { Resolution } from "../resolution/core";
import { queueJudgment } from "../resolution/hits";
import { seatOf } from "../state/zones";
import { fighterAt } from "../types";
import { zoneCount } from "./activation";
import {
  runCardBinding,
  runDuel,
  runRelay,
  runSwapEquipment,
} from "./card-commands";
import { readContext } from "./dsl";
import { applyEffect } from "./effects";
import { runConsume, runEach } from "./flow-commands";
import { step } from "./interpreter";
import { enqueue } from "./queue";
import { promptResponse } from "./response";
import { promptSelection } from "./selection";
import {
  runChoose,
  runIfSameRank,
  runPickTarget,
  runPreview,
  runSplit,
} from "./selection-commands";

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
      queueJudgment(game, 1, {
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
      resolveDeath(game, seat);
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
