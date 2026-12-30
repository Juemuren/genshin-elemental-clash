import type { GameEvent } from "@gec/engine/types";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { copy } from "../../i18n";
import { CardFace } from "./CardButton";
import { JudgmentPanel } from "./JudgmentPanel";
import { EventMessage } from "./MatchInfo";
import * as S from "./styles";

const AnimatedCard = motion.create(S.DisplayCard);
const broadcastKinds = new Set([
  "judged",
  "judgmentReplaced",
  "played",
  "convertedResponse",
  "convertedUse",
  "playedResponse",
  "discarded",
  "autoDiscard",
  "discardedCard",
  "gainedCardsFrom",
  "skillActivated",
  "dodged",
  "rescued",
]);

export function Broadcast({
  events,
  replacing,
  prioritizeJudgment,
  reveal,
}: {
  events: readonly GameEvent[];
  replacing: boolean;
  prioritizeJudgment: boolean;
  reveal: (id: number) => void;
}) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const [played, setPlayed] = useState(-1);

  const pending = replacing
    ? events.findLast(
        ({ message }) =>
          message.kind === "judged" || message.kind === "judgmentReplaced",
      )
    : undefined;
  const event =
    pending ??
    (prioritizeJudgment
      ? events.find(
          ({ id, message }) => id > played && message.kind === "judged",
        )
      : undefined) ??
    events.find(
      ({ id, message }) => id > played && broadcastKinds.has(message.kind),
    );
  const judgmentId = event?.message.kind === "judged" ? event.id : undefined;
  useEffect(() => {
    if (judgmentId !== undefined && reduced) reveal(judgmentId);
  }, [judgmentId, reduced, reveal]);
  useEffect(() => {
    if (!pending && played >= 0) reveal(played);
  }, [played, pending, reveal]);
  useEffect(() => {
    if (pending) {
      setPlayed(pending.id);
      return;
    }
    if (!event) return;
    if (prioritizeJudgment && event.message.kind === "judged")
      setPlayed(event.id - 1);
    const timer = window.setTimeout(
      () => {
        setPlayed(event.id);
      },
      event.message.kind === "judged" ? 2000 : 1500,
    );
    return () => window.clearTimeout(timer);
  }, [event, pending, prioritizeJudgment]);
  if (!event) return null;
  const { message } = event;

  if (message.kind === "judged" || message.kind === "judgmentReplaced")
    return (
      <JudgmentPanel
        reveal={reveal}
        id={event.id}
        message={message}
        waiting={replacing}
      />
    );
  const cards = event.cards ?? ("face" in message ? [message.face] : []);
  return (
    <S.Broadcast key={event.id}>
      <div aria-live="polite">
        <EventMessage event={event} />
      </div>
      <S.CenterCards>
        {cards.slice(0, 4).map((card) => (
          <AnimatedCard
            key={card.id}
            initial={
              reduced
                ? false
                : {
                    opacity: 0,
                    rotateY: 85,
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
