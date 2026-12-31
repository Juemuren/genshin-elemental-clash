import { characterInfo } from "@gec/content/characters";
import { characterPool, deckSize } from "@gec/content/mode-setup";
import type { 模式定义 } from "@gec/dsl/types/modes";
import { GalleryVerticalEnd, Minus, Plus } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CharacterPicker } from "../../features/room/CharacterPicker";
import { useBotConfirmation } from "../../features/room/ConfirmBasic";
import { LocalSeat, LocalSeats } from "../../features/room/RoomSeat";
import * as Room from "../../features/room/styles";
import { useMatch } from "../../features/session";
import { botLabels, entity, formatMessage } from "../../game/messages";
import {
  factionOrder,
  groupedOptions,
} from "../../game/presentation/filter-order";
import type { BotType } from "../../game/room";
import { text } from "../../shared/i18n/translator";
import { Button, CloseButton } from "../../shared/ui/Button";
import { Choice } from "../../shared/ui/Choice";
import { Panel, PanelBody, PanelHeader } from "../../shared/ui/Panel";
import * as S from "./TrainingSetup.styles";

export function TrainingSetup({
  mode,
  setup,
}: {
  mode: string;
  setup: Extract<模式定义["开始"], { 方式: "自由选角" }>;
}) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [hands, setHands] = useState(() => setup.初始手牌.map(String));
  const counts: [number, number] = [Number(hands[0]), Number(hands[1])];
  const validHands =
    hands.every((value) => value !== "") &&
    counts.every((n) => Number.isInteger(n) && n >= 0) &&
    counts[0] + counts[1] <= deckSize;
  const [first, setFirst] = useState<BotType>();
  const [bot, setBot] = useState<BotType>("idleBot");
  const [picks, setPicks] = useState<{ player?: string; bot: string }>({
    bot: setup.默认对手,
  });
  const [seat, setSeat] = useState<"player" | "bot">();
  const start = useMatch((state) => state.start);
  const { confirmBots, confirmation } = useBotConfirmation();
  const error = useMatch((state) => state.error);
  const busy = useMatch((state) => state.busy);
  const candidates = characterPool(setup.选角[seat === "player" ? 0 : 1].牌池);
  const heading =
    seat === "player"
      ? "setup.character.chooseForPlayer.action"
      : "setup.character.chooseForBot.action";
  return (
    <Room.Setup>
      {confirmation}
      <LocalSeats>
        {(["player", "bot"] as const).map((occupant, index) => {
          const controller = occupant === "bot" ? bot : first;
          return (
            <LocalSeat
              mode={mode}
              key={occupant}
              number={index + 1}
              occupant={first ? "bot" : occupant}
              name={
                picks[occupant] &&
                text(t, "setup.seat.character.label", {
                  occupant: text(
                    t,
                    controller
                      ? botLabels[controller]
                      : "setup.controller.player.name",
                  ),
                  character: entity(t, "characters", picks[occupant], "name"),
                })
              }
              onController={index === 0 ? setFirst : undefined}
              bot={controller}
              onChangeBot={index === 1 ? setBot : undefined}
              onChooseCharacter={() => {
                setSeat(occupant);
                dialog.current?.showModal();
              }}
            >
              <HandStepper
                seat={index + 1}
                value={hands[index] ?? ""}
                onChange={(value) => setHands(hands.with(index, value))}
              />
            </LocalSeat>
          );
        })}
      </LocalSeats>
      <Room.RoomActions data-region="start">
        {!validHands && (
          <p role="alert">
            {text(t, "mode.training.initialHand.error", { limit: deckSize })}
          </p>
        )}
        {error && <p role="alert">{formatMessage(t, error)}</p>}
        <Button
          data-start=""
          type="button"
          variant="primary"
          disabled={!validHands || busy || !picks.player}
          onClick={() => {
            const player = picks.player;
            if (!player) return;
            confirmBots(
              mode,
              first ? { 0: first, 1: bot } : { 1: bot },
              (bots) => {
                void start({
                  mode,
                  setup: {
                    训练手牌数: counts,
                    座位: [
                      { character: player, local: !first },
                      { character: picks.bot, local: false },
                    ],
                  },
                  bots,
                });
              },
            );
          }}
        >
          {text(t, "mode.training.start.action")}
          <span data-key-slot="" />
        </Button>
      </Room.RoomActions>
      <Panel
        container="training"
        layout={{ width: 1050, height: 560, inset: 6, scroll: "body" }}
        density="compact"
        ref={dialog}
        aria-labelledby={title}
        onClose={(event) => {
          if (!event.currentTarget.open) setSeat(undefined);
        }}
      >
        <PanelHeader>
          <h2 id={title}>{text(t, heading)}</h2>
          <CloseButton
            label={text(t, "match.selection.cancel.action")}
            onClick={() => dialog.current?.close()}
          />
        </PanelHeader>
        <PanelBody>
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
        </PanelBody>
      </Panel>
    </Room.Setup>
  );
}

