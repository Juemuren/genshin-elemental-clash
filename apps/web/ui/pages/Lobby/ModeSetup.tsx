import { availableFactions, draftLocalMatch } from "@gec/content/mode-setup";
import { modeTemplates } from "@gec/data/modes";
import { requireAt } from "@gec/engine/types";
import { UserRoundMinus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  assignBots,
  type BotType,
  type RoomDraft,
} from "../../../application/room";
import { nextSeed } from "../../../infrastructure/services";
import { Button, ButtonIcon } from "../../components/Button";
import { Choice } from "../../components/Choice";
import { copy } from "../../i18n";
import { BotPicker } from "./BotPicker";
import { RoomSeat } from "./RoomSeat";
import { SeatOrder } from "./SeatOrder";
import * as S from "./styles";

export function ModeSetup({
  mode,
  enter,
}: {
  mode: string;
  enter: (draft: RoomDraft) => void;
}) {
  const { t } = useTranslation();
  const definition = modeTemplates.get(mode);
  const [min, max] = definition?.阵营.人数 ?? [2, 2];
  const [count, setCount] = useState(min);
  const [randomSeats, setRandomSeats] = useState(false);
  const [group, setGroup] = useState(0);
  const [bots, setBots] = useState<(BotType | undefined)[]>([]);
  const factionCount = Math.min(
    definition?.开始.势力数 ?? 0,
    availableFactions.length,
  );
  const [factions, setFactions] = useState(() =>
    availableFactions.slice(0, factionCount),
  );
  if (!definition) return null;
  const groups = definition.阵营.控制分配?.[count];
  const opponents = Array.from({ length: count - 1 }, (_, i) => bots[i]);
  const full = opponents.every((bot) => bot !== undefined);
  return (
    <S.Setup>
      <S.RoomControls>
        {factionCount > 0 &&
          availableFactions.map((faction) => (
            <label key={faction}>
              <input
                type="checkbox"
                checked={factions.includes(faction)}
                disabled={
                  availableFactions.length === factionCount ||
                  (!factions.includes(faction) &&
                    factions.length >= factionCount)
                }
                onChange={() =>
                  setFactions((current) =>
                    current.includes(faction)
                      ? current.filter((id) => id !== faction)
                      : [...current, faction],
                  )
                }
              />
              {faction}
            </label>
          ))}
        {max > min && (
          <div>
            {copy(t, "lobby.playerCount")}
            <Choice
              label={copy(t, "lobby.playerCount")}
              value={count}
              options={Array.from(
                { length: max - min + 1 },
                (_, i) => [min + i, String(min + i)] as const,
              )}
              onChange={(next) => {
                setCount(next);
                setGroup(0);
                setBots((current) => current.slice(0, next - 1));
              }}
            />
          </div>
        )}
        <SeatOrder random={randomSeats} change={setRandomSeats} />
        {!randomSeats && (
          <div>
            {copy(t, "lobby.controlledSeats")}
            <Choice
              label={copy(t, "lobby.controlledSeats")}
              value={group}
              options={
                groups
                  ? groups.map(
                      (positions, index) =>
                        [
                          index,
                          positions
                            .map(
                              (seat) =>
                                definition.阵营.座位身份?.[seat - 1] ??
                                String(seat),
                            )
                            .join("、") +
                            " · " +
                            positions.join("、"),
                        ] as const,
                    )
                  : Array.from(
                      { length: count },
                      (_, i) =>
                        [
                          i,
                          copy(t, "fighter.seatNumber", { seat: i + 1 }),
                        ] as const,
                    )
              }
              onChange={setGroup}
            />
          </div>
        )}
      </S.RoomControls>
      <S.RoomSeats aria-label={copy(t, "lobby.roomSeats")}>
        {Array.from({ length: count }, (_, position) => {
          const seat = position + 1;
          const detail =
            !randomSeats && groups
              ? ` · ${requireAt(groups, position, "控制分配")
                  .map((n) => definition.阵营.座位身份?.[n - 1])
                  .join("、")}`
              : undefined;
          if (position === group)
            return (
              <RoomSeat
                key={seat}
                number={randomSeats ? undefined : seat}
                detail={detail}
                occupant="player"
              />
            );
          const index = position < group ? position : position - 1;
          const bot = opponents[index];
          const change = (next?: BotType) =>
            setBots(
              opponents.map((current, i) => (i === index ? next : current)),
            );
          return (
            <RoomSeat
              key={seat}
              number={randomSeats ? undefined : seat}
              detail={detail}
              bot={bot}
              occupant={bot ? "bot" : "empty"}
            >
              {bot ? (
                <Button type="button" onClick={() => change()}>
                  <ButtonIcon icon={UserRoundMinus} />
                  {copy(t, "lobby.removeBot")}
                </Button>
              ) : (
                <BotPicker label="addBot" onPick={change} />
              )}
            </RoomSeat>
          );
        })}
      </S.RoomSeats>
      <S.RoomActions>
        <BotPicker
          label="fillBots"
          disabled={full}
          onPick={(bot) => setBots(opponents.map((current) => current ?? bot))}
        />
        <Button
          type="button"
          variant="primary"
          disabled={!full || factions.length !== factionCount}
          onClick={() => {
            const draft = draftLocalMatch(
              definition,
              count,
              group,
              nextSeed(),
              factions,
              {
                lordSeed: mode === "身份模式" ? nextSeed() : undefined,
                shuffleSeed: randomSeats ? nextSeed() : undefined,
              },
            );
            if (full) enter(assignBots(draft, opponents));
          }}
        >
          {copy(t, "lobby.startMatch")}
        </Button>
      </S.RoomActions>
    </S.Setup>
  );
}
