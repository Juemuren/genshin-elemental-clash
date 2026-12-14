import { useMemo, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useMatch } from "../../../application/match";
import { cards } from "../../../content/cards";
import type { Action, Seat } from "../../../engine/types";
import { Button } from "../../components/Button";
import { copy, entity, formatMessage } from "../../i18n";
import { phasePresentation } from "../../presentation/phases";
import { Broadcast } from "./Broadcast";
import { CardButton } from "./CardButton";
import { CardRow, rowWidth } from "./CardRow";
import { CharacterPileDialog } from "./CharacterPileDialog";
import { Distribution } from "./Distribution";
import { Effects } from "./Effects";
import { skillDetails } from "./EntityDetails";
import { EquipmentSlots } from "./EquipmentSlots";
import { FighterPanel } from "./FighterPanel";
import { FighterPiles } from "./FighterPiles";
import {
  offerTargets,
  useCardPlay,
  useOfferSelection,
  useOfferTargets,
  useResponseSelection,
  useSkillDraft,
} from "./hooks";
import { MatchInfo } from "./MatchInfo";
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
  const locked = useMatch((state) => state.paused || !!state.playback);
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
  const [selectedSkill, setSelectedSkill] = useState<string>();
  const details = useDetails();

  const offers = game?.offers ?? [];
  const activation = game?.activationSkill;
  const available = [
    ...new Set(
      offers.flatMap(({ action, activationSkill }) =>
        action.kind === "skill"
          ? [action.skill]
          : action.kind === "answer" &&
              action.option !== "pass" &&
              activationSkill
            ? [activationSkill]
            : [],
      ),
    ),
  ];
  const continuingSkill =
    !activation && game?.decision && "skill" in game.decision
      ? game.decision.skill
      : undefined;
  const visible = offers.filter(({ action, activationSkill }) => {
    if (action.kind === "surrender") return true;
    if (action.kind === "skill") return action.skill === selectedSkill;
    if (activation && action.kind === "answer")
      return selectedSkill
        ? activationSkill === selectedSkill && action.option !== "pass"
        : action.option === "pass";
    return !selectedSkill;
  });
  const prompt =
    visible.find((offer) => offer.prompt)?.prompt ?? game?.decision;
  const preview =
    visible.find((offer) => offer.preview)?.preview ??
    (activation && !selectedSkill ? [] : (game?.preview ?? []));
  const hasPreview = preview.length > 0;
  const direct = useResponseSelection(visible, prompt?.kind);
  const response = direct.choosing ? undefined : direct.picked[0];
  const actionable = direct.active ? direct.ready : visible;
  const variants = actionable.filter(
    (offer) => offer.action.kind !== "surrender",
  );
  const drafting =
    !!selectedSkill &&
    variants.length > 0 &&
    variants.every(
      ({ label }) =>
        label.kind === "skill" ||
        label.kind === "skillTargetOption" ||
        label.kind === "skillCardCount" ||
        label.kind === "skillApOption",
    );
  const draft = useSkillDraft(drafting ? variants : [], autoSelectTarget);
  const ordinaryTargets = useOfferTargets(actionable, autoSelectTarget);
  const targetOffers = drafting ? draft.targets : ordinaryTargets;
  function submitAction(action: Action) {
    setPendingSurrender(undefined);
    draft.clear();
    ordinaryTargets.clear();
    setSelectedSkill(undefined);
    direct.clear();
    details.clear();
    submit(action);
  }
  const selection = useOfferSelection(direct.remaining, submitAction);
  const { actions, surrender, mandatory, choose, clear } = selection;
  const { selectable, picked, toggle } = drafting
    ? draft
    : direct.active
      ? direct
      : selection;
  const truce = actions.find(
    ({ action }) => action.kind === "mode" && action.option === "offerTruce",
  );
  const cardPlay = useCardPlay(actions, submitAction, autoSelectTarget);
  function selectSkill(skill?: string) {
    draft.clear();
    ordinaryTargets.clear();
    cardPlay.cancel();
    direct.clear();
    clear();
    setSelectedSkill(skill === selectedSkill ? undefined : skill);
  }
  const confirmations = direct.ready.filter(targetOffers.matches);
  if (!game) return null;

  const distributing =
    hasPreview && actions.some((o) => o.selection?.distribution);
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
  const selectedKind = hand.find(({ id }) => id === cardPlay.card)?.kind;
  const phase = phasePresentation[game.phase];
  const lastMessage = events.at(-1)?.message;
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
      select: () => {
        if (choosingTarget) cardPlay.selectTarget(seat);
        else {
          if (!drafting) clear();
          targetOffers.select(seat);
        }
      },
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
        <S.MatchCounters
          as={game.editablePiles ? "button" : "div"}
          aria-label={
            game.editablePiles ? copy(t, "pile.management") : undefined
          }
          onClick={game.editablePiles ? () => setPilesOpen(true) : undefined}
          data-guide="counters"
        >
          <span>{copy(t, "match.round", { round: game.round })}</span>
          <span data-zone="deck">
            <Trans i18nKey="ui.match.deck" values={{ count: game.deckCount }} />
          </span>
          <span data-zone="discard">
            <Trans
              i18nKey="ui.match.discard"
              values={{ count: game.discardCount }}
            />
          </span>
        </S.MatchCounters>
        {opponentSeats(game.fighters.length, game.seat).map(
          ({ position, seat }) => (
            <S.SeatSlot
              key={seat}
              style={position}
              data-seat={seat + 1}
              data-right-edge={position.left === "89%"}
            >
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
              {lastMessage?.kind === "finished" && (
                <p>{formatMessage(t, lastMessage.reason)}</p>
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
          {lastMessage && <p>{formatMessage(t, lastMessage)}</p>}
          {error && <p role="alert">{formatMessage(t, error)}</p>}
        </S.Controls>
      ) : choosingTarget ? (
        <S.Controls data-guide="controls" inert={help}>
          <h2 aria-live="polite">
            {cardPlay.ready
              ? copy(t, "action.confirmCardUse")
              : copy(t, "action.chooseNamedCardTarget", {
                  card: entity(t, "cards", selectedKind ?? "", "name"),
                })}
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
            {response !== undefined
              ? copy(
                  t,
                  game.decision?.kind === "guardPrompt" ||
                    game.decision?.kind === "useTrickResponse"
                    ? "action.confirmUseResponse"
                    : "action.confirmCardResponse",
                  {
                    card: entity(
                      t,
                      "cards",
                      hand.find(({ id }) => id === response)?.kind ?? "",
                      "name",
                    ),
                  },
                )
              : selectedSkill
                ? copy(t, "skill.useSkill", {
                    skill: entity(t, "skills", selectedSkill, "name"),
                  })
                : activation && available.length > 1
                  ? copy(t, "skill.chooseSkill")
                  : game.decision
                    ? formatMessage(t, game.decision)
                    : copy(t, phase.heading)}
          </h2>
          {game.responseContext && (
            <p>{formatMessage(t, game.responseContext)}</p>
          )}
          {selectedSkill && (prompt || (drafting && selectable)) && (
            <p>
              {!prompt || prompt.kind === "skill"
                ? entity(t, "skills", selectedSkill, "description")
                : formatMessage(t, prompt)}
            </p>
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
              {copy(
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
            {drafting &&
              draft.apOptions.map((count) => (
                <Button
                  type="button"
                  key={count}
                  aria-pressed={draft.selectedAp === count}
                  variant={draft.selectedAp === count ? "primary" : undefined}
                  onClick={() => draft.selectAp(count)}
                >
                  {formatMessage(t, {
                    kind: "skillApOption",
                    skill: selectedSkill,
                    count,
                  })}
                </Button>
              ))}
            {direct.active &&
              (confirmations.length ? confirmations : [undefined]).map(
                (offer) => (
                  <Button
                    type="button"
                    key={offer?.key ?? "pending"}
                    disabled={!offer}
                    variant={offer ? "primary" : undefined}
                    onClick={() => {
                      if (!offer) return;
                      const action = offer.action;
                      submitAction(
                        offer.selection && "cards" in action
                          ? { ...action, cards: picked }
                          : action,
                      );
                    }}
                  >
                    {direct.choosing
                      ? copy(t, "action.confirmSelection")
                      : offer &&
                          (offer.label.kind === "card" ||
                            offer.label.kind === "playCard") &&
                          offer.label.face.kind !==
                            hand.find((c) => c.id === response)?.kind
                        ? copy(t, "action.confirm", {
                            action: copy(t, "skill.conversion", {
                              card: entity(
                                t,
                                "cards",
                                offer.label.face.kind,
                                "name",
                              ),
                            }),
                          })
                        : copy(t, "skill.confirmSkill")}
                  </Button>
                ),
              )}
            {drafting &&
              draft.apOptions.length > 0 &&
              !draft.choices.length && (
                <Button type="button" disabled>
                  {copy(t, "skill.confirmSkill")}
                </Button>
              )}
            {drafting
              ? draft.choices.map(({ offer, ready, ap, as }) => {
                  const action = offer.action;
                  const labels = [
                    as &&
                      copy(t, "skill.conversion", {
                        card: entity(t, "cards", as, "name"),
                      }),
                    draft.choices.length > 1 &&
                      offer.selection &&
                      copy(t, "skill.cards", { count: offer.selection.count }),
                  ].filter(Boolean);
                  return (
                    <Button
                      type="button"
                      key={offer.key}
                      variant={ready ? "primary" : undefined}
                      disabled={!ready}
                      onClick={() => {
                        if (ready && "cards" in action)
                          submitAction({ ...action, cards: picked });
                      }}
                    >
                      {labels.length
                        ? copy(t, "action.confirm", {
                            action: labels.join(" · "),
                          })
                        : ap !== undefined
                          ? copy(t, "skill.confirmSkill")
                          : copy(t, "skill.useSkill", {
                              skill: entity(t, "skills", selectedSkill, "name"),
                            })}
                    </Button>
                  );
                })
              : actions
                  .filter(
                    (offer) => offer.action.kind !== "play" && offer !== truce,
                  )
                  .map((offer) => {
                    const active = selection.selectable?.key === offer.key;
                    const targetMatch = targetOffers.matches(offer);
                    if (!targetMatch) return null;
                    return (
                      <Button
                        type="button"
                        key={offer.key}
                        variant={
                          active && picked.length === offer.selection?.count
                            ? "primary"
                            : undefined
                        }
                        disabled={
                          !targetMatch ||
                          (active &&
                            picked.length !== offer.selection?.count &&
                            Boolean(offer.selection))
                        }
                        onClick={() => choose(offer)}
                      >
                        {active &&
                        !mandatory &&
                        offer.label.kind !== "confirmCardSelection" &&
                        offer.label.kind !== "confirmOrder"
                          ? copy(t, "action.confirm", {
                              action: formatMessage(t, offer.label),
                            })
                          : offer.label.kind === "targetOption"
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
                                : formatMessage(t, offer.label)}
                      </Button>
                    );
                  })}
            {(selectedSkill || (selectable && !mandatory)) && (
              <button type="button" onClick={() => selectSkill()}>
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
              zone="judgment"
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
                      if (direct.active) targetOffers.clear();
                      toggle(card.id);
                    } else if (play?.action.kind === "play") {
                      targetOffers.clear();
                      direct.clear();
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
                const text = skillDetails(t, skill);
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
