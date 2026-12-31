import type { GameEvent, GameMessage, Seat } from "@gec/engine/types";
import {
  type PointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { type Match, receiveChat, useMatch } from "../../../features/session";
import { cardFace, entity, formatMessage } from "../../../game/messages";
import type { MessageEntity } from "../../../game/messages/format-message";
import { text } from "../../../shared/i18n/translator";
import { characterDetails, ruleDetails } from "../EntityDetails";
import { cardDetails } from "../Hand/CardButton";
import { localPointer } from "../navigation/localPointer";
import { SuitText } from "../SuitText";
import * as S from "../styles";
import type { DetailBinding, DetailContent } from "../useDetails";
import { logRows } from "./logRows";

const tabLabels = {
  objective: "match.info.objective.label",
  matchLog: "match.info.matchLog.label",
  chat: "match.info.chat.label",
} as const;

export function EventMessage({
  event,
  compact,
  inspect,
}: {
  event: Pick<GameEvent, "cards" | "seats"> & {
    message: GameMessage;
    shown?: number[];
  };
  compact?: boolean;
  inspect?: DetailBinding;
}) {
  const { t } = useTranslation();
  const hiddenGeneral = text(t, "match.fighter.hiddenGeneral.label");
  const items: MessageEntity[] = [];
  const token = (item: MessageEntity) => `\uE000${items.push(item) - 1}\uE001`;
  const formatted = formatMessage(
    t,
    event.message,
    token,
    inspect ? event.cards : undefined,
    compact,
  );
  const occurrences = new Map<string, number>();
  let position = 0;
  const parts = formatted.split(/\uE000(\d+)\uE001/).map((part, index) => {
    if (index % 2 === 0) return part;
    const item = items[Number(part)];
    if (!item) return part;
    const { group, id, general } = item;
    const face =
      item.face ??
      (group === "cards"
        ? event.cards?.find((card) => card.kind === id)
        : undefined);
    const name = entity(t, group, id, "name");
    const character = group === "characters";
    const count = occurrences.get(part) ?? 0;
    occurrences.set(part, count + 1);
    const key = `${part}-${count}`;
    const seat = item.character?.seat ?? event.seats?.[position];
    const shown = item.character
      ? item.character.shown
      : event.shown?.[position];
    if (character && general !== "main") position++;
    const label = (
      <>
        {general !== "deputy" && "【"}
        {character &&
          general !== "deputy" &&
          seat !== undefined &&
          text(t, "match.info.seat.label", {
            seat: seatDigits[seat] ?? String(seat + 1),
          })}
        {face && (
          <>
            <S.EventFace>
              <SuitText>{cardFace(t, face)}</SuitText>
            </S.EventFace>
            {" · "}
          </>
        )}
        {character && shown === 2 && `${hiddenGeneral} | `}
        {character && shown === 0
          ? `${hiddenGeneral} | ${hiddenGeneral}`
          : name}
        {character && shown === 1 && ` | ${hiddenGeneral}`}
        {general !== "main" && "】"}
      </>
    );
    if (!inspect || (character && shown === 0))
      return <span key={key}>{label}</span>;
    let detail: DetailContent | string;
    if (group === "cards") {
      detail = cardDetails(t, id, face);
    } else if (group === "characters") {
      detail = characterDetails(t, id);
    } else {
      detail = ruleDetails(t, id, group);
    }
    return (
      <S.LogEntity key={key} {...inspect(detail)}>
        {label}
      </S.LogEntity>
    );
  });
  return <>{parts}</>;
}

type Game = NonNullable<Match["game"]>;
const seatDigits = [..."一二三四五六七八"];

export function MatchInfo({
  browsing,
  counters,
  game,
  events,
  inert,
  inspect,
}: {
  browsing?: boolean;
  counters: React.ReactNode;
  game: Game;
  events: readonly GameEvent[];
  inert: boolean;
  inspect: DetailBinding;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<"objective" | "matchLog" | "chat">("matchLog");
  useEffect(() => {
    if (browsing) setTab("matchLog");
  }, [browsing]);
  const messages = useMatch((state) => state.messages);
  const sendChat = useMatch((state) => state.sendChat) ?? receiveChat;
  const [draft, setDraft] = useState("");
  const chat = useRef<HTMLDivElement>(null);
  const [seat, setSeat] = useState<Seat>();
  const log = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    top: number;
    left: number;
  } | null>(null);
  const scrollHandlers = {
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      const node = event.currentTarget;
      if (
        event.pointerType !== "touch" ||
        !event.isPrimary ||
        !node.closest('[data-rotated="true"]')
      )
        return;
      node.setPointerCapture(event.pointerId);
      drag.current = {
        id: event.pointerId,
        ...localPointer(event, node),
        top: node.scrollTop,
        left: node.scrollLeft,
      };
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      const start = drag.current;
      if (start?.id !== event.pointerId) return;
      const node = event.currentTarget;
      const { x, y } = localPointer(event, node);
      node.scrollTo(start.left + start.x - x, start.top + start.y - y);
    },
    onLostPointerCapture(event: PointerEvent<HTMLDivElement>) {
      if (drag.current?.id === event.pointerId) drag.current = null;
    },
  };
  const shown = useMemo(() => logRows(events, seat), [events, seat]);
  const position = useRef({
    seat,
    top: 0,
    follow: true,
    last: shown.at(-1)?.id,
  });
  const [unread, setUnread] = useState(false);
  const followLog = useCallback(() => {
    position.current.follow = true;
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
    setUnread(false);
  }, []);
  const last = shown.at(-1)?.id;
  useLayoutEffect(() => {
    const previous = position.current;
    if (previous.seat !== seat || last === undefined || previous.follow)
      followLog();
    else {
      if (last !== previous.last) setUnread(true);
      if (tab === "matchLog" && log.current)
        log.current.scrollTop = previous.top;
    }
    previous.last = last;
    previous.seat = seat;
  }, [tab, seat, last, followLog]);
  useEffect(() => {
    if (tab === "chat" && messages.length && chat.current)
      chat.current.scrollTop = chat.current.scrollHeight;
  }, [tab, messages]);
  const renderTab = () => {
    if (tab === "matchLog") {
      return (
        <>
          <S.SeatFilters aria-label={text(t, "match.info.filterEvents.label")}>
            <button
              type="button"
              aria-pressed={seat === undefined}
              onClick={() => setSeat(undefined)}
            >
              {text(t, "match.info.allSeats.option")}
            </button>
            {game.fighters.map(({ fighter }, index) => (
              <button
                key={fighter.instanceId ?? index}
                type="button"
                aria-pressed={seat === index}
                aria-label={text(t, "match.fighter.seatNumber.label", {
                  seat: index + 1,
                })}
                onClick={() => setSeat(index)}
              >
                {seatDigits[index] ?? index + 1}
              </button>
            ))}
          </S.SeatFilters>
          <S.EventLog
            data-region="events"
            {...scrollHandlers}
            ref={log}
            onScroll={({ currentTarget: node }) => {
              position.current.top = node.scrollTop;
              position.current.follow =
                node.scrollHeight - node.scrollTop - node.clientHeight <= 24;
              if (position.current.follow) setUnread(false);
            }}
            role="log"
            tabIndex={0}
            aria-live="off"
            aria-label={text(t, "match.info.log.label")}
          >
            {shown.map(({ event, heading, child, continued, compact }) => (
              <div
                key={event.id}
                data-heading={heading}
                data-child={child || undefined}
              >
                {continued && (
                  <strong>
                    <EventMessage event={continued} inspect={inspect} compact />
                  </strong>
                )}
                <EventMessage
                  event={event}
                  inspect={inspect}
                  compact={compact}
                />
              </div>
            ))}
          </S.EventLog>
          {unread && (
            <button type="button" onClick={followLog}>
              {text(t, "match.info.newEvents.status")}
            </button>
          )}
        </>
      );
    }
    if (tab === "chat") {
      return (
        <>
          <S.Log
            {...scrollHandlers}
            ref={chat}
            role="log"
            aria-label={text(t, "match.info.chat.label")}
            tabIndex={0}
          >
            {messages.map(({ id, seat, text: body }) => (
              <div key={id}>
                <small>
                  {text(t, "match.fighter.seatNumber.label", {
                    seat: seat + 1,
                  })}
                </small>
                {body}
              </div>
            ))}
          </S.Log>
          <S.ChatForm
            onSubmit={(event) => {
              event.preventDefault();
              const text = draft.trim();
              if (!text) return;
              sendChat(game.seat, text);
              setDraft("");
            }}
          >
            <input
              aria-label={text(t, "match.info.chatInput.label")}
              placeholder={text(t, "match.info.chatInput.label")}
              value={draft}
              maxLength={300}
              onChange={(event) => setDraft(event.target.value)}
            />
            <button type="submit" disabled={!draft.trim()}>
              {text(t, "match.info.sendChat.action")}
            </button>
          </S.ChatForm>
        </>
      );
    }
    return (
      <section data-scroll="">
        <h2>{game.mode}</h2>
        {typeof game.objective === "string" ? (
          <p>{game.objective}</p>
        ) : (
          <>
            <p>
              {text(t, "mode.story.level.title", {
                id: game.objective.id,
                name: game.objective.name,
                limit: game.objective.roundLimit,
              })}
            </p>
            <S.StoryTasks aria-live="polite">
              {game.objective.tasks.map(({ id, reaction, count, target }) => {
                const done = count >= target;
                const label = reaction
                  ? text(t, "mode.story.reaction.description", { reaction })
                  : text(t, "mode.story.defeat.description");
                return (
                  <li key={id}>
                    <input
                      aria-label={label}
                      type="checkbox"
                      checked={done}
                      disabled
                    />
                    <span>{label}</span>
                    <span>
                      {count}/{target}
                    </span>
                  </li>
                );
              })}
            </S.StoryTasks>
          </>
        )}
      </section>
    );
  };
  return (
    <S.Sidebar
      data-region="information"
      data-cursor={browsing}
      data-guide="log"
      inert={inert}
    >
      {counters}
      <S.InfoTabs>
        {(["objective", "matchLog", "chat"] as const).map((item) => (
          <button
            type="button"
            key={item}
            aria-pressed={tab === item}
            onClick={() => setTab(item)}
          >
            {text(t, tabLabels[item])}
          </button>
        ))}
      </S.InfoTabs>
      {renderTab()}
    </S.Sidebar>
  );
}
