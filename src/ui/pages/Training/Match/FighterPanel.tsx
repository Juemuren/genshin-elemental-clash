import { useTranslation } from "react-i18next";
import { characterInfo } from "../../../../content/characters";
import type { Fighter } from "../../../../engine/types";
import { Button } from "../../../components/Button";
import { CharacterIdentity } from "../../../components/CharacterIdentity";
import { ElementIcon } from "../../../components/ElementIcon";
import { cardFace, copy, entity } from "../../../i18n";
import { elementAppearance } from "../../../presentation/element-appearance";
import { fighterBadges } from "../../../presentation/fighter-badges";
import * as S from "./styles";

export function FighterPanel({
  fighter,
  handCount,
  target,
}: {
  fighter: Fighter | Omit<Fighter, "hand">;
  handCount: number;
  target?: { selected: boolean; select: () => void };
}) {
  const { t } = useTranslation();
  const character = characterInfo(fighter.character);
  const name = entity(t, "characters", fighter.character, "name");
  const aura = fighter.aura;
  const corpses = fighter.piles.corpses ?? [];
  return (
    <S.Fighter style={elementAppearance(character.element).style}>
      <CharacterIdentity element={character.element} name={name} />
      <S.HealthLabel>
        <span>{copy(t, "hp")}</span>
        <strong>
          {copy(t, "hpValue", {
            current: Math.max(0, fighter.hp),
            max: character.hp,
          })}
        </strong>
      </S.HealthLabel>
      <S.HealthMeter
        aria-label={copy(t, "hpLabel", {
          character: name,
        })}
        max={character.hp}
        value={Math.max(0, fighter.hp)}
      />
      <S.FighterMeta>
        <span>{copy(t, "ap", { current: fighter.ap, max: character.ap })}</span>
        {fighterBadges.map(({ key, count, hideZero }) => {
          const value = count(fighter, handCount);
          return (
            (!hideZero || value > 0) && (
              <span key={key}>{copy(t, key, { count: value })}</span>
            )
          );
        })}
        {aura && (
          <S.Aura>
            <ElementIcon element={aura} />
            {copy(t, "aura")}
          </S.Aura>
        )}
        {fighter.statuses.map((value) => (
          <span key={value}>{entity(t, "statuses", value)}</span>
        ))}
      </S.FighterMeta>
      {corpses.length > 0 && (
        <S.Corpses>
          {copy(t, "corpses", {
            faces: corpses
              .map((card) => cardFace(t, card, true))
              .join(copy(t, "listSeparator")),
          })}
        </S.Corpses>
      )}
      {target && (
        <Button
          type="button"
          variant={target.selected ? "primary" : undefined}
          aria-pressed={target.selected}
          onClick={target.select}
        >
          {copy(t, "selectCardTarget", { character: name })}
        </Button>
      )}
    </S.Fighter>
  );
}
