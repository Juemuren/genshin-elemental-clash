import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { GameEvent } from "../../../engine/types";
import { copy, formatMessage } from "../../i18n";
import { CardFace } from "./CardButton";
import { eventSeats } from "./MatchInfo";
import * as S from "./styles";

const AnimatedCard = motion.create(S.DisplayCard);
const broadcastKinds = new Set([
  "judged",
  "judgmentReplaced",
  "duel",
  "played",
  "playedResponse",
  "discarded",
  "autoDiscard",
  "discardedCard",
  "gainedCardsFrom",
  "skillActivated",
  "dodged",
  "guarded",
  "rescued",
]);

export function Broadcast({ events }: { events: readonly GameEvent[] }) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const [played, setPlayed] = useState(-1);
  const event = events.find(
    ({ id, message }) => id > played && broadcastKinds.has(message.kind),
  );
  useEffect(() => {
    if (!event) return;
    const timer = window.setTimeout(() => setPlayed(event.id), 1500);
    return () => window.clearTimeout(timer);
  }, [event]);
  if (!event) return null;
  const { message } = event;
  const cards = event.cards ?? ("face" in message ? [message.face] : []);
  return (
    <S.Broadcast key={event.id}>
      <small>{eventSeats(t, event)}</small>
      <div aria-live="polite">{formatMessage(t, message)}</div>
      <S.CenterCards>
        {cards.slice(0, 4).map((card, index) => (
          <AnimatedCard
            key={card.id}
            initial={
              reduced
                ? false
                : {
                    opacity: 0,
                    rotateY: 85,
                    x: message.kind === "duel" ? (index ? 65 : -65) : 0,
                    y: 12,
                  }
            }
            animate={{ opacity: 1, rotateY: 0, x: 0, y: 0 }}
          >
            <CardFace card={card} />
          </AnimatedCard>
        ))}
        {cards.length > 4 && (
          <span>{copy(t, "card.moreCards", { count: cards.length - 4 })}</span>
        )}
      </S.CenterCards>
    </S.Broadcast>
  );
}
