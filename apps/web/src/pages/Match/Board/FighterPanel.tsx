import type { VisibleSeat } from "@gec/controllers/types";
import type { Phase } from "@gec/engine/types";
import { Diamond, Heart, Layers, Zap } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import apIcon from "../../../../../../assets/icons/points/AP.svg";
import hpIcon from "../../../../../../assets/icons/points/HP.svg";
import spIcon from "../../../../../../assets/icons/points/SP.svg";
import { useLastMessage } from "../../../features/session";
import { ElementIcon } from "../../../game/elements/ElementIcon";
import { entity } from "../../../game/messages";
import { elementAppearance } from "../../../game/presentation/element-appearance";
import { fighterBadges } from "../../../game/presentation/fighter-badges";
import { text } from "../../../shared/i18n/translator";
import { FourPointStar } from "../../../shared/ui/FourPointStar";
import { characterDetails } from "../EntityDetails";
import * as S from "../styles";
import type { DetailBinding } from "../useDetails";
import { EquipmentSlots } from "./EquipmentSlots";
import { CharacterPiles, FighterPiles } from "./FighterPiles";

const pointIcons = { HP: hpIcon, AP: apIcon, SP: spIcon };

function SpeechBubble({ seat }: { seat: number }) {
  const message = useLastMessage(seat);
  const [visible, setVisible] = useState<typeof message>();
  useEffect(() => {
    if (!message) return;
    const remaining = message.expires - Date.now();
    if (remaining <= 0) return;
    setVisible(message);
    const timer = window.setTimeout(() => setVisible(undefined), remaining);
    return () => window.clearTimeout(timer);
  }, [message]);
  return visible && visible === message ? (
    <S.Speech role="status" data-speaker={seat}>
      <span>{visible.text}</span>
    </S.Speech>
  ) : null;
}

function Points({
  type,
  value,
  max,
  label,
}: {
  type: keyof typeof pointIcons;
  value: number;
  max?: number;
  label: string;
}) {
  const current = Math.max(0, value);
  const total = Math.max(current, max ?? 0);
  const compact = total > 8;
  return (
    <S.Points
      data-region="stats"
      data-point={type}
      role="img"
      aria-label={label}
      title={label}
    >
      {Array.from(
        { length: compact ? 1 : Math.max(1, total) },
        (_, index) => index + 1,
      ).map((point) => (
        <img
          key={point}
          src={pointIcons[type]}
          alt=""
          data-filled={point <= current}
        />
      ))}
      {(compact || total === 0) && (
        <span>{max === undefined ? current : `${current}/${max}`}</span>
      )}
    </S.Points>
  );
}

