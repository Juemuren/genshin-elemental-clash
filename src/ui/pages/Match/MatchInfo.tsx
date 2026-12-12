import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { useMatch } from "../../../application/match";
import type { GameEvent, Seat } from "../../../engine/types";
import { copy, formatMessage } from "../../i18n";
import { SuitText } from "./SuitText";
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
  const [tab, setTab] = useState<"objective" | "matchLog" | "chat">("matchLog");
  const [messages, setMessages] = useState<
    { id: number; seat: Seat; text: string }[]
  >([]);
  const [draft, setDraft] = useState("");
  const chat = useRef<HTMLDivElement>(null);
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
    if (tab === "matchLog" && shown.length && log.current)
      log.current.scrollTop = log.current.scrollHeight;
  }, [tab, shown]);
  useEffect(() => {
    if (tab === "chat" && messages.length && chat.current)
      chat.current.scrollTop = chat.current.scrollHeight;
  }, [tab, messages]);
  return (
    <S.Sidebar data-guide="log" inert={inert}>
      <S.Tabs>
        {(["objective", "matchLog", "chat"] as const).map((item) => (
          <button
            type="button"
            key={item}
            aria-pressed={tab === item}
            onClick={() => setTab(item)}
          >
            {copy(t, item)}
          </button>
        ))}
      </S.Tabs>
      {tab === "matchLog" ? (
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
                <SuitText>{formatMessage(t, event.message)}</SuitText>
              </div>
            ))}
          </S.Log>
        </>
      ) : tab === "chat" ? (
        <>
          <S.Log
            ref={chat}
            role="log"
            aria-label={copy(t, "chat")}
            tabIndex={0}
          >
            {messages.map(({ id, seat, text }) => (
              <div key={id}>
                <small>{copy(t, "seatNumber", { seat: seat + 1 })}</small>
                {text}
              </div>
            ))}
          </S.Log>
          <S.ChatForm
            onSubmit={(event) => {
              event.preventDefault();
              const text = draft.trim();
              if (!text) return;
              setMessages((previous) => [
                ...previous,
                { id: previous.length + 1, seat: game.seat, text },
              ]);
              setDraft("");
            }}
          >
            <input
              aria-label={copy(t, "chatInput")}
              placeholder={copy(t, "chatInput")}
              value={draft}
              maxLength={300}
              onChange={(event) => setDraft(event.target.value)}
            />
            <button type="submit" disabled={!draft.trim()}>
              {copy(t, "sendChat")}
            </button>
          </S.ChatForm>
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
