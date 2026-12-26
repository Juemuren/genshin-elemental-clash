import { characterInfo } from "@gec/content/characters";
import { characterPool } from "@gec/content/mode-setup";
import type { 模式定义 } from "@gec/dsl/types/modes";
import { UserRound } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMatch } from "../../../application/match";
import type { BotType } from "../../../application/room";
import { Button, ButtonIcon, CloseButton } from "../../components/Button";
import { CharacterPicker } from "../../components/CharacterPicker";
import { Choice } from "../../components/Choice";
import { botLabels, copy, entity, formatMessage } from "../../i18n";
import { factionOrder, groupedOptions } from "../../presentation/filter-order";
import { BotPicker } from "./BotPicker";
import { RoomSeat } from "./RoomSeat";
import * as Room from "./styles";
import * as S from "./TrainingSetup.styles";

export function TrainingSetup({
  mode,
  setup,
}: {
  mode: string;
  setup: Extract<模式定义["开始"], { 方式: "自由选角" }>;
}) {
  const { t } = useTranslation(["translation", "training"]);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [bot, setBot] = useState<BotType>("idleBot");
  const [picks, setPicks] = useState<{ player?: string; bot: string }>({
    bot: setup.默认对手,
  });
  const [seat, setSeat] = useState<"player" | "bot">();
  const start = useMatch((state) => state.start);
  const error = useMatch((state) => state.error);
  const busy = useMatch((state) => state.busy);
  const candidates = characterPool(setup.选角[seat === "player" ? 0 : 1].牌池);
  const heading = seat === "player" ? "choosePlayer" : "chooseBot";
  return (
    <Room.Setup>
      <Room.RoomSeats aria-label={copy(t, "lobby.roomSeats")}>
        {(["player", "bot"] as const).map((occupant, index) => (
          <RoomSeat
            key={occupant}
            number={index + 1}
            occupant={occupant}
            name={
              picks[occupant] &&
              t("seatCharacter", {
                ns: "training",
                occupant: copy(
                  t,
                  occupant === "bot" ? botLabels[bot] : "fighter.localSeat",
                ),
                character: entity(t, "characters", picks[occupant], "name"),
              })
            }
          >
            {occupant === "bot" && (
              <BotPicker label="changeBot" current={bot} onPick={setBot} />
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
          disabled={busy || !picks.player}
          onClick={() => {
            if (!picks.player) return;
            start({
              mode,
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
          <CloseButton
            label={copy(t, "action.cancel")}
            onClick={() => dialog.current?.close()}
          />
        </Room.RulesHeader>
        <S.PickerBody>
          {seat && (
            <TrainingPicker
              key={seat}
              candidates={candidates}
              initial={picks[seat]}
              confirm={(character) => {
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

function TrainingPicker({
  candidates,
  initial,
  confirm,
}: {
  candidates: readonly string[];
  initial?: string;
  confirm: (name: string) => void;
}) {
  const { t } = useTranslation(["translation", "training"]);
  const [query, setQuery] = useState("");
  const [faction, setFaction] = useState("");
  const [vision, setVision] = useState("");
  const templates = candidates.map((name) => characterInfo(name).template);
  const factions = groupedOptions(
    factionOrder,
    templates.map((item) => [item.势力, item.子势力] as const),
    (value) => value,
  );
  const visions = new Set(templates.flatMap((item) => item.神之眼属性));
  const search = query.trim().toLowerCase();
  const visible = candidates.filter((name) => {
    const item = characterInfo(name).template;
    return (
      (!faction || item.势力 === faction || item.子势力 === faction) &&
      (!vision || [item.神之眼属性].flat().some((value) => value === vision)) &&
      entity(t, "characters", name, "name").toLowerCase().includes(search)
    );
  });
  const label = t("search", { ns: "training" });
  return (
    <>
      <S.Filters>
        <input
          type="search"
          aria-label={label}
          placeholder={label}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />

        <Choice<string>
          label={t("faction", { ns: "training" })}
          value={faction}
          onChange={setFaction}
          options={[["", t("allFactions", { ns: "training" })], ...factions]}
        />
        <Choice<string>
          label={t("vision", { ns: "training" })}
          value={vision}
          onChange={setVision}
          options={[
            ["", t("allVisions", { ns: "training" })],
            ...Array.from(visions, (value) => [value, value] as const),
          ]}
        />
      </S.Filters>
      {visible.length ? (
        <CharacterPicker
          candidates={visible}
          initial={initial}
          confirm={({ character }) => confirm(character)}
        />
      ) : (
        <p role="status">{t("empty", { ns: "training" })}</p>
      )}
    </>
  );
}
