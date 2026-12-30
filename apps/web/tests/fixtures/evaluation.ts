import type { BotController, DecisionRequest } from "@gec/controllers";
import { type Action, requireAt } from "@gec/engine/types";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { createExecution } from "../../src/application/match/execution";
import type { MatchConfig } from "../../src/application/record";
import {
  ControllerFailure,
  DecisionServices,
  decision,
  liveDecisions,
} from "../../src/application/thinking-time";
import { runTask } from "../../src/infrastructure/tasks";

type Strategy = () => BotController;
interface Scenario extends Pick<MatchConfig, "mode" | "setup"> {
  candidate: Strategy;
  opponent: Strategy;
  maxDecisions: number;
  signal?: AbortSignal;
  onProgress?: (step: {
    seed: number;
    candidateSeat: number;
    decisions: number;
    round: number;
    seat: number;
    phase: DecisionRequest["prompt"]["kind"];
  }) => void;
}

interface Trial extends Scenario {
  seed: number;
  candidateSeat: number;
  onSample?: (request: DecisionRequest, action: Action, ms: number) => void;
}

interface Plan extends Scenario {
  seeds: readonly number[];
  seats: readonly number[];
  onStart?: (seed: number, candidateSeat: number) => void;
  onGame?: (game: Awaited<ReturnType<typeof playTrial>>) => void;
}

// 与正式对局共用控制器的异步边界，仅移除界面最短等待。
const instant = Layer.effect(
  DecisionServices,
  Effect.map(DecisionServices, ({ decide }) => ({
    decide,
    wait: () => Effect.void,
  })),
).pipe(Layer.provide(liveDecisions));

export async function playTrial(trial: Trial) {
  const { mode, setup, seed, candidateSeat, maxDecisions, signal } = trial;
  signal?.throwIfAborted();
  if (!Number.isSafeInteger(maxDecisions) || maxDecisions < 1)
    throw new RangeError("决策次数上限必须是正整数");
  const { engine, botRequest, act, visible } = createExecution(mode, setup, {
    continueAfterElimination: true,
  });
  requireAt(engine.seats, candidateSeat, "参测座位");
  const bots = engine.seats.map((_, seat) =>
    seat === candidateSeat ? trial.candidate() : trial.opponent(),
  );
  let { state } = await engine.start(seed);
  const turn: number[] = [];
  const response: number[] = [];
  for (let count = 0; !state.result; count++) {
    signal?.throwIfAborted();
    if (count >= maxDecisions)
      throw new Error(
        `${mode}决策超限，种子 ${seed}，参测座位 ${candidateSeat}`,
      );
    const seat = state.decision?.seat ?? state.turn;
    const current = botRequest(state, seat);
    if (!current) throw new Error(`座位 ${seat} 缺少决策请求`);
    trial.onProgress?.({
      seed,
      candidateSeat,
      decisions: count,
      round: state.round,
      seat,
      phase: current.prompt.kind,
    });
    const sample =
      seat === candidateSeat && trial.onSample
        ? structuredClone(current)
        : undefined;
    const controller = requireAt(bots, seat, "控制器");
    const [elapsed, action] = await runTask(
      decision(controller, current).pipe(Effect.timed, Effect.provide(instant)),
      signal,
    );
    signal?.throwIfAborted();
    const result = await act(state, seat, action);
    signal?.throwIfAborted();
    if (!result.ok) throw new ControllerFailure(result.error, "invalidAction");
    controller.applied?.(current, action, visible(result.state, seat));
    if (seat === candidateSeat) {
      const ms = Duration.toMillis(elapsed);
      const times = seat === state.turn ? turn : response;
      times.push(ms);
      if (sample) trial.onSample?.(sample, structuredClone(action), ms);
    }
    state = result.state;
  }
  signal?.throwIfAborted();
  // local 指定引擎的结算视角，不决定谁接管座位。国战的最终阵营可能在亮将后改变。
  const team = requireAt(engine.teamsFor(state), candidateSeat, "参测阵营");
  const winner = state.winningTeam;
  if (state.result !== "draw" && winner === undefined)
    throw new Error(`${mode}未提供胜方阵营，无法计分`);
  return { seed, candidateSeat, team, winner, turn, response };
}

export function latency(times: readonly number[]) {
  const count = times.length;
  const sorted = times.toSorted((a, b) => a - b);
  const percentile = (p: number) => sorted[Math.ceil(count * p) - 1];
  return {
    count,
    meanMs: count ? times.reduce((sum, ms) => sum + ms, 0) / count : undefined,
    medianMs: count
      ? (requireAt(sorted, Math.floor((count - 1) / 2), "中位数") +
          requireAt(sorted, Math.floor(count / 2), "中位数")) /
        2
      : undefined,
    p90Ms: percentile(0.9),
    p95Ms: percentile(0.95),
    under30s: times.filter((ms) => ms < 30000).length,
  };
}

export async function evaluate(plan: Plan) {
  const games = [];
  if (!plan.seeds.length || !plan.seats.length)
    throw new Error("评测需要种子和参测座位");
  for (const seed of plan.seeds) {
    for (const candidateSeat of plan.seats) {
      plan.onStart?.(seed, candidateSeat);
      const game = await playTrial({ ...plan, seed, candidateSeat });
      plan.onGame?.(game);
      games.push(game);
    }
  }
  return { mode: plan.mode, games, ...summarizeGames(games) };
}

export function summarizeGames(
  games: readonly Awaited<ReturnType<typeof playTrial>>[],
) {
  if (!games.length) throw new Error("缺少已结算对局");
  const wins = games.filter(({ team, winner }) => team === winner).length;
  const draws = games.filter(({ winner }) => winner === undefined).length;
  const turn = games.flatMap((game) => game.turn);
  const response = games.flatMap((game) => game.response);
  return {
    count: games.length,
    wins,
    draws,
    losses: games.length - wins - draws,
    winRate: wins / games.length,
    total: latency([...turn, ...response]),
    turn: latency(turn),
    response: latency(response),
  };
}
