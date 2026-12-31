import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { z } from "zod";
import { selectPerspective } from "../../../game/execution/view";
import { perspectives } from "../../../game/perspective";
import { Random } from "../../../shared/runtime/services";
import { runTask, serialTasks } from "../../../shared/runtime/tasks";
import { connectRoom } from "../store";
import { present } from "./duel";
import {
  type Failure,
  livePeerServices,
  Network,
  type PeerHandlers,
  type PeerLink,
} from "./peer";
import {
  createTable,
  type Operation,
  packet,
  request,
  type Snapshot,
} from "./table";

const chatPacket = z.strictObject({
  kind: z.literal("chat"),
  round: z.int().nonnegative(),
  seat: z.int().nonnegative(),
  text: z.string().max(300).trim().min(1),
});

function randomSeed(services: Layer.Layer<Network | Random>) {
  return runTask(
    Effect.provide(
      Effect.gen(function* () {
        const random = yield* Random;
        const [seed] = random.uint32s(1);
        if (seed === undefined) throw new Error("缺少随机种子");
        return seed;
      }),
      services,
    ),
  );
}

export class Signaling extends Context.Service<
  Signaling,
  Pick<PeerLink, "local" | "accept">
>()("clash/Signaling") {}
export class SignalFailure extends Error {
  readonly _tag = "SignalFailure";
  constructor(cause: unknown) {
    super("联机协商失败", { cause });
  }
}
export function negotiate(code?: string) {
  return Effect.gen(function* () {
    const link = yield* Signaling;
    return yield* Effect.tryPromise({
      try: async () => (code === undefined ? link.local() : link.accept(code)),
      catch: (cause) => new SignalFailure(cause),
    });
  });
}

