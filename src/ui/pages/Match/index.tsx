import { Fragment, useMemo, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useMatch } from "../../../application/match";
import { cards } from "../../../content/cards";
import type { Action, GameMessage, Seat } from "../../../engine/types";
import { Button } from "../../components/Button";
import { copy, entity, formatMessage } from "../../i18n";
import { phasePresentation } from "../../presentation/phases";
import { Broadcast } from "./Broadcast";
import { CardButton } from "./CardButton";
import { CardRow, rowWidth } from "./CardRow";
import { CharacterPileDialog } from "./CharacterPileDialog";
import { Distribution } from "./Distribution";
import { Effects } from "./Effects";
import { ruleDetails } from "./EntityDetails";
import { EquipmentSlots } from "./EquipmentSlots";
import { FighterPanel } from "./FighterPanel";
import { FighterPiles } from "./FighterPiles";
import { useInteraction } from "./hooks";
import { offerTargets } from "./interaction";
import { EventMessage, MatchInfo } from "./MatchInfo";
import { FloatingDetails, Help } from "./Overlays";
import { SkillShelf } from "./SkillShelf";
import { opponentSeats } from "./seats";
import * as S from "./styles";
import { TrainingPiles } from "./TrainingPiles";
import { useDetails } from "./useDetails";
import { zoneLabel } from "./zoneLabel";

