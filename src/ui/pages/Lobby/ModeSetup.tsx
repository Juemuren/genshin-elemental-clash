import { useState } from "react";
import { useTranslation } from "react-i18next";
import { modeTemplates } from "../../../../data/modes";
import {
  availableFactions,
  draftLocalMatch,
  type LocalMatchDraft,
} from "../../../content/mode-setup";
import { Button } from "../../components/Button";
import { copy } from "../../i18n";
import { RoomSeat } from "./RoomSeat";
import * as S from "./styles";

export function ModeSetup({
  mode,
  enter,
}: {
  mode: string;
  enter: (draft: LocalMatchDraft) => void;
}) {
  const { t } = useTranslation();
  const definition = modeTemplates.get(mode);
  const [min, max] = definition?.阵营.人数 ?? [2, 2];
  const [count, setCount] = useState(min);
  const [group, setGroup] = useState(0);
  const [bots, setBots] = useState<number[]>([]);
  const factionCount = Math.min(
    definition?.开始.势力数 ?? 0,
    availableFactions.length,
  );
  const [factions, setFactions] = useState(() =>
    availableFactions.slice(0, factionCount),
  );
  if (!definition) return null;
  const groups = definition.阵营.控制分配?.[count];
  const opponents = Array.from({ length: count - 1 }, (_, index) => index + 2);
  const full = opponents.every((seat) => bots.includes(seat));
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
            {copy(t, "playerCount")}
            <select
              value={count}
              onChange={(event) => {
                const next = Number(event.target.value);
                setCount(next);
                setGroup(0);
                setBots((current) => current.filter((seat) => seat <= next));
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
            {copy(t, "controlledSeats")}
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
      <S.RoomSeats aria-label={copy(t, "roomSeats")}>
        <RoomSeat number={1} occupant="player" />
        {opponents.map((seat) => {
          const occupied = bots.includes(seat);
          return (
            <RoomSeat
              key={seat}
              number={seat}
              occupant={occupied ? "bot" : "empty"}
              onChange={() =>
                setBots((current) =>
                  occupied
                    ? current.filter((number) => number !== seat)
                    : [...current, seat],
                )
              }
            />
          );
        })}
      </S.RoomSeats>
      <S.RoomActions>
        <Button
          type="button"
          disabled={full}
          onClick={() => setBots(opponents)}
        >
          {copy(t, "fillBots")}
        </Button>
        <Button
          type="button"
          variant="primary"
          disabled={!full || factions.length !== factionCount}
          onClick={() =>
            enter(
              draftLocalMatch(
                definition,
                count,
                group,
                crypto.getRandomValues(new Uint32Array(1))[0],
                factions,
              ),
            )
          }
        >
          {copy(t, "startMatch")}
        </Button>
      </S.RoomActions>
    </S.Setup>
  );
}
