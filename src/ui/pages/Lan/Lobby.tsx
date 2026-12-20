import { useTranslation } from "react-i18next";
import { modes, sizes } from "../../../application/lan/table";
import { Button } from "../../components/Button";
import { cardFace, copy, entity } from "../../i18n";
import type { useRoom } from "./hooks";
import * as S from "./styles";

type Session = ReturnType<typeof useRoom>;
export function RoomPanel({
  room,
  join,
  diagnose,
}: {
  room: Session;
  join: () => void;
  diagnose: () => void;
}) {
  const { t } = useTranslation();
  const { state, send, invite } = room;
  if (!state) return null;
  const { mode, id, seats, draft, frames, paused, available, blocked, swaps } =
    state;
  const host = id === 0;
  const name = (player: number) =>
    [
      copy(t, "lan.player", { id: player + 1 }),
      player === 0 && copy(t, "lan.host"),
      player === id && copy(t, "lan.me"),
    ]
      .filter(Boolean)
      .join(" · ");
  const number = (n: number) => copy(t, "lan.seat", { n: n + 1 });
  if (frames.length) {
    const done = frames[0].game.result;
    return (
      <S.Tools>
        {paused && <strong role="status">{copy(t, "lan.pause")}</strong>}
        {(paused || done) && host && (
          <Button
            type="button"
            variant="primary"
            onClick={() => send({ kind: "return" })}
          >
            {copy(t, paused ? "lan.end" : "lan.back")}
          </Button>
        )}
        {frames.length > 1 && (
          <details>
            <summary>{copy(t, "lan.hands")}</summary>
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
  const active = draft?.findIndex((d) => d.active && d.owner === id) ?? -1;
  const choices = draft?.find((d) => d.choices.length)?.choices ?? [];
  return (
    <S.Panel>
      <header>
        <h1>
          {mode} · {count} / {seats.length}
        </h1>
        {!draft && host && (
          <>
            {count === 1 && (
              <Button type="button" onClick={join}>
                {copy(t, "lan.join")}
              </Button>
            )}
            {available && (
              <Button type="button" variant="primary" onClick={invite}>
                {copy(t, "lan.invitePlayer")}
              </Button>
            )}
          </>
        )}
        <Button type="button" onClick={diagnose}>
          {copy(t, "lan.diagnostics")}
        </Button>
      </header>
      <p>
        {copy(
          t,
          mode === "单挑模式"
            ? "lan.random"
            : mode === "身份模式"
              ? "lan.roleHint"
              : "lan.godHint",
        )}
      </p>
      {draft ? (
        <>
          <S.Grid>
            {draft.map(({ owner, role, character, confirmed, active }, i) => (
              <article key={number(i)}>
                <strong>
                  {number(i)} {role}
                </strong>{" "}
                · {name(owner)}
                <p>
                  {character ??
                    (confirmed
                      ? copy(t, "lan.confirmed")
                      : active
                        ? copy(t, "lan.choosing")
                        : "—")}
                </p>
              </article>
            ))}
          </S.Grid>
          <h2>{copy(t, active < 0 ? "lan.wait" : "lan.pick")}</h2>
          <S.Grid>
            {choices.map((choice) => (
              <Button
                type="button"
                key={choice}
                disabled={active < 0}
                onClick={() =>
                  send({ kind: "pick", seat: active, name: choice })
                }
              >
                {choice}
              </Button>
            ))}
          </S.Grid>
        </>
      ) : (
        <>
          {host && (
            <nav>
              {modes.map((m) => (
                <Button
                  type="button"
                  key={m}
                  aria-pressed={mode === m}
                  disabled={!sizes(m).some((n) => n >= count) || mode === m}
                  onClick={() =>
                    send({
                      kind: "configure",
                      mode: m,
                      count: sizes(m).find((n) => n >= count) ?? count,
                    })
                  }
                >
                  {m}
                </Button>
              ))}
              <label>
                {copy(t, "lan.count")}{" "}
                <select
                  value={seats.length}
                  onChange={(e) =>
                    send({
                      kind: "configure",
                      mode,
                      count: Number(e.target.value),
                    })
                  }
                >
                  {sizes(mode).map((n) => (
                    <option key={n} disabled={n < count}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            </nav>
          )}
          <p>{copy(t, "lan.moveHint")}</p>
          <S.Grid>
            {seats.map(({ player, roles, offline }, i) => (
              <Button
                type="button"
                key={number(i)}
                disabled={
                  i === own ||
                  (player !== null && swaps.some((s) => s.from === own))
                }
                aria-pressed={i === own}
                onClick={() => send({ kind: "move", to: i })}
              >
                <strong>
                  {number(i)} {roles.join(" / ")}
                </strong>
                <br />
                {player === null ? copy(t, "lan.empty") : name(player)}
                <br />
                {player !== null &&
                  copy(t, offline ? "lan.offline" : "lan.online")}
              </Button>
            ))}
          </S.Grid>
          {swaps
            .filter((s) => s.to === own)
            .map(({ from }) => (
              <nav key={from}>
                <Button
                  type="button"
                  onClick={() => send({ kind: "reply", from, accept: true })}
                >
                  {copy(t, "lan.acceptSwap", {
                    name: name(seats[from].player ?? 0),
                  })}
                </Button>
                <Button
                  type="button"
                  onClick={() => send({ kind: "reply", from, accept: false })}
                >
                  {copy(t, "lan.reject")}
                </Button>
              </nav>
            ))}
          <nav>
            {host && (
              <Button
                type="button"
                variant="primary"
                disabled={!!blocked}
                onClick={() => send({ kind: "start" })}
              >
                {copy(t, "lan.start")}
              </Button>
            )}
            <p role="status">
              {blocked
                ? copy(t, `lan.${blocked}`)
                : !host && copy(t, "lan.waitingStart")}
            </p>
          </nav>
        </>
      )}
    </S.Panel>
  );
}
