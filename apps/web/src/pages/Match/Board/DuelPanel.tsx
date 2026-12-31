import type { GameEvent, PreviewCard } from "@gec/engine/types";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { text } from "../../../shared/i18n/translator";
import { CardFace } from "../Hand/CardButton";
import * as S from "../styles";

type Slot = { seat: number; card?: PreviewCard };
const Face = motion.create(S.DisplayCard);
const back = { faceDown: true, id: -1 } as const;

export function DuelPanel({
  slots,
  events,
}: {
  slots?: Slot[];
  events: readonly GameEvent[];
}) {
  const [played, setPlayed] = useState(-1);
  const event = events.find((e) => e.id > played && e.message.kind === "duel");
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(-1);
  const [finished, setFinished] = useState(-1);
  const id = event?.id;
  useEffect(() => {
    if (id === undefined) return;
    const flip = window.setTimeout(() => setShown(id), reduced ? 0 : 420);
    const result = window.setTimeout(() => setFinished(id), reduced ? 0 : 670);
    const close = window.setTimeout(() => setPlayed(id), 2300);
    return () => {
      window.clearTimeout(flip);
      window.clearTimeout(result);
      window.clearTimeout(close);
    };
  }, [id, reduced]);
  const { t } = useTranslation();
  const revealed = event && shown === event.id;
  const pair =
    event?.message.kind === "duel"
      ? [
          {
            seat: event.message.character.seat,
            card: revealed ? event.message.first : back,
          },
          {
            seat: event.message.opponent.seat,
            card: revealed ? event.message.second : back,
          },
        ]
      : slots;
  if (!pair) return null;
  let title = text(t, "match.duel.title");
  let winner: number | undefined;
  if (revealed && finished === id && event.message.kind === "duel") {
    const { first, second, character, opponent } = event.message;
    if (first.rank !== second.rank)
      winner = first.rank > second.rank ? character.seat : opponent.seat;
    title =
      winner === undefined
        ? text(t, "match.duel.draw.status")
        : text(t, "match.duel.winner.status", { seat: winner + 1 });
  }
  return (
    <S.Duel role="status">
      <strong>{title}</strong>
      <section>
        {pair.map(({ seat, card }) => (
          <figure key={seat}>
            <figcaption>
              {text(t, "match.fighter.seatNumber.label", { seat: seat + 1 })}
            </figcaption>
            <S.DuelSlot data-winner={winner === seat}>
              {card ? (
                <Face
                  key={revealed ? "open" : "placed"}
                  initial={
                    reduced
                      ? false
                      : {
                          rotateY: revealed ? 90 : 0,
                          y: revealed ? 0 : 12,
                          opacity: 0,
                        }
                  }
                  animate={{
                    rotateY: event && !revealed && !reduced ? -90 : 0,
                    y: 0,
                    opacity: 1,
                  }}
                  transition={{
                    duration: reduced ? 0 : 0.24,
                    rotateY: {
                      delay: event && !revealed ? 0.22 : 0,
                      duration: reduced ? 0 : 0.2,
                    },
                  }}
                >
                  <CardFace card={card} />
                </Face>
              ) : (
                text(t, "match.duel.selecting.status")
              )}
            </S.DuelSlot>
          </figure>
        ))}
      </section>
    </S.Duel>
  );
}