function HandStepper({
  seat,
  value,
  onChange,
}: {
  seat: number;
  value: string;
  onChange: (next: string) => void;
}) {
  const { t } = useTranslation();

  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  function step(direction: 1 | -1) {
    const field = input.current;
    if (!field) return;
    if (direction === 1) field.stepUp();
    else field.stepDown();
    onChange(field.value);
  }
  return (
    <S.HandField>
      <label
        htmlFor={id}
        title={text(t, "setup.initialHand.seat.label", { seat })}
      >
        <GalleryVerticalEnd aria-hidden="true" />
        <span>{text(t, "setup.initialHand.label")}</span>
      </label>
      <button
        type="button"
        aria-label={text(t, "setup.initialHand.decrease.accessibleName")}
        disabled={value !== "" && Number(value) <= 0}
        onClick={() => step(-1)}
      >
        <Minus aria-hidden="true" />
      </button>
      <input
        ref={input}
        id={id}
        aria-label={text(t, "setup.initialHand.seat.label", { seat })}
        type="number"
        inputMode="numeric"
        min={0}
        max={deckSize}
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        type="button"
        aria-label={text(t, "setup.initialHand.increase.accessibleName")}
        disabled={Number(value) >= deckSize}
        onClick={() => step(1)}
      >
        <Plus aria-hidden="true" />
      </button>
    </S.HandField>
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
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [faction, setFaction] = useState("");
  const [vision, setVision] = useState("");
  const templates = candidates.map((name) => characterInfo(name).template);
  const factions = groupedOptions(
    factionOrder,
    templates.map((item) => [item.势力, item.子势力] as const),
    (value) => value,
  );
  const visions = new Set<string>(templates.flatMap((item) => item.神之眼属性));
  const search = query.trim().toLowerCase();
  const visible = candidates.filter((name) => {
    const item = characterInfo(name).template;
    return (
      (!faction || item.势力 === faction || item.子势力 === faction) &&
      (!vision || [item.神之眼属性].flat().some((value) => value === vision)) &&
      entity(t, "characters", name, "name").toLowerCase().includes(search)
    );
  });
  const label = text(t, "character.search.label");
  return (
    <>
      <S.Filters data-region="filters">
        <input
          type="search"
          aria-label={label}
          placeholder={label}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />

        <Choice
          label={text(t, "character.filter.faction.label")}
          value={faction}
          onChange={setFaction}
          options={[
            ["", text(t, "character.filter.faction.all.option")],
            ...factions,
          ]}
        />
        <Choice
          label={text(t, "character.filter.vision.label")}
          value={vision}
          onChange={setVision}
          options={[
            ["", text(t, "character.filter.vision.all.option")],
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
        <p role="status">{text(t, "character.search.noResults.status")}</p>
      )}
    </>
  );
}
