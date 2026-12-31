import { isKnownCard } from "@gec/engine/types";
import { entity, formatMessage } from "../../../game/messages";
import { text } from "../../../shared/i18n/translator";
import { EquipmentSlots } from "../Board/EquipmentSlots";
import { FighterPanel } from "../Board/FighterPanel";
import { FighterPiles } from "../Board/FighterPiles";
import { ruleDetails } from "../EntityDetails";
import * as S from "../styles";
import type { PlayerViewModel } from "../usePlayerView";
import { CardButton } from "./CardButton";
import { CardRow } from "./CardRow";
import { SkillShelf } from "./SkillShelf";
export function PlayerFooter({
  view,
}: {
  view: Pick<
    PlayerViewModel,
    | "game"
    | "help"
    | "t"
    | "openPile"
    | "setPendingSurrender"
    | "leaving"
    | "details"
    | "continuingSkill"
    | "hasPreview"
    | "truce"
    | "distributing"
    | "orderedSelection"
    | "hand"
    | "nav"
    | "choose"
    | "selectSkill"
    | "targeting"
    | "targetSeats"
    | "targetControl"
    | "interaction"
  >;
}) {
  const {
    game,
    help,
    t,
    openPile,
    setPendingSurrender,
    leaving,
    details,
    continuingSkill,
    hasPreview,
    truce,
    distributing,
    orderedSelection,
    hand,
    nav,
    choose,
    selectSkill,
    targeting,
    targetSeats,
    targetControl,
    interaction,
  } = view;
  const {
    available,
    selectedSkill,
    actions,
    surrender,
    selectable,
    picked,
    cardPlay,
  } = interaction;
  return (
    <S.Footer inert={help || distributing || nav.ending}>
      <S.Equipment
        aria-label={text(t, "match.zone.equipment.label")}
        data-guide="equipment"
      >
        {(surrender || truce) && !game.result && (
          <S.Surrender>
            {surrender &&
              (leaving ? (
                <>
                  <button
                    data-cursor={nav.at("other", surrender.key)}
                    type="button"
                    onClick={() => choose(surrender)}
                  >
                    {text(t, "match.surrender.confirm.action")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingSurrender(undefined)}
                  >
                    {text(t, "match.selection.cancel.action")}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  data-cursor={nav.at("other", surrender.key)}
                  onClick={() => setPendingSurrender(game)}
                >
                  {text(t, "match.surrender.action")}
                </button>
              ))}
            {truce && !leaving && (
              <button
                data-cursor={nav.at("other", truce.key)}
                type="button"
                onClick={() => choose(truce)}
              >
                {formatMessage(t, truce.label)}
              </button>
            )}
          </S.Surrender>
        )}
        <EquipmentSlots
          equipment={game.player.fighter.piles.装备区 ?? []}
          wingSlots={game.player.fighter.wingSlots}
          inspect={details.bind}
        />
      </S.Equipment>
      <S.HandArea
        data-review=""
        data-guide="hand"
        aria-label={text(t, "match.zone.handLabel.label")}
      >
        <S.Judgments
          data-guide="judge"
          aria-label={text(t, "match.zone.judgment.label")}
        >
          <FighterPiles
            piles={game.player.fighter.piles}
            inspect={details.bind}
          />
        </S.Judgments>
        {hand.length === 0 && <p>{text(t, "match.zone.emptyHand.status")}</p>}
        <CardRow
          cards={hand}
          reorder={nav.order}
          moving={nav.moving}
          onOrder={nav.onOrder}
          cursor={nav.at("hand") ? nav.cursor : undefined}
          onDrag={details.clear}
          render={(card) => {
            const play = actions.find(
              (offer) =>
                offer.action.kind === "play" && offer.action.card === card.id,
            );
            const enabled =
              !hasPreview &&
              (selectable
                ? (selectable.selection?.cards.includes(card.id) ?? false)
                : Boolean(play));
            return (
              <CardButton
                key={card.id}
                card={card}
                cost={isKnownCard(card) ? game.cost(card) : undefined}
                enabled={enabled}
                index={
                  !hasPreview && orderedSelection ? picked.indexOf(card.id) : -1
                }
                selected={
                  (!hasPreview && picked.includes(card.id)) ||
                  cardPlay.card === card.id
                }
                showDetails={details.bind}
                onClick={() => nav.selectCard(card.id)}
              />
            );
          }}
        />
      </S.HandArea>
      <S.LocalFighter data-guide="fighter">
        <FighterPanel
          {...game.player}
          cursor={nav.at("seat", game.seat) || nav.at("public", game.seat)}
          openPile={(name) => openPile(game.seat, name)}
          seat={game.seat}
          phase={
            game.turn === game.seat && !game.result ? game.phase : undefined
          }
          focused
          showSeat={game.showSeat}
          target={targetControl(game.seat)}
          dimmed={targeting && !targetSeats.includes(game.seat)}
          inspect={details.bind}
        >
          <SkillShelf>
            {game.player.skills.map((skill) => {
              const name = entity(t, "skills", skill, "name");
              const text = ruleDetails(t, skill, "skills");
              return (
                <button
                  key={skill}
                  data-region="skills"
                  data-cursor={nav.at("skill", skill)}
                  type="button"
                  aria-disabled={!available.includes(skill)}
                  aria-pressed={(selectedSkill ?? continuingSkill) === skill}
                  {...details.bind(text)}
                  onClick={() => {
                    if (available.includes(skill)) selectSkill(skill);
                  }}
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
