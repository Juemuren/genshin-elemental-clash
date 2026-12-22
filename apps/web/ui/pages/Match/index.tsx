import { cards } from "@gec/content/cards";
import {
  type Action,
  fighterAt,
  type GameMessage,
  isKnownCard,
  type Seat,
} from "@gec/engine/types";
import { Fragment, useMemo, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useMatch } from "../../../application/match";
import { Button } from "../../components/Button";
import { CommandHints, KeyHint } from "../../components/KeyHint";
import { copy, entity, formatMessage } from "../../i18n";
import { phasePresentation } from "../../presentation/phases";
import { Broadcast } from "./Broadcast";
import { CardButton } from "./CardButton";
import { CardRow, rowWidth } from "./CardRow";
import { CharacterPileDialog } from "./CharacterPileDialog";
import { Distribution } from "./Distribution";
import { DuelPanel } from "./DuelPanel";
import { Effects } from "./Effects";
import { ruleDetails } from "./EntityDetails";
import { EquipmentSlots } from "./EquipmentSlots";
import { FighterPanel } from "./FighterPanel";
import { FighterPiles } from "./FighterPiles";
import { useInteraction } from "./hooks";
import { offerTargets } from "./interaction";
import { EventMessage, MatchInfo } from "./MatchInfo";
import { useNavigation } from "./navigation";
import { OptionButton } from "./OptionButton";
import { FloatingDetails, Help } from "./Overlays";
import { SkillShelf } from "./SkillShelf";
import { opponentSeats } from "./seats";
import * as S from "./styles";
import { TrainingPiles } from "./TrainingPiles";
import { type Detail, useDetails } from "./useDetails";
import { zoneLabel } from "./zoneLabel";

interface MatchProps {
  game: NonNullable<ReturnType<typeof useMatch.getState>["game"]>;
  help: boolean;
  closeHelp: () => void;
  autoSelectTarget: boolean;
}

export function MatchScreen(props: MatchProps) {
  const { game } = props;
  const { t } = useTranslation();
  const events = useMatch((state) => state.events);
  const lastEvent = events.at(-1);
  const restoredEventCount = useMatch((state) => state.restoredEventCount);
  const liveEvents = useMemo(
    () => (restoredEventCount ? events.slice(restoredEventCount) : events),
    [events, restoredEventCount],
  );
  return (
    <S.Board>
      <Effects game={game} events={liveEvents} />
      <S.Center data-guide="center">
        <DuelPanel slots={game.duel} events={liveEvents} />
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
      <PlayerView key={game.seat} {...props} />
    </S.Board>
  );
}

