import type { GameMessage, Phase, PreviewCard } from "@gec/engine/types";
import { isKnownCard } from "@gec/engine/types";
import type { TFunction } from "i18next";
import { ArrowLeftRight, ListOrdered } from "lucide-react";
import type { ComponentProps } from "react";
import { entity, formatMessage } from "../../../game/messages";
import type { Game } from "../../../game/perspective";
import { text } from "../../../shared/i18n/translator";
import { IconButton } from "../../../shared/ui/Button";
import { EquipmentSlots } from "../Board/EquipmentSlots";
import { FighterPanel } from "../Board/FighterPanel";
import { FighterPiles } from "../Board/FighterPiles";
import { ruleDetails } from "../EntityDetails";
import * as S from "../styles";
import type { DetailBinding } from "../useDetails";
import { CardButton } from "./CardButton";
import { CardRow } from "./CardRow";
import { SkillShelf } from "./SkillShelf";
export function PlayerFooter({
  player,
  seat,
  cost,
  showSeat,
  phase,
  fighterCursor,
  t,
  inert,
  openPile,
  inspect,
  clear,
  surrender,
  truce,
  hand,
  order,
  moving,
  swapping,
  sort,
  onOrder,
  cursor,
  cardProps,
  target,
  dimmed,
  skills,
}: Pick<Game, "player" | "seat" | "cost" | "showSeat"> & {
  t: TFunction;
  phase?: Phase;
  fighterCursor: boolean;
  inert: boolean;
  openPile: (name: string) => void;
  inspect: DetailBinding;
  clear: () => void;
  surrender?: { cursor: boolean; act: () => void; cancel?: () => void };
  truce?: { cursor: boolean; act: () => void; label: GameMessage };
  hand: PreviewCard[];
  order: number[];
  moving?: number;
  swapping: boolean;
  sort?: { toggle: () => void; auto: () => void };
  onOrder: (order: number[]) => void;
  cursor?: number;
  cardProps: (
    id: number,
  ) => Pick<
    ComponentProps<typeof CardButton>,
    "enabled" | "index" | "selected" | "onClick"
  >;
  target?: ComponentProps<typeof FighterPanel>["target"];
  dimmed: boolean;
  skills: {
    skill: string;
    active: boolean;
    cursor: boolean;
    select?: () => void;
  }[];
}) {
  return (
    <S.Footer inert={inert}>
      <S.Equipment
        aria-label={text(t, "match.zone.equipment.label")}
        data-guide="equipment"
      >
        {(surrender || truce) && (
          <S.Surrender>
            {surrender &&
              (surrender.cancel ? (
                <>
                  <button
                    data-cursor={surrender.cursor}
                    type="button"
                    onClick={surrender.act}
                  >
                    {text(t, "match.surrender.confirm.action")}
                  </button>
                  <button type="button" onClick={surrender.cancel}>
                    {text(t, "match.selection.cancel.action")}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  data-cursor={surrender.cursor}
                  onClick={surrender.act}
                >
                  {text(t, "match.surrender.action")}
                </button>
              ))}
            {truce && (
              <button
                data-cursor={truce.cursor}
                type="button"
                onClick={truce.act}
              >
                {formatMessage(t, truce.label)}
              </button>
            )}
          </S.Surrender>
        )}
        <EquipmentSlots
          equipment={player.fighter.piles.装备区 ?? []}
          wingSlots={player.fighter.wingSlots}
          inspect={inspect}
        />
      </S.Equipment>
      <S.HandArea data-review="" data-guide="hand">
        <S.HandHeader>
          <S.Judgments
            role="group"
            data-guide="judge"
            aria-label={text(t, "match.zone.judgment.label")}
          >
            <FighterPiles piles={player.fighter.piles} inspect={inspect} />
          </S.Judgments>
          {swapping && (
            <span role="status">
              {text(
                t,
                moving === undefined
                  ? "match.hand.take.hint"
                  : "match.hand.place.hint",
              )}
            </span>
          )}
          {sort && (
            <S.HandTools>
              <IconButton
                variant="hand"
                icon={ArrowLeftRight}
                label={text(t, "match.hand.sort.label")}
                aria-pressed={swapping}
                onClick={sort.toggle}
              />
              <IconButton
                variant="hand"
                icon={ListOrdered}
                label={text(t, "match.hand.autoSort.label")}
                onClick={sort.auto}
              />
            </S.HandTools>
          )}
        </S.HandHeader>
        {hand.length === 0 && <p>{text(t, "match.zone.emptyHand.status")}</p>}
        <S.HandViewport
          aria-label={text(t, "match.zone.handLabel.label")}
          data-swapping={swapping}
        >
          <CardRow
            cards={hand}
            reorder={order}
            moving={moving}
            onOrder={onOrder}
            cursor={cursor}
            onDrag={clear}
            render={(card) => (
              <CardButton
                key={card.id}
                card={card}
                cost={isKnownCard(card) ? cost(card) : undefined}
                {...cardProps(card.id)}
                showDetails={inspect}
              />
            )}
          />
        </S.HandViewport>
      </S.HandArea>
      <S.LocalFighter data-guide="fighter">
        <FighterPanel
          {...player}
          cursor={fighterCursor}
          openPile={openPile}
          seat={seat}
          phase={phase}
          focused
          showSeat={showSeat}
          target={target}
          dimmed={dimmed}
          inspect={inspect}
        >
          <SkillShelf>
            {skills.map(({ skill, active, select, cursor }) => {
              const name = entity(t, "skills", skill, "name");
              const text = ruleDetails(t, skill, "skills");
              return (
                <button
                  key={skill}
                  data-region="skills"
                  data-cursor={cursor}
                  type="button"
                  aria-disabled={!select}
                  aria-pressed={active}
                  {...inspect(text)}
                  onClick={select}
                >
                  {name}
                </button>
              );
            })}
          </SkillShelf>
        </FighterPanel>
      </S.LocalFighter>
    </S.Footer>
  );
}
