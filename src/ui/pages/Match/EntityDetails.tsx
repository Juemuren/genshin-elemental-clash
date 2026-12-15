import type { TFunction } from "i18next";
import { characters } from "../../../content/characters";
import { ElementIcon } from "../../components/ElementIcon";
import { entity } from "../../i18n";
import { SuitText } from "./SuitText";
import * as S from "./styles";

export function ruleDetails(
  t: TFunction,
  id: string,
  group: "skills" | "statuses" | "reactions" | "points",
) {
  return {
    header: (
      <S.CardDetailHeader>
        <strong>{entity(t, group, id, "name")}</strong>
      </S.CardDetailHeader>
    ),
    text: entity(t, group, id, "description"),
  };
}

export function characterDetails(t: TFunction, id: string, deputy?: string) {
  return {
    text: (
      <S.CharacterDetails>
        {[id, deputy].map((name) => {
          if (!name) return null;
          const info = characters[name];
          if (!info) return name;
          return (
            <section key={name}>
              <S.CardDetailHeader>
                <ElementIcon element={info.element} />
                <strong>{entity(t, "characters", name, "name")}</strong>
                <small>
                  HP {info.hp} · AP {info.ap}
                </small>
              </S.CardDetailHeader>
              {info.skills.map((skill) => (
                <p key={skill}>
                  <strong>{entity(t, "skills", skill, "name")}</strong>{" "}
                  <SuitText>
                    {entity(t, "skills", skill, "description")}
                  </SuitText>
                </p>
              ))}
            </section>
          );
        })}
      </S.CharacterDetails>
    ),
  };
}
