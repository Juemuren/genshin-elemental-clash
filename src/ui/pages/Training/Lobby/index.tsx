import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMatch } from "../../../../application/match";
import {
  characters,
  type PlayerCharacter,
  playable,
} from "../../../../content/characters";
import { ElementIcon } from "../../../components/ElementIcon";
import { SkillList } from "../../../components/SkillList";
import { copy, entity } from "../../../i18n";
import { elementAppearance } from "../../../presentation/element-appearance";
import { enterScene } from "../../../presentation/scene-animation";
import * as S from "./styles";

export function Lobby() {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<PlayerCharacter>("diluc");
  const start = useMatch((state) => state.start);
  const character = characters[selected];
  return (
    <S.Lobby key="lobby" {...enterScene}>
      <div className="lobby-main">
        <h1>{copy(t, "training")}</h1>
        <p>{copy(t, "trainingIntro", { hp: characters.dummy.hp })}</p>
        <section
          className="character-grid"
          aria-label={copy(t, "chooseCharacter")}
        >
          {playable.map((id) => (
            <button
              type="button"
              key={id}
              className="character"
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
            </button>
          ))}
        </section>
      </div>
      <aside
        className="character-detail panel"
        style={elementAppearance(character.element).style}
      >
        <div className="identity">
          <ElementIcon element={character.element} />
          <h2>{entity(t, "characters", selected, "name")}</h2>
        </div>
        <SkillList character={selected} />
        <button
          type="button"
          className="primary"
          onClick={() => start(selected)}
        >
          {copy(t, "start")}
        </button>
      </aside>
    </S.Lobby>
  );
}
