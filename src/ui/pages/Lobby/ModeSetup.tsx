import { UserRoundMinus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { modeTemplates } from "../../../../data/modes";
import {
  assignBots,
  type BotType,
  type RoomDraft,
} from "../../../application/room";
import {
  availableFactions,
  draftLocalMatch,
} from "../../../content/mode-setup";
import { nextSeed } from "../../../infrastructure/services";
import { Button, ButtonIcon } from "../../components/Button";
import { copy } from "../../i18n";
import { BotPicker } from "./BotPicker";
import { RoomSeat } from "./RoomSeat";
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
          <label>
            {copy(t, "lobby.playerCount")}
            <select
              value={count}
              onChange={(event) => {
                const next = Number(event.target.value);
                setCount(next);
                setGroup(0);
                setBots((current) => current.slice(0, next - 1));
              }}
            >
              {Array.from(
                { length: max - min + 1 },
                (_, offset) => min + offset,
              ).map((amount) => (
                <option key={amount}>{amount}</option>
              ))}
            </select>
          </label>
        )}
        {groups && (
          <label>
            {copy(t, "lobby.controlledSeats")}
            <select
              value={group}
              onChange={(event) => setGroup(Number(event.target.value))}
            >
              {groups.map((positions, index) => (
                <option key={positions.join(",")} value={index}>
                  {positions
                    .map(
                      (seat) =>
                        definition.阵营.座位身份?.[seat - 1] ?? String(seat),
                    )
                    .join("、")}
                  {" · "}
                  {positions.join("、")}
                </option>
              ))}
            </select>
          </label>
        )}
      </S.RoomControls>
      <S.RoomSeats aria-label={copy(t, "lobby.roomSeats")}>
        <RoomSeat number={1} occupant="player" />
        {opponents.map((bot, index) => {
          const seat = index + 2;
          const change = (next?: BotType) =>
            setBots(
              opponents.map((current, i) => (i === index ? next : current)),
            );
          return (
            <RoomSeat
              key={seat}
              number={seat}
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
            );
            if (full) enter(assignBots(draft, opponents, groups, group));
          }}
        >
          {copy(t, "lobby.startMatch")}
        </Button>
      </S.RoomActions>
    </S.Setup>
  );
}