export async function createRoom(
  host: boolean,
  update: (state: Snapshot) => void,
  failed: (reason: Failure) => void,
  services: Layer.Layer<Network | Random> = livePeerServices,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  const tasks = serialTasks();
  const lifetime = new AbortController();
  const remote = connectRoom(lifetime.signal);
  const table = createTable(() => randomSeed(services));
  const peers = new Map<number, PeerLink>();
  let next = 1;
  let pending: number | undefined;
  let lastReport = "";
  let current: Snapshot | undefined;
  function cancel() {
    if (!host || pending === undefined) return;
    const link = peers.get(pending);
    peers.delete(pending);
    pending = undefined;
    link?.close();
  }
  function close() {
    if (lifetime.signal.aborted) return;
    signal?.removeEventListener("abort", close);
    lifetime.abort();
    tasks.close();
    lastReport = report();
    for (const link of peers.values()) link.close();
    peers.clear();
    if (current?.frames.length) remote.clear();
    current = undefined;
  }
  function fail(reason: Failure) {
    if (lifetime.signal.aborted) return;
    close();
    failed(reason);
  }
  function enqueue(task: () => Promise<void>) {
    void tasks.submit(task, () => fail("resolutionError"));
  }
  function send(state: Snapshot, op: Operation) {
    if (lifetime.signal.aborted) return;
    const { version, phase, round } = state;
    const input = { version, phase, round, op };
    if (host) enqueue(() => apply(0, input));
    else peers.get(0)?.send(input);
  }
  function chat(input: z.infer<typeof chatPacket>, sender?: number) {
    const { seat, text, round } = input;
    if (
      !current?.frames.length ||
      current.round !== round ||
      current.owners?.[seat] === undefined
    )
      return;
    if (host) {
      if (current.owners[seat] !== sender) return;
      for (const [id, link] of peers) if (id !== pending) link.send(input);
    }
    remote.chat(seat, text);
  }
  let sequence = 0;
  let awaiting: { id: number; seat: number; revision: number } | undefined;
  function display(state: Snapshot, rejected = false, submission?: number) {
    if (!remote.active() || (current && state.version < current.version))
      return;
    if (submission !== undefined && submission !== awaiting?.id) return;
    const previous = current;
    current = state;
    update(state);
    if (!remote.active()) return;
    if (!state.frames.length) {
      awaiting = undefined;
      if (previous?.frames.length) remote.clear();
      return;
    }
    const perspective = selectPerspective(
      state.frames.map((f) => f.game.seat),
      state.frames.find((f) => f.game.duel && f.game.decision)?.game.seat ??
        state.acting,
      remote.seat(),
    );
    function frameAt(seat: number) {
      const frame = state.frames.find((f) => f.game.seat === seat);
      if (!frame) throw new Error("缺少联机座位视图");
      return frame;
    }
    const frame = frameAt(perspective.viewingSeat);
    if (
      awaiting?.seat !== frame.game.seat ||
      awaiting?.revision !== frame.revision ||
      submission === awaiting?.id
    )
      awaiting = undefined;
    remote.receive({
      events: frame.events,
      ...perspectives(perspective, (seat) => present(frameAt(seat)).game),
      decisionId: frame.revision,
      busy: state.paused || !!awaiting,
      error: rejected ? { kind: "illegalAction" } : undefined,
      sendChat(seat, text) {
        const input = chatPacket.parse({
          kind: "chat",
          round: state.round,
          seat,
          text,
        });
        if (host) enqueue(async () => chat(input, 0));
        else peers.get(0)?.send(input);
      },
      sendAction(action) {
        if (
          current !== state ||
          state.paused ||
          frame.game.waitingFor !== undefined ||
          !remote.begin()
        )
          return;
        awaiting = {
          id: ++sequence,
          seat: frame.game.seat,
          revision: frame.revision,
        };

        send(state, {
          kind: "play",
          submission: sequence,
          seat: frame.game.seat,
          input: { revision: frame.revision, action },
        });
      },
    });
  }
  function deliver(id: number, rejected = false, submission?: number) {
    const state = table.snapshot(id);
    if (id === 0) display(state, rejected, submission);
    else peers.get(id)?.send({ state, rejected, submission });
  }
  function publish() {
    if (lifetime.signal.aborted) return;
    if (!table.available()) cancel();
    deliver(0);
    for (const id of peers.keys()) if (id !== pending) deliver(id);
  }
  async function apply(id: number, input: unknown) {
    if (await table.submit(id, input)) publish();
    else if (!lifetime.signal.aborted) {
      const op = request.safeParse(input).data?.op;
      deliver(id, true, op?.kind === "play" ? op.submission : undefined);
    }
  }
  async function open() {
    const id = host ? next++ : 0;
    pending = id;
    const handlers: PeerHandlers = {
      opened: () =>
        enqueue(async () => {
          if (!host || pending !== id) return;
          if (!table.join(id)) {
            cancel();
            return;
          }
          pending = undefined;
          publish();
        }),
      receive: (input) =>
        enqueue(async () => {
          if (!peers.has(id)) return;
          const message = chatPacket.safeParse(input);
          if (message.success) {
            if (!host || pending !== id) chat(message.data, id);
            return;
          }
          if (host) {
            if (pending !== id) await apply(id, input);
            return;
          }
          const { state, rejected, submission } = packet.parse(input);
          display(state, rejected, submission);
        }),
      failed: (reason) =>
        enqueue(async () => {
          const link = peers.get(id);
          if (!link) return;
          if (!host) return fail(reason);
          lastReport = link.report();
          peers.delete(id);
          if (pending === id) {
            pending = undefined;
            failed(reason);
          } else {
            table.leave(id);
            publish();
          }
        }),
    };
    const link = await runTask(
      Effect.provide(
        Effect.flatMap(Network, (n) => n.open(host, handlers)),
        services,
      ),
      lifetime.signal,
    );
    if (pending !== id || lifetime.signal.aborted) {
      link.close();
      throw new Error("Cancelled");
    }
    peers.set(id, link);
    return link;
  }
  async function exchange(code?: string) {
    if (host && code === undefined) {
      if (!table.available()) throw new Error("Closed");
      cancel();
    }
    let link: PeerLink | undefined;
    if (host && code === undefined) {
      link = await open();
    } else if (pending === undefined) {
      link = undefined;
    } else {
      link = peers.get(pending);
    }
    if (!link) throw new Error("Missing connection");
    return runTask(
      Effect.provide(negotiate(code), Layer.succeed(Signaling, link)),
      lifetime.signal,
    );
  }
  function report() {
    if (!peers.size) return lastReport;
    const logs = Array.from(peers, ([id, link]) =>
      host ? `#${id} ${link.report()}` : link.report(),
    );
    if (host && lastReport) logs.push(lastReport);
    return logs.join("\n") || lastReport;
  }
  signal?.addEventListener("abort", close, { once: true });
  try {
    if (host) publish();
    else await open();
  } catch (reason) {
    close();
    throw reason;
  }
  return {
    close,
    send,
    cancel,
    report,
    connect: () => peers.get(0)?.connect(),
    offer: () => exchange(),
    accept: (code: string) => exchange(code),
  };
}
