import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { GameEvent } from "../../../engine/types";
import { copy, formatMessage } from "../../i18n";
import { CardFace } from "./CardButton";
import { eventSeats } from "./MatchInfo";
import * as S from "./styles";

const broadcastKinds = new Set([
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
  const [played, setPlayed] = useState(-1);
  const event = events.find(
    ({ id, message }) => id > played && broadcastKinds.has(message.kind),
  );
  useEffect(() => {
    if (!event) return;
    const timer = window.setTimeout(() => setPlayed(event.id), 1700);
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
        {cards.slice(0, 4).map((card) => (
          <S.DisplayCard key={card.id}>
            <CardFace card={card} />
          </S.DisplayCard>
        ))}
        {cards.length > 4 && (
          <span>{copy(t, "moreCards", { count: cards.length - 4 })}</span>
        )}
      </S.CenterCards>
    </S.Broadcast>
  );
}
