import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { useMatch } from "../../../../application/match";
import type { GameEvent, Seat } from "../../../../engine/types";
import { copy, formatMessage } from "../../../i18n";
import * as S from "./styles";

type Game = NonNullable<ReturnType<typeof useMatch.getState>["game"]>;
const seatDigits = [..."一二三四五六七八"];
export function eventSeats(t: Parameters<typeof copy>[0], event: GameEvent) {
  return event.seats
    ?.map((seat) => copy(t, "seatNumber", { seat: seat + 1 }))
    .join(" · ");
}

export function MatchInfo({
  game,
  events,
  inert,
}: {
  game: Game;
  events: readonly GameEvent[];
  inert: boolean;
}) {
  const { t } = useTranslation();
  const [showLog, setShowLog] = useState(true);
  const [seat, setSeat] = useState<Seat>();
  const log = useRef<HTMLDivElement>(null);
  const shown = useMemo(
    () =>
      seat === undefined
        ? events
        : events.filter((event) => event.seats?.includes(seat)),
    [events, seat],
  );
  useEffect(() => {
    if (showLog && shown.length && log.current)
      log.current.scrollTop = log.current.scrollHeight;
  }, [showLog, shown]);
  return (
    <S.Sidebar data-guide="log" inert={inert}>
      <S.Tabs>
        <button
          type="button"
          aria-pressed={!showLog}
          onClick={() => setShowLog(false)}
        >
          {copy(t, "objective")}
        </button>
        <button
          type="button"
          aria-pressed={showLog}
          onClick={() => setShowLog(true)}
        >
          {copy(t, "matchLog")}
        </button>
      </S.Tabs>
      {showLog ? (
        <>
          <S.Tabs aria-label={copy(t, "filterEvents")}>
            <button
              type="button"
              aria-pressed={seat === undefined}
              onClick={() => setSeat(undefined)}
            >
              {copy(t, "allSeats")}
            </button>
            {game.fighters.map(({ fighter }, index) => (
              <button
                key={fighter.instanceId ?? index}
                type="button"
                aria-pressed={seat === index}
                aria-label={copy(t, "seatNumber", { seat: index + 1 })}
                onClick={() => setSeat(index)}
              >
                {seatDigits[index] ?? index + 1}
              </button>
            ))}
          </S.Tabs>
          <S.Log
            ref={log}
            role="log"
            tabIndex={0}
            aria-live="off"
            aria-label={copy(t, "log")}
          >
            {shown.map((event) => (
              <div key={event.id}>
                <small>{eventSeats(t, event)}</small>
                {formatMessage(t, event.message)}
              </div>
            ))}
          </S.Log>
        </>
      ) : (
        <section>
          <h2>{game.mode}</h2>
          <p>{game.objective}</p>
        </section>
      )}
    </S.Sidebar>
  );
}
