import type { AnswerHandler } from "@gec/dsl/runtime/game";
import type { DiscardRelay } from "@gec/dsl/runtime/program";
import type { Resolution } from "../resolution/core";
import { cardId, characterId, scoped, seatOf } from "../state/zones";
import { fighterAt, requireAt } from "../types";
import { selectCards, withPass } from "./options";
import { discardInstances } from "./payments";

function offer(game: Resolution, relay: DiscardRelay) {
  const { previous, next } = relay;
  const seat =
    relay.mode === "others"
      ? requireAt(relay.remaining, 0, "弃牌接力座位")
      : seatOf(game, next.self);
  const cards = scoped(game, {
    持有者: characterId(game, seat),
    区域列表: ["手牌区", "装备区"],
  });
  const count = relay.mode === "others" ? previous + relay.op.increment : 1;
  return { seat, cards, count };
}
export function advanceRelay(game: Resolution, relay: DiscardRelay) {
  if (relay.mode === "others" && relay.remaining.length === 0) {
    if (relay.next.remaining.length) game.push(relay.next);
    return;
  }
  const { seat, cards, count } = offer(game, relay);
  const selection = selectCards(cards, count);
  const handler = {
    kind: "relayChoice" as const,
    relay,
    candidates: selection.cards,
  };
  if (cards.length < count && !game.rules.mode.concealResponses)
    return resumeRelay(game, handler, "pass", []);
  game.waitFor({
    seat,
    handler,
    title: { kind: "selectCards", skill: relay.next.program },
    preview: cards.some(
      (c) => !fighterAt(game.state.fighters, seat).hand.includes(c),
    )
      ? cards
      : undefined,
    options: withPass(
      cards.length < count
        ? []
        : [
            {
              id: "confirm",
              label: { kind: "confirmCardSelection" },
              selection,
            },
          ],
    ),
  });
}
export function resumeRelay(
  game: Resolution,
  { relay, candidates }: Extract<AnswerHandler, { kind: "relayChoice" }>,
  option: string,
  ids: number[],
) {
  const { next, op } = relay;
  const { seat, cards, count } = offer(game, relay);
  const self = seatOf(game, next.self);
  if (option === "pass" && !ids.length) {
    if (relay.mode === "extra") {
      if (next.remaining.length) game.push(next);
      game.push({
        ...next,
        locals: [
          ...next.locals,
          { kind: "number", name: op.name, value: relay.previous },
        ],
        remaining: [op.body],
      });
      return;
    }
    game.push(
      { ...relay, remaining: relay.remaining.slice(1), previous: 0 },
      {
        ...next,
        locals: [
          ...next.locals,
          { kind: "character", name: op.name, value: characterId(game, seat) },
        ],
        remaining: [op.body],
      },
    );
    return;
  }
  if (
    option !== "confirm" ||
    ids.length !== count ||
    new Set(ids).size !== count
  )
    throw new Error("弃牌数量无效");
  const selected = ids.map((id) => {
    const card = cards.find((c) => c.id === id);
    if (!card || !candidates.includes(id)) throw new Error("弃牌已移区");
    return cardId(card);
  });
  const actual = discardInstances(game, self, selected);
  game.push(
    relay.mode === "others"
      ? { ...relay, remaining: relay.remaining.slice(1), previous: actual }
      : { ...relay, previous: relay.previous + actual },
  );
}
