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
import { type matchStore, receiveChat } from "../../../application/match/store";
import { useMatch } from "../../hooks/useMatch";
import { cardFace, copy, entity, formatMessage } from "../../i18n";
import type { MessageEntity } from "../../i18n/format-message";
import { cardDetails } from "./CardButton";
import { characterDetails, ruleDetails } from "./EntityDetails";
import { localPointer } from "./localPointer";
import { logRows } from "./logRows";
import { SuitText } from "./SuitText";
import * as S from "./styles";
import type { DetailBinding, DetailContent } from "./useDetails";

const tabLabels = {
  objective: "info.objective",
  matchLog: "info.matchLog",
  chat: "info.chat",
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
  const hiddenGeneral = copy(t, "fighter.hiddenGeneral");
  const items: MessageEntity[] = [];
  const token = (item: MessageEntity) => `\uE000${items.push(item) - 1}\uE001`;
  const text = formatMessage(
    t,
    event.message,
    token,
    inspect ? event.cards : undefined,
    compact,
  );
  const occurrences = new Map<string, number>();
  let position = 0;
  const parts = text.split(/\uE000(\d+)\uE001/).map((part, index) => {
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
          `${seatDigits[seat] ?? seat + 1}号位 · `}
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

type Game = NonNullable<ReturnType<typeof matchStore.getState>["game"]>;
const seatDigits = [..."一二三四五六七八"];

// 浏览状态属于整局，切换视角时只重新绑定当前座位的 DOM 和操作。
export function useInfoPanel() {
  return {
    tab: useState<keyof typeof tabLabels>("matchLog"),
    seat: useState<Seat>(),
    draft: useState(""),
    unread: useState(false),
    position: useRef<{
      seat?: Seat;
      top: number;
      follow: boolean;
      last?: GameEvent["id"];
    }>({ top: 0, follow: true }),
  };
}

export function MatchInfo({
  panel,
  browsing,
  counters,
  game,
  events,
  inert,
  inspect,
}: {
  panel: ReturnType<typeof useInfoPanel>;
  browsing?: boolean;
  counters: React.ReactNode;
  game: Game;
  events: readonly GameEvent[];
  inert: boolean;
  inspect: DetailBinding;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = panel.tab;
  const [draft, setDraft] = panel.draft;
  const [seat, setSeat] = panel.seat;
  const [unread, setUnread] = panel.unread;
  const { position } = panel;
  useEffect(() => {
    if (browsing) setTab("matchLog");
  }, [browsing, setTab]);
  const messages = useMatch((state) => state.messages);
  const sendChat = useMatch((state) => state.sendChat) ?? receiveChat;
  const chat = useRef<HTMLDivElement>(null);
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

  const followLog = useCallback(() => {
    position.current.follow = true;
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
    setUnread(false);
  }, [position, setUnread]);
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
  }, [tab, seat, last, followLog, position, setUnread]);
  useEffect(() => {
    if (tab === "chat" && messages.length && chat.current)
      chat.current.scrollTop = chat.current.scrollHeight;
  }, [tab, messages]);
  const renderTab = () => {
    if (tab === "matchLog") {
      return (
        <>
          <S.SeatFilters aria-label={copy(t, "info.filterEvents")}>
            <button
              type="button"
              aria-pressed={seat === undefined}
              onClick={() => setSeat(undefined)}
            >
              {copy(t, "info.allSeats")}
            </button>
            {game.fighters.map(({ fighter }, index) => (
              <button
                key={fighter.instanceId ?? index}
                type="button"
                aria-pressed={seat === index}
                aria-label={copy(t, "fighter.seatNumber", { seat: index + 1 })}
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
            aria-label={copy(t, "info.log")}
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
              {copy(t, "info.newEvents")}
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
            aria-label={copy(t, "info.chat")}
            tabIndex={0}
          >
            {messages.map(({ id, seat, text }) => (
              <div key={id}>
                <small>
                  {copy(t, "fighter.seatNumber", { seat: seat + 1 })}
                </small>
                {text}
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
              aria-label={copy(t, "info.chatInput")}
              placeholder={copy(t, "info.chatInput")}
              value={draft}
              maxLength={300}
              onChange={(event) => setDraft(event.target.value)}
            />
            <button type="submit" disabled={!draft.trim()}>
              {copy(t, "info.sendChat")}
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
              {copy(t, "story.heading", {
                id: game.objective.id,
                name: game.objective.name,
                limit: game.objective.roundLimit,
              })}
            </p>
            <S.StoryTasks aria-live="polite">
              {game.objective.tasks.map(({ id, reaction, count, target }) => {
                const done = count >= target;
                const label = reaction
                  ? copy(t, "story.reaction", { reaction })
                  : copy(t, "story.defeat");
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
            {copy(t, tabLabels[item])}
          </button>
        ))}
      </S.InfoTabs>
      {renderTab()}
    </S.Sidebar>
  );
}
