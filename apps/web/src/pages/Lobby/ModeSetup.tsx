import { availableFactions, draftLocalMatch } from "@gec/content/mode-setup";
import { modeTemplates } from "@gec/data/modes";
import { requireAt } from "@gec/engine/types";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BotPicker } from "../../features/room/BotPicker";
import { useBotConfirmation } from "../../features/room/ConfirmBasic";
import { LocalSeat, LocalSeats } from "../../features/room/RoomSeat";
import { SeatOrder } from "../../features/room/SeatOrder";
import * as S from "../../features/room/styles";
import { useMatch } from "../../features/session";
import { assignBots, type BotType, type RoomDraft } from "../../game/room";
import { text } from "../../shared/i18n/translator";
import { nextSeed } from "../../shared/runtime/services";
import { Button } from "../../shared/ui/Button";
import { Choice } from "../../shared/ui/Choice";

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
  const [controller, setController] = useState<BotType>();
  const watch = !!controller;
  const start = useMatch((s) => s.start);
  const busy = useMatch((s) => s.busy);
  const { confirmBots, confirmation } = useBotConfirmation();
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
      {confirmation}
      <S.RoomControls data-region="setup">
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
            {text(t, "setup.players.label")}
            <Choice
              label={text(t, "setup.players.label")}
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
      </S.RoomControls>
      <LocalSeats>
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
              <LocalSeat
                mode={mode}
                key={seat}
                number={randomSeats ? undefined : seat}
                detail={detail}
                onController={setController}
                bot={controller}
                occupant={controller ? "bot" : "player"}
              />
            );
          const index = position < group ? position : position - 1;
          const bot = opponents[index];
          const change = (next?: BotType) =>
            setBots(
              opponents.map((current, i) => (i === index ? next : current)),
            );
          return (
            <LocalSeat
              mode={mode}
              key={seat}
              number={randomSeats ? undefined : seat}
              detail={detail}
              bot={bot}
              occupant={bot ? "bot" : "empty"}
              onMove={
                watch || randomSeats
                  ? undefined
                  : () => {
                      const next = [...opponents];
                      next.splice(group, 0, bot);
                      next.splice(position, 1);
                      setBots(next);
                      setGroup(position);
                    }
              }
              onChangeBot={bot ? undefined : change}
              onRemoveBot={bot ? () => change() : undefined}
            />
          );
        })}
      </LocalSeats>
      <S.RoomActions data-region="start">
        <BotPicker
          mode={mode}
          label="fillBots"
          disabled={full}
          onPick={(bot) => setBots(opponents.map((current) => current ?? bot))}
        />
        <Button
          data-start=""
          type="button"
          variant="primary"
          disabled={busy || !full || factions.length !== factionCount}
          onClick={() => {
            const draft = draftLocalMatch(
              definition,
              count,
              watch ? undefined : group,
              nextSeed(),
              factions,
              {
                lordSeed: mode === "身份模式" ? nextSeed() : undefined,
                shuffleSeed: randomSeats ? nextSeed() : undefined,
              },
            );
            if (!full) return;
            const seats = [...opponents];
            if (controller) seats.splice(group, 0, controller);
            const room = assignBots(draft, seats);
            if (!watch) return enter(room);
            confirmBots(mode, room.bots, (bots) => {
              void start({ mode, setup: draft.finish([]), bots });
            });
          }}
        >
          {text(t, "setup.start.action")}
          <span data-key-slot="" />
        </Button>
      </S.RoomActions>
    </S.Setup>
  );
}