export function MatchScreen({
  help,
  closeHelp,
  autoSelectTarget,
}: {
  help: boolean;
  closeHelp: () => void;
  autoSelectTarget: boolean;
}) {
  const { t } = useTranslation();
  const game = useMatch((state) => state.game);
  const locked = useMatch(
    (state) =>
      state.paused || !!state.playback || (!!state.sendAction && state.busy),
  );
  const events = useMatch((state) => state.events);
  const restoredEventCount = useMatch((state) => state.restoredEventCount);
  const liveEvents = useMemo(
    () => (restoredEventCount ? events.slice(restoredEventCount) : events),
    [events, restoredEventCount],
  );
  const submit = useMatch((state) => state.submit);
  const error = useMatch((state) => state.error);
  const [pile, setPile] = useState<{ seat: Seat; name: string }>();
  const [pilesOpen, setPilesOpen] = useState(false);
  const [pendingSurrender, setPendingSurrender] = useState<typeof game>();
  const leaving = !!game && pendingSurrender === game;
  const details = useDetails();
  const {
    state,
    available,
    selectedSkill,
    visible,
    prompt,
    selectSkill,
    selectTarget,
    actions,
    surrender,
    choose,
    selectable,
    picked,
    toggle,
    cardPlay,
    targetOffers,
    direct,
    confirmation,
    conversion,
    confirm,
    choices,
    selectChoice,
    apOptions,
    selectedAp,
    selectAp,
    fixed,
    submitAction,
    reset,
    counts,
  } = useInteraction(game, autoSelectTarget, (action: Action) => {
    setPendingSurrender(undefined);
    details.clear();
    submit(action);
  });
  const activation = game?.activationSkill;
  const continuingSkill =
    !activation && game?.decision && "skill" in game.decision
      ? game.decision.skill
      : undefined;
  const preview =
    visible.find((offer) => offer.preview)?.preview ??
    (activation && !selectedSkill ? [] : (game?.preview ?? []));
  const hasPreview = preview.length > 0;
  const choosing = state.kind === "chooseCards";
  const response = direct && !choosing ? picked[0] : undefined;
  const truce = actions.find(
    ({ action }) => action.kind === "mode" && action.option === "offerTruce",
  );
  if (!game) return null;

  const distributing = hasPreview && state.kind === "distribution";
  const zones = visible.find((offer) => offer.previewZones)?.previewZones;
  const rows =
    hasPreview && !distributing
      ? zones?.length
        ? zones.map(({ zone, owner, name, cards }) => ({
            label: zoneLabel(t, game.seat, zone, owner, name),
            cards: preview.filter((card) => cards.includes(card.id)),
          }))
        : [{ label: copy(t, "action.preview"), cards: preview }]
      : [];
  const orderedSelection =
    game.decision?.kind === "deckOrderPrompt" ||
    game.decision?.kind === "orderCards";
  const hand = hasPreview
    ? game.player.hand
    : [
        ...game.player.hand,
        ...Object.values(game.player.fighter.piles)
          .flat()
          .filter((card) => selectable?.selection?.cards.includes(card.id)),
      ];
  const selectedCard = hand.find(({ id }) => id === cardPlay.card);
  const selectedKind = selectedCard?.kind;
  const responseCard = hand.find(({ id }) => id === response);
  const renderPrompt = (message: GameMessage, seats?: Seat[]) => {
    if (
      !(
        "character" in message ||
        "characters" in message ||
        "face" in message ||
        "point" in message ||
        "card" in message
      )
    )
      return formatMessage(t, message);
    const shown = seats?.map(
      (seat) => game.fighters[seat].generals?.shown ?? 3,
    );
    return <EventMessage event={{ message, seats, shown }} />;
  };
  const phase = phasePresentation[game.phase];
  const lastEvent = events.at(-1);
  const choosingTarget = cardPlay.card !== undefined;
  const targetSeats = choosingTarget ? cardPlay.targets : targetOffers.seats;
  const targeting = choosingTarget || targetSeats.length > 0;
  function targetControl(seat: Seat) {
    if (!targetSeats.includes(seat)) return undefined;
    return {
      selected: (choosingTarget
        ? cardPlay.selectedTargets
        : targetOffers.selected
      ).includes(seat),
      select: () => selectTarget(seat),
    };
  }
  const pileCards = pile && game.fighters[pile.seat]?.fighter.piles[pile.name];
  const board = (
    <S.Board
      inert={locked || pilesOpen || !!pileCards?.length}
      {...details.handlers}
    >
      <Effects game={game} events={liveEvents} />
      <S.Arena inert={help || distributing}>
        {opponentSeats(game.fighters.length, game.seat).map(
          ({ position, seat }) => (
            <S.SeatSlot key={seat} style={position} data-seat={seat + 1}>
              <FighterPanel
                {...game.fighters[seat]}
                openPile={(name) => setPile({ seat, name })}
                seat={seat}
                phase={
                  game.turn === seat && !game.result ? game.phase : undefined
                }
                showSeat={game.showSeat}
                target={targetControl(seat)}
                dimmed={targeting && !targetSeats.includes(seat)}
                inspect={details.bind}
              />
            </S.SeatSlot>
          ),
        )}
        <S.Center data-guide="center">
          {game.result ? (
            <S.Result role="status">
              <h2>{entity(t, "results", game.result)}</h2>
              {lastEvent?.message.kind === "finished" && (
                <p>{formatMessage(t, lastEvent.message.reason)}</p>
              )}
            </S.Result>
          ) : (
            <Broadcast events={liveEvents} />
          )}
        </S.Center>
      </S.Arena>
      {game.result || distributing ? null : game.waitingFor !== undefined ? (
        <S.Controls data-guide="controls">
          <h2 aria-live="polite">
            {copy(t, "lobby.waitingForSeat", { seat: game.waitingFor + 1 })}
          </h2>
          {lastEvent && (
            <p>
              <EventMessage event={lastEvent} />
            </p>
          )}
          {error && <p role="alert">{formatMessage(t, error)}</p>}
        </S.Controls>
      ) : choosingTarget ? (
        <S.Controls data-guide="controls" inert={help}>
          <h2 aria-live="polite">
            {cardPlay.ready || !selectedCard ? (
              copy(t, "action.confirmCardUse")
            ) : (
              <Trans
                i18nKey="ui.action.chooseNamedCardTarget"
                components={{
                  face: (
                    <EventMessage
                      event={{ message: { kind: "card", face: selectedCard } }}
                    />
                  ),
                }}
              />
            )}
          </h2>
          <S.Actions>
            {cardPlay.cost !== undefined &&
              selectedKind &&
              cards[selectedKind]?.template.类型 !== "装备牌" && (
                <span aria-live="polite">
                  {copy(t, "card.targetCost", { cost: cardPlay.cost })}
                </span>
              )}
            <Button
              type="button"
              variant={cardPlay.ready ? "primary" : undefined}
              disabled={!cardPlay.ready}
              onClick={cardPlay.confirm}
            >
              {copy(t, "action.useSelectedCard")}
            </Button>
            <button type="button" onClick={cardPlay.cancel}>
              {copy(t, "action.cancel")}
            </button>
          </S.Actions>
          {error && <p role="alert">{formatMessage(t, error)}</p>}
        </S.Controls>
      ) : (
        <S.Controls
          inert={help}
          data-guide="controls"
          data-card-preview={hasPreview || undefined}
          aria-label={hasPreview ? copy(t, "action.preview") : undefined}
        >
          <h2 aria-live="polite">
            {responseCard ? (
              <Trans
                i18nKey={
                  state.kind === "response" &&
                  (state.reason.kind === "guardPrompt" ||
                    state.reason.kind === "useTrickResponse")
                    ? "ui.action.confirmUseResponse"
                    : "ui.action.confirmCardResponse"
                }
                components={{
                  face: (
                    <EventMessage
                      event={{
                        message: {
                          kind: "card",
                          face: {
                            ...responseCard,
                            kind: conversion ?? responseCard.kind,
                          },
                        },
                      }}
                    />
                  ),
                }}
              />
            ) : selectedSkill ? (
              copy(t, "skill.useSkill", {
                skill: entity(t, "skills", selectedSkill, "name"),
              })
            ) : activation && available.length > 1 ? (
              copy(t, "skill.chooseSkill")
            ) : game.decision ? (
              renderPrompt(
                game.decision,
                game.rescueTarget === undefined
                  ? undefined
                  : [game.rescueTarget],
              )
            ) : (
              copy(t, phase.heading)
            )}
          </h2>
          {response !== undefined &&
            state.kind === "response" &&
            state.reason.kind === "auraResponse" && (
              <p>{formatMessage(t, state.reason)}</p>
            )}
          {selectedSkill && !direct && conversion && !choices.length && (
            <p>
              {copy(t, "skill.conversion", {
                card: entity(t, "cards", conversion, "name"),
              })}
            </p>
          )}
          {game.responseContext && (
            <p>{renderPrompt(game.responseContext, game.responseSeats)}</p>
          )}
          {selectedSkill && prompt && prompt.kind !== "skill" && (
            <p>{renderPrompt(prompt)}</p>
          )}
          {activation && !selectedSkill && (
            <p>{copy(t, "skill.selectSkill")}</p>
          )}
          {phase.help && !game.decision && !selectedSkill && (
            <p>{copy(t, phase.help)}</p>
          )}
          {(targetOffers.seats.length > 1 ||
            (targetOffers.seats.length === 1 &&
              targetOffers.selected.length === 0)) && (
            <p>{copy(t, "action.pickSeat")}</p>
          )}
          {selectable?.selection && (
            <p>
              {counts.length > 1
                ? copy(t, "action.allowedCounts", {
                    count: picked.length,
                    counts: counts.join("、"),
                  })
                : copy(
                    t,
                    orderedSelection
                      ? "action.orderedSelection"
                      : "action.selected",
                    {
                      count: picked.length,
                      total: selectable.selection.count,
                    },
                  )}
            </p>
          )}
          {hasPreview && (
            <S.PreviewCards
              style={{
                width: Math.max(
                  280,
                  ...rows.map((row) => rowWidth(row.cards.length) + 32),
                ),
              }}
              onScroll={details.clear}
            >
              {rows.map(({ label, cards }) => (
                <S.PreviewZone key={label} aria-label={label}>
                  <strong>
                    {copy(t, "action.previewZone", {
                      label,
                      count: cards.length,
                    })}
                  </strong>
                  <CardRow
                    cards={cards}
                    onDrag={details.clear}
                    onBrowse={(id) => {
                      if (selectable?.selection?.cards.includes(id)) toggle(id);
                    }}
                    render={(card) => (
                      <CardButton
                        card={card}
                        enabled={
                          selectable?.selection?.cards.includes(card.id) ??
                          false
                        }
                        index={orderedSelection ? picked.indexOf(card.id) : -1}
                        selected={picked.includes(card.id)}
                        showDetails={details.bind}
                        onClick={() => toggle(card.id)}
                      />
                    )}
                  />
                </S.PreviewZone>
              ))}
            </S.PreviewCards>
          )}
          <S.Actions>
            {activation &&
              !selectedSkill &&
              available.map((skill) => (
                <Button
                  key={skill}
                  type="button"
                  onClick={() => selectSkill(skill)}
                >
                  {entity(t, "skills", skill, "name")}
                </Button>
              ))}
            {selectedSkill &&
              apOptions.map((count) => (
                <Button
                  type="button"
                  key={count}
                  aria-pressed={selectedAp === count}
                  variant={selectedAp === count ? "primary" : undefined}
                  onClick={() => selectAp(count)}
                >
                  {formatMessage(t, {
                    kind: "skillApOption",
                    skill: selectedSkill,
                    count,
                  })}
                </Button>
              ))}
            {choices.map((offer) => {
              const as =
                offer.action.kind === "skill" ? offer.action.当作 : undefined;
              return (
                <Button
                  key={offer.key}
                  type="button"
                  aria-pressed={
                    confirmation.kind === "ready" &&
                    confirmation.offer === offer
                  }
                  onClick={() => selectChoice(offer.key)}
                >
                  {as
                    ? copy(t, "skill.conversion", {
                        card: entity(t, "cards", as, "name"),
                      })
                    : renderPrompt(offer.label, offerTargets(offer))}
                </Button>
              );
            })}
            {(direct || selectedSkill || fixed) && (
              <Button
                type="button"
                disabled={confirmation.kind !== "ready"}
                variant={confirmation.kind === "ready" ? "primary" : undefined}
                onClick={confirm}
              >
                {fixed
                  ? renderPrompt(fixed.label, offerTargets(fixed))
                  : choosing
                    ? copy(t, "action.confirmSelection")
                    : selectedSkill && !direct && !apOptions.length
                      ? copy(t, "skill.useSkill", {
                          skill: entity(t, "skills", selectedSkill, "name"),
                        })
                      : copy(t, "skill.confirmSkill")}
              </Button>
            )}
            {actions
              .filter(
                (offer) => offer.action.kind !== "play" && offer !== truce,
              )
              .map((offer) => {
                const targetMatch = targetOffers.matches(offer);
                if (!targetMatch) return null;
                if (offer.label.kind === "draw") {
                  const { count } = offer.label;
                  return (
                    <Fragment key={offer.key}>
                      {count === 1 && <span>{copy(t, "match.drawCount")}</span>}
                      <S.DrawButton
                        type="button"
                        aria-label={formatMessage(t, offer.label)}
                        {...details.bind(
                          copy(t, "match.drawPreview", {
                            count,
                            remaining: game.player.fighter.ap - count,
                          }),
                        )}
                        onClick={() => choose(offer)}
                      >
                        {count}
                      </S.DrawButton>
                    </Fragment>
                  );
                }
                return (
                  <Button
                    type="button"
                    key={offer.key}
                    onClick={() => choose(offer)}
                  >
                    {offer.label.kind === "targetOption"
                      ? copy(t, "action.confirmTarget")
                      : offerTargets(offer)?.length && targetMatch
                        ? copy(t, "action.useSelectedCard")
                        : offer.label.kind === "skill"
                          ? copy(t, "skill.useSkill", {
                              skill: entity(
                                t,
                                "skills",
                                offer.label.skill,
                                "name",
                              ),
                            })
                          : renderPrompt(offer.label, offerTargets(offer))}
                  </Button>
                );
              })}
            {(selectedSkill ||
              (fixed &&
                state.kind === "selection" &&
                actions.some((o) => o.selection))) && (
              <button type="button" onClick={reset}>
                {copy(t, "action.cancel")}
              </button>
            )}
          </S.Actions>
          {error && <p role="alert">{formatMessage(t, error)}</p>}
        </S.Controls>
      )}
      {distributing && continuingSkill && (
        <Distribution
          inert={help}
          key={preview.map((card) => card.id).join("-")}
          seat={game.seat}
          cards={preview}
          offers={actions}
          title={entity(t, "skills", continuingSkill, "name")}
          inspect={details.bind}
          clear={details.clear}
          submit={submitAction}
          error={error && formatMessage(t, error)}
        />
      )}
      <MatchInfo
        counters={
          <S.MatchCounters
            inert={distributing}
            as={game.editablePiles ? "button" : "div"}
            aria-label={
              game.editablePiles ? copy(t, "pile.management") : undefined
            }
            onClick={game.editablePiles ? () => setPilesOpen(true) : undefined}
            data-guide="counters"
          >
            <span>{copy(t, "match.round", { round: game.round })}</span>
            <span data-zone="deck">
              <Trans
                i18nKey="ui.match.deck"
                values={{ count: game.deckCount }}
              />
            </span>
            <span data-zone="discard">
              <Trans
                i18nKey="ui.match.discard"
                values={{ count: game.discardCount }}
              />
            </span>
          </S.MatchCounters>
        }
        inspect={details.bind}
        game={game}
        events={events}
        inert={help}
      />
      <S.Footer key={game.seat} inert={help || distributing}>
        <S.Equipment
          aria-label={copy(t, "zone.equipment")}
          data-guide="equipment"
        >
          {(surrender || truce) && !game.result && (
            <S.Surrender>
              {surrender &&
                (leaving ? (
                  <>
                    <button type="button" onClick={() => choose(surrender)}>
                      {copy(t, "match.confirmSurrender")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingSurrender(undefined)}
                    >
                      {copy(t, "action.cancel")}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPendingSurrender(game)}
                  >
                    {copy(t, "match.surrender")}
                  </button>
                ))}
              {truce && !leaving && (
                <button type="button" onClick={() => choose(truce)}>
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
        <S.HandArea aria-label={copy(t, "zone.handLabel")}>
          <S.Judgments data-guide="judge" aria-label={copy(t, "zone.judgment")}>
            <FighterPiles
              piles={game.player.fighter.piles}
              inspect={details.bind}
            />
          </S.Judgments>
          {hand.length === 0 && <p>{copy(t, "zone.emptyHand")}</p>}
          <CardRow
            cards={hand}
            reorder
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
                  cost={card.kind ? game.cost(card) : undefined}
                  enabled={enabled}
                  index={
                    !hasPreview && orderedSelection
                      ? picked.indexOf(card.id)
                      : -1
                  }
                  selected={
                    (!hasPreview && picked.includes(card.id)) ||
                    cardPlay.card === card.id
                  }
                  showDetails={details.bind}
                  onClick={() => {
                    if (selectable) {
                      toggle(card.id);
                    } else if (play?.action.kind === "play") {
                      cardPlay.selectCard(card.id);
                    }
                  }}
                />
              );
            }}
          />
        </S.HandArea>
        <S.LocalFighter data-guide="fighter">
          <FighterPanel
            {...game.player}
            openPile={(name) => setPile({ seat: game.seat, name })}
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
      {!help && details.detail && <FloatingDetails detail={details.detail} />}
      {help && <Help close={closeHelp} />}
    </S.Board>
  );
  return (
    <>
      {board}
      {pile && pileCards?.length ? (
        <CharacterPileDialog
          key={game.seat}
          name={pile.name}
          cards={pileCards}
          close={() => setPile(undefined)}
        />
      ) : null}
      {pilesOpen && game.editablePiles && (
        <TrainingPiles
          piles={game.editablePiles}
          locked={!!game.result || game.preview.length > 0}
          close={() => setPilesOpen(false)}
        />
      )}
    </>
  );
}
