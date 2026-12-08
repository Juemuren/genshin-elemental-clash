import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Fighter } from "../../../../engine/types";
import { CharacterIdentity } from "../../../components/CharacterIdentity";
import { ElementIcon } from "../../../components/ElementIcon";
import { copy, entity } from "../../../i18n";
import { elementAppearance } from "../../../presentation/element-appearance";
import { fighterBadges } from "../../../presentation/fighter-badges";
import { FighterPiles } from "./FighterPiles";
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
  dimmed,
  children,
  inspect,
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
  children?: ReactNode;
  dimmed?: boolean;
  inspect: (text: string) => void;
  target?: { selected: boolean; select: () => void };
}) {
  const { t } = useTranslation();
  const name =
    [character, deputy].filter(Boolean).join(" / ") || copy(t, "hiddenGeneral");
  const aura = fighter.aura;
  return (
    <div>
      <S.Fighter
        data-active={active}
        data-dead={fighter.dead}
        data-dimmed={dimmed}
        data-selected={target?.selected}
        style={
          !hidden && fighter.element
            ? elementAppearance(fighter.element).style
            : undefined
        }
      >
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
          <S.HealthMeter
            aria-label={copy(t, "hpLabel", { character: name })}
            max={hp}
            value={Math.max(0, fighter.hp)}
          />
        </S.HealthLabel>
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
        <FighterPiles piles={fighter.piles} zone="above" inspect={inspect} />
        {!children && (
          <FighterPiles piles={fighter.piles} zone="other" inspect={inspect} />
        )}
        {target && (
          <S.Target
            type="button"
            aria-pressed={target.selected}
            aria-label={copy(t, "selectCardTarget", {
              character: showSeat ? `${seat + 1} · ${name}` : name,
            })}
            onClick={target.select}
          />
        )}
        {children}
      </S.Fighter>
      <S.SeatLabel>
        {copy(t, "seatNumber", { seat: seat + 1 })}
        {local && ` · ${copy(t, "localSeat")}`}
        {(role || team) && ` · ${role || team}`}
        {active && (
          <>
            {" "}
            · <strong>{copy(t, "activeSeat")}</strong>
          </>
        )}
        {fighter.dead && ` · ${copy(t, "fallenSeat")}`}
      </S.SeatLabel>
    </div>
  );
}
