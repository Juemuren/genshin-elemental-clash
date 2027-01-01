import { useTranslation } from "react-i18next";
import type { Match } from "../../features/session";
import { useMatch } from "../../features/session";
import { botLabels } from "../../game/messages";
import { text } from "../../shared/i18n/translator";
import symbols from "../../shared/symbols.json";
import { Button } from "../../shared/ui/Button";
import { Choice } from "../../shared/ui/Choice";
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
    text(t, "match.observation.seat.label", {
      seat: seat + 1,
      bot: text(t, botLabels[bots?.[seat] ?? "idleBot"]),
    });
  return (
    <S.Controls data-guide="controls">
      <h2>{label(acting)}</h2>
      <S.Actions>
        <Choice
          label={text(t, "match.observation.perspective.label")}
          value={fixed ?? -1}
          options={[
            [-1, text(t, "match.observation.follow.option")],
            ...game.fighters.map((_, i) => [i, label(i)] as const),
          ]}
          onChange={(seat) => observe(seat < 0 ? undefined : seat)}
        />
        <Choice
          label={text(t, "match.observation.speed.label")}
          value={speed}
          options={[0.5, 1, 2, 4].map(
            (n) => [n, `${n}${symbols.multiplier}`] as const,
          )}
          onChange={setSpeed}
        />
        <Button type="button" onClick={() => freeze(!frozen)}>
          {frozen
            ? text(t, "match.observation.resume.action")
            : text(t, "match.observation.pause.action")}
        </Button>
        {frozen && (
          <Button
            type="button"
            disabled={game.fighters[game.seat]?.fighter.dead}
            onClick={takeover}
          >
            {text(t, "match.observation.takeover.action", {
              seat: game.seat + 1,
            })}
          </Button>
        )}
      </S.Actions>
    </S.Controls>
  );
}
