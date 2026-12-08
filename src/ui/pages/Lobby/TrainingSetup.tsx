import { useState } from "react";
import { useTranslation } from "react-i18next";
import training from "../../../../data/modes/训练模式";
import { useMatch } from "../../../application/match";
import { type PlayerCharacter, playable } from "../../../application/training";
import { characters } from "../../../content/characters";
import { Button } from "../../components/Button";
import { CharacterIdentity } from "../../components/CharacterIdentity";
import { ElementIcon } from "../../components/ElementIcon";
import { SkillList } from "../../components/SkillList";
import { copy, entity, formatMessage } from "../../i18n";
import { elementAppearance } from "../../presentation/element-appearance";
import { enterScene } from "../../presentation/scene-animation";
import { RoomSeat } from "./RoomSeat";
import * as S from "./TrainingSetup.styles";

export function TrainingSetup() {
  const { t } = useTranslation(["translation", "training"]);
  const [selected, setSelected] = useState<PlayerCharacter>("迪卢克");
  const start = useMatch((state) => state.start);
  const error = useMatch((state) => state.error);
  const busy = useMatch((state) => state.busy);
  const character = characters[selected];
  return (
    <S.Setup {...enterScene}>
      <S.CharacterGrid aria-label={copy(t, "chooseCharacter")}>
        {playable.map((id) => (
          <S.Character
            type="button"
            key={id}
            style={elementAppearance(characters[id].element).style}
            aria-pressed={selected === id}
            onClick={() => setSelected(id)}
          >
            <ElementIcon element={characters[id].element} />
            <strong>{entity(t, "characters", id, "name")}</strong>
            <span>
              {t("initialStats", {
                ns: "training",
                hp: characters[id].hp,
                ap: characters[id].ap,
              })}
            </span>
          </S.Character>
        ))}
      </S.CharacterGrid>
      <S.CharacterDetail style={elementAppearance(character.element).style}>
        <RoomSeat number={1} occupant="player" />
        <CharacterIdentity
          element={character.element}
          name={entity(t, "characters", selected, "name")}
        />
        <S.Skills data-skills>
          <SkillList character={selected} />
        </S.Skills>
        <Button
          type="button"
          variant="primary"
          disabled={busy}
          onClick={() =>
            start(training.名称, {
              座位: [{ character: selected, local: true }],
            })
          }
        >
          {t("start", { ns: "training" })}
        </Button>
        {error && <p role="alert">{formatMessage(t, error)}</p>}
      </S.CharacterDetail>
    </S.Setup>
  );
}
