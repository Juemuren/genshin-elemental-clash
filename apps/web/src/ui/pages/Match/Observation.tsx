import { useTranslation } from "react-i18next";
import type { Match } from "../../../application/match/store";
import { Button } from "../../components/Button";
import { Choice } from "../../components/Choice";
import { useMatch } from "../../hooks/useMatch";
import { botLabels, copy } from "../../i18n";
import * as S from "./styles";

export function Observation({
  game,
  observation,
}: {
  game: NonNullable<Match["game"]>;
  observation: NonNullable<Match["observation"]>;
}) {
  const { t } = useTranslation();
  const observe = useMatch((s) => s.observe);
  const setSpeed = useMatch((s) => s.setSpeed);
  const freeze = useMatch((s) => s.freeze);
  const takeover = useMatch((s) => s.takeover);
  const { fixed, speed, frozen, acting, bots } = observation;
  const label = (seat: number) =>
    copy(t, "match.observing", {
      seat: seat + 1,
      bot: copy(t, botLabels[bots?.[seat] ?? "idleBot"]),
    });
  return (
    <S.Controls data-guide="controls">
      <h2>{label(acting)}</h2>
      <S.Actions>
        <Choice
          label={copy(t, "match.perspective")}
          value={fixed ?? -1}
          options={[
            [-1, copy(t, "match.follow")],
            ...game.fighters.map((_, i) => [i, label(i)] as const),
          ]}
          onChange={(seat) => observe(seat < 0 ? undefined : seat)}
        />
        <Choice
          label={copy(t, "match.speed")}
          value={speed}
          options={[0.5, 1, 2, 4].map((n) => [n, `${n}×`] as const)}
          onChange={setSpeed}
        />
        <Button type="button" onClick={() => freeze(!frozen)}>
          {copy(t, frozen ? "match.continue" : "match.pause")}
        </Button>
        {frozen && (
          <Button
            type="button"
            disabled={game.fighters[game.seat]?.fighter.dead}
            onClick={takeover}
          >
            {copy(t, "match.takeover", { seat: game.seat + 1 })}
          </Button>
        )}
      </S.Actions>
    </S.Controls>
  );
}
