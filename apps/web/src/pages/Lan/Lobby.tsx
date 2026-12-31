import {
  Activity,
  ArrowLeft,
  ArrowLeftRight,
  LogIn,
  UserRoundCheck,
  UserRoundPlus,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  CharacterPicker,
  GeneralHelp,
} from "../../features/room/CharacterPicker";
import { ModeHeading } from "../../features/room/ModeHeading";
import { RoomSeat } from "../../features/room/RoomSeat";
import { SeatOrder } from "../../features/room/SeatOrder";
import { Selection } from "../../features/room/selection.styles";
import * as L from "../../features/room/styles";
import type { useRoom } from "../../features/session/multiplayer";
import { modes, sizes } from "../../features/session/multiplayer";
import { cardFace, copy, entity } from "../../game/messages";
import { useControls } from "../../shared/input/controls";
import { useCommands } from "../../shared/input/scene";
import { Button, ButtonIcon } from "../../shared/ui/Button";
import { Choice } from "../../shared/ui/Choice";
import * as S from "./styles";

const blockedLabels = {
  missing: "lan.room.missing",
  offline: "lan.room.offline",
  pendingSwap: "lan.room.pendingSwap",
} as const;

type Session = ReturnType<typeof useRoom>;
export function RoomPanel({
  room,
  back,
  diagnose,
}: {
  room: Session;
  back: () => void;
  diagnose: () => void;
}) {
  const { t } = useTranslation();
  const { state, send, invite } = room;
  const controls = useControls();
  useCommands(!!state?.draft, {
    scene: "room",
    run: (key) => {
      if (key === "back") controls.back();
    },
  });
  if (!state) return null;
  const { mode, id, seats, draft, frames, paused, available, blocked, swaps } =
    state;
  const host = id === 0;
  const name = (player: number) =>
    copy(t, player === 0 ? "lan.room.host" : "lan.room.player", {
      id: player + 1,
    });
  const number = (n: number) =>
    copy(t, "match.fighter.seatNumber", { seat: n + 1 });
  if (frames[0]) {
    const done = frames[0].game.result;
    return (
      <S.Tools data-region="room">
        {paused && <strong role="status">{copy(t, "lan.room.pause")}</strong>}
        {(paused || done) && host && (
          <Button
            type="button"
            variant="primary"
            onClick={() => send({ kind: "return" })}
          >
            {copy(t, paused ? "lan.room.endMatch" : "lan.room.returnToLobby")}
          </Button>
        )}
        {frames.length > 1 && (
          <details>
            <summary>{copy(t, "lan.room.hands")}</summary>
            {frames.map(({ game }) => (
              <p key={game.seat}>
                {number(game.seat)} · {game.player.character} ·{" "}
                {game.player.hand
                  .map(
                    (c) =>
                      entity(t, "cards", c.kind, "name") + cardFace(t, c, true),
                  )
                  .join(" / ")}
              </p>
            ))}
          </details>
        )}
      </S.Tools>
    );
  }
  const count = seats.filter((s) => s.player !== null).length;
  const own = seats.findIndex((s) => s.player === id);
  if (draft) {
    const active = draft.findIndex((d) => d.active && d.owner === id);
    const choosing = draft.findIndex((d) => d.choices.length);
    const choices = draft[choosing]?.choices;
    const status = (seat: (typeof draft)[number]) => {
      if (seat.character != null) return seat.character;
      if (seat.confirmed) {
        return copy(t, "lan.room.confirmed");
      }
      if (seat.active) {
        return copy(t, "lan.room.choosing");
      }
      return "—";
    };
    return (
      <Selection>
        <header>
          <p>
            {mode} · {draft.filter((d) => d.confirmed).length} / {draft.length}
          </p>
          <h1>
            {copy(
              t,
              active < 0
                ? "lan.room.waitingSelection"
                : "lobby.character.chooseCharacter",
            )}
            {active >= 0 && mode === "国战模式" && <GeneralHelp />}
          </h1>
          {!choices && <div data-hint-area="" />}
        </header>
        {choices ? (
          <CharacterPicker
            key={choosing}
            candidates={choices}
            paired={mode === "国战模式"}
            busy={active < 0}
            confirm={({ character, deputy }) => {
              if (active >= 0)
                send({ kind: "pick", seat: active, name: character, deputy });
            }}
          />
        ) : (
          <L.RoomSeats
            data-region="seats"
            aria-label={copy(t, "lobby.roomSeats")}
          >
            {draft.map((seat, i) => (
              <RoomSeat
                key={number(i)}
                number={i + 1}
                occupant="player"
                current={seat.owner === id}
                name={name(seat.owner)}
                detail={seat.role && ` · ${seat.role}`}
              >
                <span>{status(seat)}</span>
              </RoomSeat>
            ))}
          </L.RoomSeats>
        )}
        {choices && (
          <S.Progress>
            {draft.map((seat, i) => (
              <li
                key={number(i)}
                aria-current={seat.owner === id}
                data-active={seat.active}
              >
                <span>
                  {number(i)} {seat.role}
                </span>
                <strong>{name(seat.owner)}</strong>
                <span>{status(seat)}</span>
              </li>
            ))}
          </S.Progress>
        )}
      </Selection>
    );
  }
  const options = sizes(mode).filter((n) => n >= count);
  const pending = swaps.find((s) => s.from === own);
  return (
    <L.LobbyLayout>
      <L.Modes data-region="modes" aria-label={copy(t, "lobby.chooseMode")}>
        {host && count === 1 && (
          <Button type="button" onClick={back}>
            <ButtonIcon icon={ArrowLeft} />
            {copy(t, "common.back")}
          </Button>
        )}
        {host &&
          modes.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={m === mode}
              disabled={!sizes(m).some((n) => n >= count)}
              onClick={() => {
                if (mode !== m)
                  send({
                    kind: "configure",
                    mode: m,
                    count: sizes(m).find((n) => n >= count) ?? count,
                  });
              }}
            >
              {m}
            </button>
          ))}
        <S.Diagnose type="button" onClick={diagnose}>
          <ButtonIcon icon={Activity} />
          {copy(t, "lan.diagnostics.title")}
        </S.Diagnose>
      </L.Modes>
      <ModeHeading mode={mode}>
        <S.Count>
          {" "}
          {count} / {seats.length}
        </S.Count>
      </ModeHeading>
      <L.Setup>
        <L.RoomControls data-region="setup">
          {host && sizes(mode).length > 1 && (
            <div>
              {copy(t, "lobby.playerCount")}
              <Choice
                label={copy(t, "lobby.playerCount")}
                options={options.map((n) => [n, String(n)] as const)}
                value={seats.length}
                disabled={options.length === 1}
                onChange={(count) => {
                  if (count !== seats.length)
                    send({ kind: "configure", mode, count });
                }}
              />
            </div>
          )}
          <SeatOrder
            random={state.randomSeats}
            change={
              host ? (random) => send({ kind: "seating", random }) : undefined
            }
          />
        </L.RoomControls>
        <L.RoomSeats
          data-region="seats"
          aria-label={copy(t, "lobby.roomSeats")}
        >
          {seats.map(({ player, roles, offline }, i) => {
            const request = swaps.find((s) => s.from === i && s.to === own);
            const target =
              player === null ? copy(t, "lan.room.empty") : name(player);
            const seatAction = () => {
              if (player === null) {
                return "lan.room.move";
              }
              if (pending?.to === i) {
                return "lan.room.requested";
              }
              return "lan.room.swap";
            };
            const action = copy(t, seatAction());
            const renderSeatAction = () => {
              if (state.randomSeats && i !== own) {
                return null;
              }
              if (i === own) {
                return (
                  <S.Self aria-label={copy(t, "lan.room.me")} role="img">
                    <UserRoundCheck size={22} />
                  </S.Self>
                );
              }
              if (request) {
                return (
                  <S.Reply>
                    <Button
                      type="button"
                      variant="primary"
                      aria-label={copy(t, "lan.room.acceptSwap", {
                        name: target,
                      })}
                      onClick={() =>
                        send({ kind: "reply", from: i, accept: true })
                      }
                    >
                      {copy(t, "lan.room.accept")}
                      <span data-key-slot="" />
                    </Button>
                    <Button
                      type="button"
                      onClick={() =>
                        send({ kind: "reply", from: i, accept: false })
                      }
                    >
                      {copy(t, "lan.room.reject")}
                      <span data-key-slot="" />
                    </Button>
                  </S.Reply>
                );
              }
              return (
                <L.SeatButton
                  type="button"
                  data-seat-action=""
                  disabled={player !== null && !!pending}
                  aria-label={`${action} ${number(i)} ${target}`}
                  onClick={() => send({ kind: "move", to: i })}
                >
                  {player === null ? (
                    <LogIn aria-hidden="true" />
                  ) : (
                    <ArrowLeftRight aria-hidden="true" />
                  )}
                  {action}
                  <span data-key-slot="" />
                </L.SeatButton>
              );
            };
            return (
              <RoomSeat
                key={number(i)}
                number={state.randomSeats ? undefined : i + 1}
                occupant={player === null ? "empty" : "player"}
                current={i === own}
                name={target}
                detail={
                  <>
                    {!state.randomSeats && roles[0] && ` · ${roles.join("、")}`}
                    {player !== null && (
                      <S.Dot
                        role="img"
                        aria-label={copy(
                          t,
                          offline ? "lan.room.offline" : "lan.room.online",
                        )}
                        data-offline={offline}
                      />
                    )}
                  </>
                }
              >
                {renderSeatAction()}
              </RoomSeat>
            );
          })}
        </L.RoomSeats>
        <L.RoomActions data-region="start">
          {!host && !blocked && (
            <span role="status">{copy(t, "lan.room.waitingStart")}</span>
          )}
          {host && available && (
            <Button type="button" onClick={invite}>
              <ButtonIcon icon={UserRoundPlus} />
              {copy(t, "lan.room.invitePlayer")}
              <span data-key-slot="" />
            </Button>
          )}
          {host && (
            <Button
              data-start=""
              type="button"
              variant="primary"
              disabled={!!blocked}
              title={blocked ? copy(t, blockedLabels[blocked]) : undefined}
              onClick={() => send({ kind: "start" })}
            >
              {copy(t, "lan.room.start")}
              <span data-key-slot="" />
            </Button>
          )}
        </L.RoomActions>
      </L.Setup>
    </L.LobbyLayout>
  );
}