export function FighterPanel({
  fighter,
  handCount,
  character,
  deputy,
  hp,
  ap,
  seat,
  role,
  phase,
  showSeat,
  hidden,
  team,
  generals,
  target,
  cursor,
  dimmed,
  openPile,
  inspect,
  focused,
  children,
}: {
  fighter: VisibleSeat["fighter"];
  handCount: number;
  character?: string;
  deputy?: string;
  hp: number;
  ap: number;
  seat: number;
  role?: string;
  phase?: Phase;
  showSeat: boolean;
  hidden: boolean;
  team?: string;
  generals?: { shown: number };
  dimmed?: boolean;
  openPile: (name: string) => void;
  inspect: DetailBinding;
  cursor?: boolean;
  target?: { order?: number; selected: boolean; select: () => void };
  focused?: boolean;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const dark = text(t, "match.fighter.hiddenGeneral.label");
  const pair =
    generals &&
    [character, deputy].map((id, index) => ({
      id,
      label: index
        ? text(t, "mode.nationWar.general.deputy.name")
        : text(t, "mode.nationWar.general.main.name"),
      name: id && generals.shown & (1 << index) ? id : dark,
    }));
  const name = pair
    ? pair.map((part) => part.name).join(" / ")
    : (character ?? dark);
  const areas = pair && (
    <S.GeneralAreas>
      {pair.map(({ id, label }) => (
        <span
          key={label}
          data-region="generals"
          data-general={label}
          {...inspect(id ? characterDetails(t, id) : dark)}
        />
      ))}
    </S.GeneralAreas>
  );
  const seatName = text(t, "match.fighter.seatNumber.label", {
    seat: seat + 1,
  });
  const aura = fighter.aura && entity(t, "elements", fighter.aura);
  const counters = fighterBadges.flatMap(({ key, icon, count, hideZero }) => {
    const value = count(fighter, handCount);
    return hideZero && value === 0
      ? []
      : [
          {
            label: text(t, key, { count: value }),
            icon: (
              <>
                {badgeIcons[icon]} {value}
              </>
            ),
          },
        ];
  });
  const statuses = fighter.statuses.map((status) => ({
    label: entity(t, "statuses", status, "name"),
    icon: (
      <>
        <Diamond size="0.85em" fill="currentColor" aria-hidden="true" />
        {entity(t, "statuses", status, "name").slice(0, 1)}
      </>
    ),
  }));
  const [hand, ...points] = counters;
  if (!hand) throw new Error("缺少手牌计数");
  const badges = focused ? [...points, ...statuses] : [...statuses, ...points];
  const statusText = [
    ...badges.map(({ label }) => label),
    ...(aura ? [`${text(t, "match.fighter.aura.label")} · ${aura}`] : []),
  ].join("\n");
  const spLabel = text(t, "match.fighter.sp.label", { count: fighter.sp });
  const phaseLabel = phase && (
    <S.Phase aria-label={text(t, "match.fighter.activeSeat.status")}>
      {text(t, "match.phase.label", { phase: entity(t, "phases", phase) })}
    </S.Phase>
  );
  const seatLabel = (
    <S.SeatLabel aria-label={seatName}>
      <b>{seat + 1}</b>
      {showSeat && (team || role) && <span>{team || role}</span>}
      {fighter.dead && (
        <span>{text(t, "match.fighter.fallenSeat.status")}</span>
      )}
    </S.SeatLabel>
  );

  return (
    <S.FighterPosition data-focused={focused}>
      <S.Fighter
        data-cursor={cursor}
        data-cursor-label={
          cursor
            ? [seatName, name, focused && hand.label, statusText]
                .filter(Boolean)
                .join("，")
            : undefined
        }
        data-fighter={seat}
        {...(focused && !pair && character
          ? inspect(characterDetails(t, character))
          : {})}
        data-active={Boolean(phase)}
        data-hidden={hidden && !pair}
        data-dead={fighter.dead}
        data-dimmed={dimmed}
        data-selected={target?.selected}
        style={elementAppearance(hidden ? undefined : fighter.element).style}
      >
        {target?.order && <S.PickIndex>{target.order}</S.PickIndex>}
        {!focused && (
          <S.SeatHeader>
            {seatLabel}
            <S.Points
              data-point="SP"
              data-region="stats"
              role="img"
              aria-label={spLabel}
              title={spLabel}
            >
              <img src={spIcon} alt="" />
              {fighter.sp}
            </S.Points>
            <span data-region="stats" title={hand.label}>
              {hand.icon}
            </span>
          </S.SeatHeader>
        )}
        {!focused && !pair && character && (
          <S.CharacterArea {...inspect(characterDetails(t, character))} />
        )}
        <S.Identity>
          {!pair && !hidden && fighter.element && (
            <S.FighterMark aria-hidden="true">
              <ElementIcon usage="mark" element={fighter.element} />
            </S.FighterMark>
          )}
          {pair ? (
            <S.GeneralNames>
              {pair.map(({ label, name }) => (
                <div key={label}>
                  <small>{label}</small>
                  <h2>{name}</h2>
                </div>
              ))}
            </S.GeneralNames>
          ) : (
            <S.FighterName>
              <h2>{name}</h2>
            </S.FighterName>
          )}
          {!target && areas}
        </S.Identity>
        {!focused && (
          <EquipmentSlots
            compact
            equipment={fighter.piles.装备区 ?? []}
            wingSlots={fighter.wingSlots}
            inspect={inspect}
          />
        )}
        <S.PointRows>
          <Points
            type="HP"
            value={fighter.hp}
            max={hp}
            label={`${text(t, "match.fighter.hp.label", { character: name })} ${Math.max(0, fighter.hp)} / ${hp}`}
          />
          <Points
            type="AP"
            value={fighter.ap}
            max={ap}
            label={text(t, "match.fighter.ap.label", {
              current: fighter.ap,
              max: ap,
            })}
          />
          {focused && <Points type="SP" value={fighter.sp} label={spLabel} />}
        </S.PointRows>
        {target && (
          <S.Target
            data-target-button=""
            type="button"
            aria-pressed={target.selected}
            aria-label={text(t, "match.selection.selectCardTarget.action", {
              character: showSeat ? `${seat + 1} · ${name}` : name,
            })}
            onClick={target.select}
          >
            {areas}
          </S.Target>
        )}
      </S.Fighter>
      <S.FighterExtras>
        {!focused && phaseLabel}
        {(badges.length > 0 || fighter.aura) && (
          <S.Badges
            data-region="status"
            type="button"
            aria-label={statusText}
            {...inspect(statusText)}
          >
            {badges.slice(0, 3).map(({ label, icon }) => (
              <span key={label}>{icon}</span>
            ))}
            {badges.length > 3 && <span>+{badges.length - 3}</span>}
            {fighter.aura && (
              <ElementIcon usage="aura" element={fighter.aura} />
            )}
          </S.Badges>
        )}
        <CharacterPiles piles={fighter.piles} open={openPile} />
        {focused && (
          <S.LocalSummary>
            {seatLabel}
            {phaseLabel}
            <S.Badges
              data-region="status"
              type="button"
              aria-label={hand.label}
              {...inspect(hand.label)}
            >
              {hand.icon}
            </S.Badges>
          </S.LocalSummary>
        )}
        {!focused && <FighterPiles piles={fighter.piles} inspect={inspect} />}
      </S.FighterExtras>
      {!focused && <SpeechBubble seat={seat} />}
      {children}
    </S.FighterPosition>
  );
}

const badgeIcons = {
  hand: <Layers size="1em" aria-hidden="true" />,
  limited: <FourPointStar />,
  erosion: <Diamond size="1em" aria-hidden="true" />,
  life: (
    <>
      +<Heart size="1em" fill="currentColor" aria-hidden="true" />
    </>
  ),
  action: (
    <>
      +<Zap size="1em" fill="currentColor" aria-hidden="true" />
    </>
  ),
};
