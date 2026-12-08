import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMatch } from "../../../../application/match";
import {
  type PlayerCharacter,
  playable,
  trainingOpponent,
} from "../../../../application/training";
import { characters } from "../../../../content/characters";
import { Button } from "../../../components/Button";
import { CharacterIdentity } from "../../../components/CharacterIdentity";
import { ElementIcon } from "../../../components/ElementIcon";
import { SkillList } from "../../../components/SkillList";
import { copy, entity, formatMessage } from "../../../i18n";
import { elementAppearance } from "../../../presentation/element-appearance";
import { enterScene } from "../../../presentation/scene-animation";
import * as S from "./styles";

export function Lobby() {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<PlayerCharacter>("迪卢克");
  const start = useMatch((state) => state.start);
  const error = useMatch((state) => state.error);
  const busy = useMatch((state) => state.busy);
  const character = characters[selected];
  return (
    <S.Lobby key="lobby" {...enterScene}>
      <S.LobbyMain>
        <h1>{copy(t, "training")}</h1>
        <p>
          {copy(t, "trainingIntro", { hp: characters[trainingOpponent].hp })}
        </p>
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
                {copy(t, "initialStats", {
                  hp: characters[id].hp,
                  ap: characters[id].ap,
                })}
              </span>
            </S.Character>
          ))}
        </S.CharacterGrid>
      </S.LobbyMain>
      <S.CharacterDetail style={elementAppearance(character.element).style}>
        <CharacterIdentity
          element={character.element}
          name={entity(t, "characters", selected, "name")}
        />
        <SkillList character={selected} />
        <Button
          type="button"
          variant="primary"
          disabled={busy}
          onClick={() =>
            start("训练模式", { 座位: [{ character: selected, local: true }] })
          }
        >
          {copy(t, "start")}
        </Button>
        {error && <p role="alert">{formatMessage(t, error)}</p>}
      </S.CharacterDetail>
    </S.Lobby>
  );
}
