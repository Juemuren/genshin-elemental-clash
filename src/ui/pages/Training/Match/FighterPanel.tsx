import { useTranslation } from "react-i18next";
import { characterInfo } from "../../../../content/characters";
import type { Fighter } from "../../../../engine/types";
import { ElementIcon } from "../../../components/ElementIcon";
import { cardFace, copy, entity } from "../../../i18n";
import { elementAppearance } from "../../../presentation/element-appearance";
import { fighterBadges } from "../../../presentation/fighter-badges";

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
    <section
      className="fighter panel"
      style={elementAppearance(character.element).style}
    >
      <div className="identity">
        <ElementIcon element={character.element} />
        <h2>{name}</h2>
      </div>
      <div className="health-label">
        <span>{copy(t, "hp")}</span>
        <strong>
          {copy(t, "hpValue", {
            current: Math.max(0, fighter.hp),
            max: character.hp,
          })}
        </strong>
      </div>
      <progress
        aria-label={copy(t, "hpLabel", {
          character: name,
        })}
        max={character.hp}
        value={Math.max(0, fighter.hp)}
      />
      <div className="fighter-meta">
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
          <span className="aura">
            <ElementIcon element={aura} />
            {copy(t, "aura")}
          </span>
        )}
        {fighter.statuses.map((value) => (
          <span key={value}>{entity(t, "statuses", value)}</span>
        ))}
      </div>
      {corpses.length > 0 && (
        <p className="corpses">
          {copy(t, "corpses", {
            faces: corpses
              .map((card) => cardFace(t, card, true))
              .join(copy(t, "listSeparator")),
          })}
        </p>
      )}
      {target && (
        <button
          type="button"
          className={target.selected ? "primary" : undefined}
          aria-pressed={target.selected}
          onClick={target.select}
        >
          {copy(t, "selectCardTarget", { character: name })}
        </button>
      )}
    </section>
  );
}