function PlayerView({ game, help, closeHelp, autoSelectTarget }: MatchProps) {
  const { t } = useTranslation();

  const perspectives = useMatch((s) => s.perspectives);
  const switchSeat = useMatch((s) => s.switchSeat);
  const revision = useMatch((s) => s.decisionId);
  const locked = useMatch(
    (state) =>
      state.paused ||
      !!state.playback ||
      (state.busy &&
        state.game?.waitingFor === undefined &&
        !(state.game?.duel && state.game.decision && !state.sendAction)),
  );
  const events = useMatch((state) => state.events);
  const submit = useMatch((state) => state.submit);
  const error = useMatch((state) => state.error);
  const [pile, setPile] = useState<{ seat: Seat; name: string }>();
  const [pilesOpen, setPilesOpen] = useState(false);
  const [pendingSurrender, setPendingSurrender] = useState<typeof game>();
  const leaving = !!game && pendingSurrender === game;
  const details = useDetails();
  const [previewDetail, setPreviewDetail] = useState<Detail>();
  const detail = details.detail ?? previewDetail;
  const optionProps = { inspect: details.bind, onPreview: setPreviewDetail };
  function apPreview(action: string, cost: number) {
    return copy(t, "match.apPreview", {
      action,
      remaining: game.player.fighter.ap - cost,
    });
  }
  const interaction = useInteraction(
    game,
    autoSelectTarget,
    (action: Action) => {
      setPendingSurrender(undefined);
      details.clear();
      submit(action);
    },
    revision,
  );
  const {
    state,
    available,
    selectedSkill,
    visible,
    prompt,
    actions,
    surrender,
    selectable,
    picked,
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
  } = interaction;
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

  const distributing = hasPreview && state.kind === "distribution";
  const zones = visible.find((offer) => offer.previewZones)?.previewZones;
  let rows: { label: string; cards: typeof preview }[];
  if (hasPreview && !distributing) {
    if (zones?.length) {
      rows = zones.map(({ zone, owner, name, cards }) => ({
        label: zoneLabel(t, game.seat, zone, owner, name),
        cards: preview.filter((card) => cards.includes(card.id)),
      }));
    } else {
      rows = [{ label: copy(t, "action.preview"), cards: preview }];
    }
  } else {
    rows = [];
  }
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
  const nav = useNavigation(
    game,
    interaction,
    details,
    hand,
    rows,
    locked || help || pilesOpen || !!pile,
    revision ?? game,
    () => {
      if (game.editablePiles) setPilesOpen(true);
    },
    leaving,
    (value) => setPendingSurrender(value ? game : undefined),
    truce,
  );
  const { choose, skill: selectSkill, target: selectTarget } = nav;
  const knownHand = hand.filter(isKnownCard);
  const selectedCard = knownHand.find(({ id }) => id === cardPlay.card);
  const selectedKind = selectedCard?.kind;
  const responseCard = knownHand.find(({ id }) => id === response);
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
      (seat) => fighterAt(game.fighters, seat).generals?.shown ?? 3,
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
      order: nav.multi
        ? nav.selected.indexOf(seat) + 1 || undefined
        : undefined,
      selected: (choosingTarget
        ? cardPlay.selectedTargets
        : targetOffers.selected
      ).includes(seat),
      select: () => selectTarget(seat),
    };
  }
  const pileCards = pile && game.fighters[pile.seat]?.fighter.piles[pile.name];
  const renderConfirmation = () => {
    if (fixed) {
      return renderPrompt(fixed.label, offerTargets(fixed));
    }
    if (choosing) {
      return copy(t, "action.confirmSelection");
    }
    if (selectedSkill && !direct && !apOptions.length) {
      return copy(t, "skill.useSkill", {
        skill: entity(t, "skills", selectedSkill, "name"),
      });
    }
    return copy(t, "common.confirm");
  };
  const renderHeading = () => {
    if (responseCard) {
      return (
        <Trans
          i18nKey={
            game.decision?.kind === "guardPrompt" ||
            game.decision?.kind === "useTrickResponse"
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
      );
    }
    if (selectedSkill) {
      return copy(t, "skill.useSkill", {
        skill: entity(t, "skills", selectedSkill, "name"),
      });
    }
    if (activation && available.length > 1) {
      return copy(t, "skill.chooseSkill");
    }
    if (game.decision) {
      return renderPrompt(
        game.decision,
        game.rescueTarget === undefined ? undefined : [game.rescueTarget],
      );
    }
    return copy(t, phase.heading);
  };
  const renderControls = () => {
    if (nav.ending) {
      return (
        <S.Controls data-guide="controls">
          <h2>{copy(t, "control.end")}</h2>
          <S.Actions>
            <Button
              type="button"
              onClick={() => {
                nav.end(false);
                const finish = actions.find((o) => o.label.kind === "endPlay");
                if (finish) interaction.choose(finish);
              }}
            >
              {copy(t, "common.confirm")}{" "}
              {nav.showHint("accept") && <KeyHint command="accept" />}
            </Button>
            <button type="button" onClick={() => nav.end(false)}>
              {copy(t, "common.cancel")}{" "}
              {nav.showHint("back") && <KeyHint command="back" />}
            </button>
          </S.Actions>
        </S.Controls>
      );
    }
    if (game.result || distributing) {
      return null;
    }
    if (game.waitingFor !== undefined) {
      return (
        <S.Controls data-guide="controls">
          <h2 aria-live="polite">
            {copy(t, "match.waitingForSeat", { seat: game.waitingFor + 1 })}
          </h2>
          {perspectives && (
            <S.Actions>
              {perspectives.seats.map((seat) => (
                <Button
                  key={seat}
                  type="button"
                  aria-pressed={seat === game.seat}
                  disabled={seat === game.seat}
                  onClick={() => switchSeat(seat)}
                >
                  {copy(t, "match.viewSeat", { seat: seat + 1 })}
                </Button>
              ))}
            </S.Actions>
          )}
          {lastEvent && (
            <p>
              <EventMessage event={lastEvent} />
            </p>
          )}
          {error && <p role="alert">{formatMessage(t, error)}</p>}
        </S.Controls>
      );
    }
    if (choosingTarget) {
      return (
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
            {nav.multi && (
              <span>
                {copy(t, "action.selectedTargets", {
                  count: nav.selected.length,
                })}
              </span>
            )}
            {cardPlay.cost !== undefined &&
              selectedKind &&
              cards[selectedKind]?.template.类型 !== "装备牌" && (
                <span aria-live="polite">
                  {copy(t, "match.apCost", { cost: cardPlay.cost })}
                </span>
              )}
            <Button
              type="button"
              variant={cardPlay.ready ? "primary" : undefined}
              disabled={!cardPlay.ready}
              onClick={cardPlay.confirm}
            >
              {copy(t, "action.useSelectedCard")}{" "}
              {nav.showHint("accept") && <KeyHint command="accept" />}
            </Button>
            <button type="button" onClick={cardPlay.cancel}>
              {copy(t, "action.cancel")}
            </button>
          </S.Actions>
          <CommandHints items={nav.tips} />
          {error && <p role="alert">{formatMessage(t, error)}</p>}
        </S.Controls>
      );
    }
    return (
      <S.Controls
        inert={help}
        data-guide="controls"
        data-card-preview={hasPreview || undefined}
        aria-label={hasPreview ? copy(t, "action.preview") : undefined}
      >
        <h2 aria-live="polite">{renderHeading()}</h2>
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
        {activation && !selectedSkill && <p>{copy(t, "skill.selectSkill")}</p>}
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
            {rows.map(({ label, cards }, i) => (
              <S.PreviewZone key={label} aria-label={label}>
                <strong>
                  {copy(t, "action.previewZone", {
                    label,
                    count: cards.length,
                  })}
                </strong>
                <CardRow
                  cards={cards}
                  cursor={nav.at(`row${i}`) ? nav.cursor : undefined}
                  onDrag={details.clear}
                  onBrowse={(id) => {
                    if (selectable?.selection?.cards.includes(id))
                      nav.selectCard(id, `row${i}`);
                  }}
                  render={(card) => (
                    <CardButton
                      card={card}
                      enabled={
                        selectable?.selection?.cards.includes(card.id) ?? false
                      }
                      index={orderedSelection ? picked.indexOf(card.id) : -1}
                      selected={picked.includes(card.id)}
                      showDetails={details.bind}
                      onClick={() => {
                        nav.selectCard(card.id, `row${i}`);
                      }}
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
                data-cursor={nav.at("skill", skill)}
                type="button"
                onClick={() => selectSkill(skill)}
              >
                {entity(t, "skills", skill, "name")}
              </Button>
            ))}
          {selectedSkill &&
            apOptions.map((count) => (
              <OptionButton
                {...optionProps}
                preview={apPreview(
                  copy(t, "match.apCost", { cost: count }),
                  count,
                )}
                type="button"
                key={count}
                cursor={nav.at("ap", count)}
                aria-pressed={selectedAp === count}
                variant={selectedAp === count ? "primary" : undefined}
                onClick={() => {
                  details.clear();
                  nav.point("ap", count);
                  selectAp(count);
                }}
              >
                {formatMessage(t, {
                  kind: "skillApOption",
                  skill: selectedSkill,
                  count,
                })}
              </OptionButton>
            ))}
          {choices.map((offer) => {
            const as =
              offer.action.kind === "skill" ? offer.action.当作 : undefined;
            return (
              <OptionButton
                {...optionProps}
                preview={
                  as
                    ? entity(t, "cards", as, "description")
                    : formatMessage(t, offer.label)
                }
                key={offer.key}
                cursor={nav.at("choice", offer.key)}
                type="button"
                aria-pressed={
                  confirmation.kind === "ready" && confirmation.offer === offer
                }
                onClick={() => {
                  details.clear();
                  nav.point("choice", offer.key);
                  selectChoice(offer.key);
                }}
              >
                {as
                  ? copy(t, "skill.conversion", {
                      card: entity(t, "cards", as, "name"),
                    })
                  : renderPrompt(offer.label, offerTargets(offer))}
              </OptionButton>
            );
          })}
          {(direct || selectedSkill || fixed) && (
            <Button
              type="button"
              disabled={confirmation.kind !== "ready"}
              variant={confirmation.kind === "ready" ? "primary" : undefined}
              onClick={confirm}
            >
              {renderConfirmation()}{" "}
              {nav.showHint("accept") && <KeyHint command="accept" />}
            </Button>
          )}
          {actions
            .filter((offer) => offer.action.kind !== "play" && offer !== truce)
            .map((offer) => {
              const targetMatch = targetOffers.matches(offer);
              if (!targetMatch) return null;
              const renderOffer = () => {
                if (offer.label.kind === "targetOption") {
                  return copy(t, "action.confirmTarget");
                }
                if (offerTargets(offer)?.length) {
                  return copy(t, "action.useSelectedCard");
                }
                if (offer.label.kind === "skill") {
                  return copy(t, "skill.useSkill", {
                    skill: entity(t, "skills", offer.label.skill, "name"),
                  });
                }
                return renderPrompt(offer.label, offerTargets(offer));
              };
              if (offer.label.kind === "draw") {
                const { count } = offer.label;
                const label = formatMessage(t, offer.label);
                return (
                  <Fragment key={offer.key}>
                    {count === 1 && <span>{copy(t, "match.drawCount")}</span>}
                    <OptionButton
                      {...optionProps}
                      draw
                      preview={apPreview(label, count)}
                      cursor={nav.at("action", offer.key)}
                      type="button"
                      aria-label={label}
                      onClick={() => choose(offer)}
                    >
                      {count}
                    </OptionButton>
                  </Fragment>
                );
              }
              return (
                <Button
                  type="button"
                  key={offer.key}
                  data-cursor={nav.at("action", offer.key)}
                  onClick={() => choose(offer)}
                >
                  {renderOffer()}{" "}
                  {offer.label.kind === "endPlay" && nav.showHint("end") && (
                    <KeyHint command="end" />
                  )}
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
        {nav.multi && (
          <span>
            {copy(t, "action.selectedTargets", {
              count: nav.selected.length,
            })}
          </span>
        )}
        {selectable &&
          picked.length > 0 &&
          !counts.includes(picked.length) &&
          confirmation.kind === "pending" && (
            <small>{copy(t, "control.adjust")}</small>
          )}
        <CommandHints items={nav.tips} />
        {error && <p role="alert">{formatMessage(t, error)}</p>}
      </S.Controls>
    );
  };
  const board = (
    <div
      style={{ display: "contents" }}
      inert={locked || pilesOpen || !!pileCards?.length}
      {...details.handlers}
    >
      <S.Arena inert={help || distributing || nav.ending}>
        {opponentSeats(game.fighters.length, game.seat).map(
          ({ position, seat }) => (
            <S.SeatSlot key={seat} style={position} data-seat={seat + 1}>
              <FighterPanel
                {...fighterAt(game.fighters, seat)}
                cursor={nav.at("seat", seat) || nav.at("public", seat)}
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
      </S.Arena>
      {renderControls()}
      {distributing && continuingSkill && (
        <Distribution
          inert={help || locked}
          key={revision ?? preview.map((card) => card.id).join("-")}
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
        browsing={nav.at("log")}
        counters={
          <S.MatchCounters
            inert={distributing}
            as={game.editablePiles ? "button" : "div"}
            aria-label={
              game.editablePiles ? copy(t, "pile.management") : undefined
            }
            onClick={game.editablePiles ? () => setPilesOpen(true) : undefined}
            data-guide="counters"
            data-cursor={nav.at("pile")}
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
      <S.Footer inert={help || distributing || nav.ending}>
        <S.Equipment
          aria-label={copy(t, "zone.equipment")}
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
                    data-cursor={nav.at("other", surrender.key)}
                    onClick={() => setPendingSurrender(game)}
                  >
                    {copy(t, "match.surrender")}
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
                    !hasPreview && orderedSelection
                      ? picked.indexOf(card.id)
                      : -1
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
              {game.player.skills.map((skill, i) => {
                const name = entity(t, "skills", skill, "name");
                const text = ruleDetails(t, skill, "skills");
                return (
                  <button
                    key={skill}
                    data-cursor={nav.at("skill", skill)}
                    type="button"
                    aria-disabled={!available.includes(skill)}
                    aria-pressed={(selectedSkill ?? continuingSkill) === skill}
                    {...details.bind(text)}
                    onClick={() => {
                      if (available.includes(skill)) selectSkill(skill);
                    }}
                  >
                    {name}{" "}
                    {available.includes(skill) &&
                      i < 3 &&
                      nav.showHint("first") && (
                        <KeyHint
                          command={
                            (["first", "second", "third"] as const)[i] ??
                            "third"
                          }
                        />
                      )}
                  </button>
                );
              })}
            </SkillShelf>
          </FighterPanel>
        </S.LocalFighter>
      </S.Footer>
      {!help && !locked && detail && <FloatingDetails detail={detail} />}
      {help && <Help close={closeHelp} />}
    </div>
  );
  return (
    <>
      {board}
      {pile && pileCards?.length ? (
        <CharacterPileDialog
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
