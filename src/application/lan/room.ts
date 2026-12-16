import { z } from "zod";
import { serialTasks } from "../../infrastructure/tasks";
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

type Duel = Awaited<ReturnType<typeof duel>>;
type Room =
  | { kind: "connecting" }
  | { kind: "selecting"; choices: string[] }
  | { kind: "invited"; first: string; choices: string[] }
  | { kind: "joining" }
  | { kind: "hosting"; match: Duel }
  | { kind: "joined" }
  | { kind: "closed" };

export function createRoom(
  host: boolean,
  select: (names: string[]) => void,
  failed: (reason: Failure) => void,
) {
  const candidates = host ? draftDuel(randomSeed()) : undefined;
  const tasks = serialTasks();
  let room: Room = { kind: "connecting" };
  const link = peer(
    host,
    () => {
      if (room.kind !== "connecting") return;
      const choices = candidates?.() ?? [];
      room = { kind: "selecting", choices };
      select(choices);
    },
    (input) => enqueue(() => receive(input)),
    fail,
  );

  function fail(reason: Failure) {
    if (room.kind === "closed") return;
    room = { kind: "closed" };
    tasks.close();
    if (!useMatch.getState().game?.result) {
      useMatch.getState().leave();
      failed(reason);
    }
  }
  function enqueue(task: () => Promise<void>) {
    void tasks.submit(task, () => {
      fail("resolutionError");
      link.close();
    });
  }
  function display(frame: Frame, rejected = false) {
    const current = useMatch.getState();
    if (room.kind !== "hosting" && room.kind !== "joined") return;
    if (frame.revision < (current.decisionId ?? -1)) return;
    if (current.decisionId === frame.revision && !rejected) return;
    const owner = room;
    useMatch.setState({
      ...present(frame),
      decisionId: frame.revision,
      busy: false,
      error: rejected ? { kind: "illegalAction" } : undefined,
      sendAction(action) {
        if (room !== owner || useMatch.getState().decisionId !== frame.revision)
          return;
        const input = { revision: frame.revision, action };
        useMatch.setState({ busy: true, error: undefined });
        if (room !== owner) return;
        if (owner.kind === "hosting") enqueue(() => apply(owner, 0, input));
        else link.send(input);
      },
    });
  }
  type Hosting = Extract<Room, { kind: "hosting" }>;
  function publish(owner: Hosting) {
    if (room !== owner) return;
    display(owner.match.frame(0));
    if (room === owner)
      link.send({ frame: owner.match.frame(1), rejected: false });
  }
  async function apply(owner: Hosting, seat: 0 | 1, input: unknown) {
    if (room !== owner) return;
    const accepted = await owner.match.submit(seat, input);
    if (room !== owner) return;
    if (accepted) publish(owner);
    else if (seat) link.send({ frame: owner.match.frame(1), rejected: true });
    else display(owner.match.frame(0), true);
  }
  async function receive(input: unknown) {
    const current = room;
    switch (current.kind) {
      case "hosting":
        return apply(current, 1, input);
      case "invited": {
        if (typeof input !== "string" || !current.choices.includes(input))
          return;
        const match = await duel(current.first, input, randomSeed());
        if (room !== current) return;
        room = { kind: "hosting", match };
        publish(room);
        return;
      }
      case "selecting": {
        if (host) return;
        const choices = options.parse(input);
        room = { kind: "selecting", choices };
        select(choices);
        return;
      }
      case "joining":
      case "joined": {
        const { frame, rejected } = update.parse(input);
        if (current.kind === "joining") room = { kind: "joined" };
        display(frame, rejected);
        return;
      }
      case "connecting":
      case "closed":
        return;
    }
  }
  function pick(name: string) {
    if (room.kind !== "selecting" || !room.choices.includes(name)) return;
    room = candidates
      ? { kind: "invited", first: name, choices: candidates(name) }
      : { kind: "joining" };
    select([]);
    link.send(room.kind === "invited" ? room.choices : name);
  }
  return {
    connect: link.connect,
    report: link.report,
    offer: link.local,
    accept: link.accept,
    pick,
    close() {
      room = { kind: "closed" };
      tasks.close();
      link.close();
      useMatch.getState().leave();
    },
  };
}
