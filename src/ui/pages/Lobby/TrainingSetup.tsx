import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import training from "../../../../data/modes/训练模式";
import { useMatch } from "../../../application/match";
import { type BotType, controllers } from "../../../application/room";
import { playable, trainingOpponents } from "../../../application/training";
import { Button } from "../../components/Button";
import { CharacterPicker } from "../../components/CharacterPicker";
import { copy, entity, formatMessage } from "../../i18n";
import { BotPicker } from "./BotPicker";
import { RoomSeat } from "./RoomSeat";
import * as Room from "./styles";
import * as S from "./TrainingSetup.styles";

export function TrainingSetup() {
  const { t } = useTranslation(["translation", "training"]);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [bot, setBot] = useState<BotType>("idleBot");
  const [picks, setPicks] = useState<{ player?: string; bot?: string }>({});
  const [seat, setSeat] = useState<"player" | "bot">();
  const start = useMatch((state) => state.start);
  const error = useMatch((state) => state.error);
  const busy = useMatch((state) => state.busy);
  const candidates = seat === "player" ? playable : trainingOpponents;
  const heading = seat === "player" ? "choosePlayer" : "chooseBot";
  return (
    <Room.Setup>
      <Room.RoomSeats aria-label={copy(t, "lobby.roomSeats")}>
        {(["player", "bot"] as const).map((occupant, index) => (
          <RoomSeat
            key={occupant}
            number={index + 1}
            occupant={occupant}
            bot={bot}
          >
            {occupant === "bot" && (
              <BotPicker label="changeBot" onPick={setBot} />
            )}
            {picks[occupant] && (
              <div>{entity(t, "characters", picks[occupant], "name")}</div>
            )}
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => {
                setSeat(occupant);
                dialog.current?.showModal();
              }}
            >
              {copy(t, "character.chooseCharacter")}
            </button>
          </RoomSeat>
        ))}
      </Room.RoomSeats>
      <Room.RoomActions>
        {error && <p role="alert">{formatMessage(t, error)}</p>}
        <Button
          type="button"
          variant="primary"
          disabled={busy || !picks.player || !picks.bot}
          onClick={() => {
            if (!picks.player || !picks.bot) return;
            start(
              training.名称,
              {
                座位: [
                  { character: picks.player, local: true },
                  { character: picks.bot, local: false },
                ],
              },
              { 1: controllers[bot] },
            );
          }}
        >
          {t("start", { ns: "training" })}
        </Button>
      </Room.RoomActions>
      <S.Picker
        ref={dialog}
        aria-labelledby={title}
        onClose={(event) => {
          if (!event.currentTarget.open) setSeat(undefined);
        }}
      >
        <Room.RulesHeader>
          <h2 id={title}>{t(heading, { ns: "training" })}</h2>
          <button
            type="button"
            aria-label={copy(t, "action.cancel")}
            onClick={() => dialog.current?.close()}
          >
            ×
          </button>
        </Room.RulesHeader>
        <S.PickerBody>
          {seat && (
            <CharacterPicker
              key={seat}
              candidates={candidates}
              initial={picks[seat]}
              confirm={({ character }) => {
                setPicks((current) => ({ ...current, [seat]: character }));
                dialog.current?.close();
              }}
            />
          )}
        </S.PickerBody>
      </S.Picker>
    </Room.Setup>
  );
}
