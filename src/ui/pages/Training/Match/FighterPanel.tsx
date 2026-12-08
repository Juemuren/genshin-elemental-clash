import { useTranslation } from "react-i18next";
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
  character,
  deputy,
  hp,
  ap,
  seat,
  role,
  local,
  active,
  showSeat,
  hidden,
  team,
  generals,
  target,
}: {
  fighter: Fighter | Omit<Fighter, "hand">;
  handCount: number;
  character?: string;
  deputy?: string;
  hp: number;
  ap: number;
  seat: number;
  role?: string;
  local: boolean;
  active: boolean;
  showSeat: boolean;
  hidden: boolean;
  team?: string;
  generals?: { shown: number; life: number; action: number };
  target?: { selected: boolean; select: () => void };
}) {
  const { t } = useTranslation();
  const name =
    [character, deputy].filter(Boolean).join(" / ") || copy(t, "hiddenGeneral");
  const aura = fighter.aura;
  const cardsAbove = Object.entries(fighter.piles).filter(
    ([name, cards]) =>
      name !== "装备区" && name !== "判定区" && cards.length > 0,
  );
  return (
    <S.Fighter
      style={
        !hidden && fighter.element
          ? elementAppearance(fighter.element).style
          : undefined
      }
    >
      {showSeat && (
        <S.FighterMeta>
          <span>{copy(t, "seatNumber", { seat: seat + 1 })}</span>
          {(role || team) && <span>{role || team}</span>}
          <span>{copy(t, local ? "localSeat" : "automaticSeat")}</span>
          {active && <strong>{copy(t, "activeSeat")}</strong>}
          {fighter.dead && <strong>{copy(t, "fallenSeat")}</strong>}
        </S.FighterMeta>
      )}
      <CharacterIdentity
        element={hidden ? undefined : fighter.element}
        name={name}
      />
      <S.HealthLabel>
        <span>{copy(t, "hp")}</span>
        <strong>
          {copy(t, "hpValue", {
            current: Math.max(0, fighter.hp),
            max: hp,
          })}
        </strong>
      </S.HealthLabel>
      <S.HealthMeter
        aria-label={copy(t, "hpLabel", {
          character: name,
        })}
        max={hp}
        value={Math.max(0, fighter.hp)}
      />
      <S.FighterMeta>
        <span>{copy(t, "ap", { current: fighter.ap, max: ap })}</span>
        {fighterBadges.map(({ key, count, hideZero }) => {
          const value = count(fighter, handCount);
          return (
            (!hideZero || value > 0) && (
              <span key={key}>{copy(t, key, { count: value })}</span>
            )
          );
        })}
        {generals && generals.life > 0 && (
          <span>{copy(t, "lifePoints", { count: generals.life })}</span>
        )}
        {generals && generals.action > 0 && (
          <span>{copy(t, "actionPoints", { count: generals.action })}</span>
        )}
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
      {cardsAbove.map(([pile, cards]) => (
        <S.CardsAbove key={pile}>
          {copy(t, "cardsAbove", {
            pile,
            faces: cards
              .map((card) =>
                card.kind ? cardFace(t, card, true) : copy(t, "faceDownCard"),
              )
              .join(copy(t, "listSeparator")),
          })}
        </S.CardsAbove>
      ))}
      {target && (
        <Button
          type="button"
          variant={target.selected ? "primary" : undefined}
          aria-pressed={target.selected}
          onClick={target.select}
        >
          {copy(t, "selectCardTarget", {
            character: showSeat ? `${seat + 1} · ${name}` : name,
          })}
        </Button>
      )}
    </S.Fighter>
  );
}
