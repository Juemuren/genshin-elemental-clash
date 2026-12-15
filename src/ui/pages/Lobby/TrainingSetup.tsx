import { UserRound, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import training from "../../../../data/modes/训练模式";
import { useMatch } from "../../../application/match";
import type { BotType } from "../../../application/room";
import { characterPool } from "../../../content/mode-setup";
import { Button, ButtonIcon } from "../../components/Button";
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
  const candidates = characterPool(
    training.开始.选角[seat === "player" ? 0 : 1].牌池,
  );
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
            <Button
              type="button"
              aria-haspopup="dialog"
              onClick={() => {
                setSeat(occupant);
                dialog.current?.showModal();
              }}
            >
              <ButtonIcon icon={UserRound} />
              {copy(t, "character.chooseCharacter")}
            </Button>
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
            start({
              mode: training.名称,
              setup: {
                座位: [
                  { character: picks.player, local: true },
                  { character: picks.bot, local: false },
                ],
              },
              bots: { 1: bot },
            });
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
            <ButtonIcon icon={X} size="control" />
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
