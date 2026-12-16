import { z } from "zod";
import { useMatch } from "../match";
import { draftDuel, duel, type Frame, present } from "./duel";
import { type Failure, peer } from "./peer";

const options = z.array(z.string()).min(1).max(8);
const update = z.object({
  frame: z.custom<Frame>((value) => {
    const f = value as Frame;
    return (
      Number.isSafeInteger(f?.revision) &&
      f.game?.seat === 1 &&
      Array.isArray(f.game.offers) &&
      Array.isArray(f.game.player?.hand) &&
      Array.isArray(f.events) &&
      !!f.costs
    );
  }),
  rejected: z.boolean(),
});
function randomSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

export function createRoom(
  host: boolean,
  select: (names: string[]) => void,
  failed: (reason: Failure) => void,
) {
  const candidates = host ? draftDuel(randomSeed()) : undefined;
  let first: string | undefined;
  let match: Awaited<ReturnType<typeof duel>> | undefined;
  let choices: string[] = [];
  let active = true;
  const link = peer(
    host,
    () => {
      if (candidates) {
        choices = candidates();
        select(choices);
      } else select([]);
    },
    (input) => enqueue(() => receive(input)),
    (reason) => {
      if (!active) return;
      active = false;
      if (!useMatch.getState().game?.result) {
        useMatch.getState().leave();
        failed(reason);
      }
    },
  );
  // 本机与远端指令共用队列，等待上一次异步结算提交版本后再校验下一条。
  let queue = Promise.resolve();
  function enqueue(task: () => Promise<void>) {
    queue = queue
      .then(() => (active ? task() : undefined))
      .catch(() => {
        if (!active) return;
        active = false;
        link.close();
        useMatch.getState().leave();
        failed("resolutionError");
      });
  }
  function display(frame: Frame, rejected = false) {
    const current = useMatch.getState();
    if (!active || frame.revision < (current.decisionId ?? -1)) return;
    if (current.decisionId === frame.revision && !rejected) return;
    useMatch.setState({
      ...present(frame),
      decisionId: frame.revision,
      busy: false,
      error: rejected ? { kind: "illegalAction" } : undefined,
      sendAction(action) {
        if (!active || useMatch.getState().decisionId !== frame.revision)
          return;
        const input = { revision: frame.revision, action };
        useMatch.setState({ busy: true, error: undefined });
        if (host) enqueue(() => apply(0, input));
        else link.send(input);
      },
    });
  }
  function publish() {
    if (!active || !match) return;
    display(match.frame(0));
    link.send({ frame: match.frame(1), rejected: false });
  }
  async function apply(seat: 0 | 1, input: unknown) {
    if (!match) return;
    const accepted = await match.submit(seat, input);
    if (!active) return;
    if (accepted) publish();
    else if (seat) link.send({ frame: match.frame(1), rejected: true });
    else display(match.frame(0), true);
  }
  async function receive(input: unknown) {
    if (host) {
      if (match) return apply(1, input);
      if (!first || typeof input !== "string" || !choices.includes(input))
        return;
      match = await duel(first, input, randomSeed());
      publish();
    } else if (Array.isArray(input) && !useMatch.getState().game) {
      choices = options.parse(input);
      select(choices);
    } else {
      const { frame, rejected } = update.parse(input);
      display(frame, rejected);
    }
  }
  function pick(name: string) {
    if (!active || !choices.includes(name) || first) return;
    first = name;
    select([]);
    if (candidates) {
      choices = candidates(name);
      link.send(choices);
    } else link.send(name);
  }
  return {
    connect: link.connect,
    report: link.report,
    offer: link.local,
    accept: link.accept,
    pick,
    close() {
      active = false;
      link.close();
      useMatch.getState().leave();
    },
  };
}
