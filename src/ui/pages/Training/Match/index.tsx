import { useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useMatch } from "../../../../application/match";
import type { Action, Seat } from "../../../../engine/types";
import { Button } from "../../../components/Button";
import { copy, entity, formatMessage } from "../../../i18n";
import { phasePresentation } from "../../../presentation/phases";
import { Broadcast } from "./Broadcast";
import { CardButton } from "./CardButton";
import { FighterPanel } from "./FighterPanel";
import { FighterPiles } from "./FighterPiles";
import { Hand } from "./Hand";
import {
  offerTargets,
  useCardPlay,
  useOfferSelection,
  useOfferTargets,
} from "./hooks";
import { MatchInfo } from "./MatchInfo";
import { opponentSeats } from "./seats";
import * as S from "./styles";

export function MatchScreen() {
  const { t } = useTranslation();
  const game = useMatch((state) => state.game);
  const events = useMatch((state) => state.events);
  const submit = useMatch((state) => state.submit);
  const leave = useMatch((state) => state.leave);
  const error = useMatch((state) => state.error);
  const [leaving, setLeaving] = useState(false);
  const [selectedSkill, setSelectedSkill] = useState<string>();
  const [inspecting, setInspecting] = useState(false);
  const [hover, setHover] = useState<string>();
  const [details, setDetails] = useState<string>();
  const [response, setResponse] = useState<number>();
  function showDetails(text?: string, pinned = false) {
    if (pinned) setDetails(text);
    else setHover(text);
  }

  const offers = game?.offers ?? [];
  const activation = game?.activationSkill;
  const available = activation
    ? [activation]
    : offers.flatMap(({ action }) =>
        action.kind === "skill" ? [action.skill] : [],
      );
  const continuingSkill =
    !activation && game?.decision && "skill" in game.decision
      ? game.decision.skill
      : undefined;
  const visible = offers.filter(({ action }) => {
    if (action.kind === "surrender") return true;
    if (action.kind === "skill") return action.skill === selectedSkill;
    if (activation && action.kind === "answer")
      return action.option === "pass" || activation === selectedSkill;
    return !selectedSkill;
  });
  const actionable = visible.filter((offer) =>
    response === undefined
      ? offer.responseCard === undefined ||
        Boolean(offer.selection) ||
        Boolean(game?.preview.length)
      : offer.responseCard === response,
  );
  const targetOffers = useOfferTargets(actionable);
  function submitAction(action: Action) {
    targetOffers.clear();
    setSelectedSkill(undefined);
    setResponse(undefined);
    setHover(undefined);
    setDetails(undefined);
    submit(action);
  }
  const {
    actions,
    surrender,
    selectable,
    picked,
    mandatory,
    choose,
    clear,
    toggle,
  } = useOfferSelection(visible, submitAction);
  const cardPlay = useCardPlay(actions, submitAction);
  function selectSkill(skill?: string) {
    targetOffers.clear();
    cardPlay.cancel();
    setResponse(undefined);
    clear();
    setSelectedSkill(skill === selectedSkill ? undefined : skill);
  }
  if (!game) return null;
  const hasPreview = game.preview.length > 0;
  const hand = hasPreview
    ? game.preview
    : [
        ...game.player.hand,
        ...Object.values(game.player.fighter.piles)
          .flat()
          .filter((card) => selectable?.selection?.cards.includes(card.id)),
      ];
  const handTitle = copy(t, hasPreview ? "preview" : "hand");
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
          clear();
          targetOffers.select(seat);
        }
      },
    };
  }
  return (
    <S.Board>
      <S.ArenaHeader>
        <h1>{game.mode}</h1>
        <p>
          {copy(t, "round", {
            round: game.round,
            stage: game.result
              ? copy(t, "finished")
              : copy(t, "stage", {
                  phase: entity(t, "phases", game.phase),
                }),
          })}
        </p>
        <S.Pile>
          <span>
            <Trans i18nKey="ui.deck" values={{ count: game.deckCount }} />
          </span>
          <span>
            <Trans i18nKey="ui.discard" values={{ count: game.discardCount }} />
          </span>
        </S.Pile>
        <button
          type="button"
          aria-pressed={inspecting}
          onClick={() => {
            setInspecting(!inspecting);
            setDetails(undefined);
            setHover(undefined);
          }}
        >
          {copy(t, "inspect")}
        </button>
      </S.ArenaHeader>
      <S.Arena>
        {opponentSeats(game.fighters.length, game.seat).map(
          ({ position, seat }) => (
            <S.SeatSlot key={seat} style={position} data-seat={seat + 1}>
              <FighterPanel
                {...game.fighters[seat]}
                seat={seat}
                active={game.turn === seat && !game.result}
                showSeat={game.mode !== "训练模式"}
                target={targetControl(seat)}
                dimmed={targeting && !targetSeats.includes(seat)}
                inspect={(text) => showDetails(text, true)}
              />
            </S.SeatSlot>
          ),
        )}
        <S.Center>
          {game.result ? (
            <S.Result role="status">
              <h2>{entity(t, "results", game.result)}</h2>
              {lastMessage?.kind === "finished" && (
                <p>{formatMessage(t, lastMessage.reason)}</p>
              )}
              <Button type="button" variant="primary" onClick={leave}>
                {copy(t, "back")}
              </Button>
            </S.Result>
          ) : (
            <Broadcast events={events} />
          )}
        </S.Center>
        {game.result ? null : choosingTarget ? (
          <S.Controls>
            <h2 aria-live="polite">
              {cardPlay.ready
                ? copy(t, "confirmCardUse")
                : copy(t, "chooseNamedCardTarget", {
                    card: entity(
                      t,
                      "cards",
                      hand.find(({ id }) => id === cardPlay.card)?.kind ?? "",
                      "name",
                    ),
                  })}
            </h2>
            <S.Actions>
              {cardPlay.costs.length > 0 && (
                <label>
                  AP
                  <select
                    value={cardPlay.cost}
                    onChange={(event) =>
                      cardPlay.selectCost(Number(event.target.value))
                    }
                  >
                    {cardPlay.costs.map((cost) => (
                      <option key={cost} value={cost}>
                        {cost}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <Button
                type="button"
                variant="primary"
                disabled={!cardPlay.ready}
                onClick={cardPlay.confirm}
              >
                {copy(t, "useSelectedCard")}
              </Button>
              <button type="button" onClick={cardPlay.cancel}>
                {copy(t, "cancel")}
              </button>
            </S.Actions>
            {error && <p role="alert">{formatMessage(t, error)}</p>}
          </S.Controls>
        ) : (
          <S.Controls>
            <h2 aria-live="polite">
              {response !== undefined
                ? copy(t, "confirmCardResponse", {
                    card: entity(
                      t,
                      "cards",
                      hand.find(({ id }) => id === response)?.kind ?? "",
                      "name",
                    ),
                  })
                : selectedSkill
                  ? copy(t, "useSkill", {
                      skill: entity(t, "skills", selectedSkill, "name"),
                    })
                  : game.decision
                    ? formatMessage(t, game.decision)
                    : copy(t, phase.heading)}
            </h2>
            {selectedSkill && game.decision && (
              <p>{formatMessage(t, game.decision)}</p>
            )}
            {activation && !selectedSkill && (
              <p>
                {copy(t, "selectSkill", {
                  skill: entity(t, "skills", activation, "name"),
                })}
              </p>
            )}
            {phase.help && !game.decision && !selectedSkill && (
              <p>{copy(t, phase.help)}</p>
            )}
            {targetOffers.seats.length > 0 && <p>{copy(t, "pickSeat")}</p>}
            {selectable?.selection && (
              <p>
                {copy(t, hasPreview ? "orderedSelection" : "selected", {
                  count: picked.length,
                  total: selectable.selection.count,
                })}
              </p>
            )}
            <S.Actions>
              {actions
                .filter(
                  (offer) =>
                    offer.action.kind !== "play" &&
                    (response === undefined
                      ? offer.responseCard === undefined ||
                        Boolean(offer.selection) ||
                        hasPreview
                      : offer.responseCard === response),
                )
                .map((offer) => {
                  const active = selectable?.key === offer.key;
                  const targetMatch = targetOffers.matches(offer);
                  if (!targetMatch) return null;
                  return (
                    <Button
                      type="button"
                      key={offer.key}
                      variant={active ? "primary" : undefined}
                      disabled={
                        !targetMatch ||
                        (active &&
                          picked.length !== offer.selection?.count &&
                          Boolean(offer.selection))
                      }
                      onClick={() => choose(offer)}
                    >
                      {active && !mandatory
                        ? copy(t, "confirm", {
                            action: formatMessage(t, offer.label),
                          })
                        : offerTargets(offer)?.length && targetMatch
                          ? copy(t, "useSelectedCard")
                          : offer.label.kind === "skill"
                            ? copy(t, "useSkill", {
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
              {(response !== undefined ||
                selectedSkill ||
                (selectable && !mandatory)) && (
                <button type="button" onClick={() => selectSkill()}>
                  {copy(t, "cancel")}
                </button>
              )}
            </S.Actions>
            {error && <p role="alert">{formatMessage(t, error)}</p>}
          </S.Controls>
        )}
        {(details || hover || inspecting) && (
          <S.Inspector data-pinned={Boolean(details)}>
            <p>{details ?? hover ?? copy(t, "inspectHelp")}</p>
            {details && (
              <button type="button" onClick={() => setDetails(undefined)}>
                {copy(t, "closeDetails")}
              </button>
            )}
          </S.Inspector>
        )}
      </S.Arena>
      <MatchInfo game={game} events={events}>
        {!game.result &&
          (leaving ? (
            <S.LeaveConfirm>
              <p>{copy(t, "leaveWarning")}</p>
              <S.Actions>
                <button
                  type="button"
                  onClick={() => {
                    setLeaving(false);
                    if (surrender) choose(surrender);
                    else leave();
                  }}
                >
                  {copy(t, surrender ? "confirmSurrender" : "confirmLeave")}
                </button>
                <button type="button" onClick={() => setLeaving(false)}>
                  {copy(t, "continue")}
                </button>
              </S.Actions>
            </S.LeaveConfirm>
          ) : (
            <S.Leave type="button" onClick={() => setLeaving(true)}>
              {copy(t, surrender ? "surrender" : "back")}
            </S.Leave>
          ))}
      </MatchInfo>
      <S.Footer key={game.seat}>
        <S.Equipment aria-label={copy(t, "equipmentZone")}>
          <h2>{copy(t, "equipmentZone")}</h2>
          <FighterPiles
            piles={game.player.fighter.piles}
            zone="equipment"
            inspect={(text) => showDetails(text, true)}
          />
        </S.Equipment>
        <section aria-label={handTitle}>
          <S.Zone>
            <S.HandHeading>{handTitle}</S.HandHeading>
            <FighterPiles
              piles={game.player.fighter.piles}
              zone="judgment"
              inspect={(text) => showDetails(text, true)}
            />
          </S.Zone>
          {hand.length === 0 && <p>{copy(t, "emptyHand")}</p>}
          <Hand
            cards={hand}
            reorder={!hasPreview && !inspecting}
            render={(card) => {
              const play = actions.find(
                (offer) =>
                  (offer.action.kind === "play" &&
                    offer.action.card === card.id) ||
                  (offer.responseCard === card.id &&
                    !offer.selection &&
                    !hasPreview),
              );
              const enabled = selectable
                ? (selectable.selection?.cards.includes(card.id) ?? false)
                : Boolean(play);
              return (
                <CardButton
                  key={card.id}
                  card={card}
                  price={card.kind ? game.cost(card) : undefined}
                  enabled={enabled}
                  index={picked.indexOf(card.id)}
                  selected={cardPlay.card === card.id || response === card.id}
                  inspect={inspecting}
                  showDetails={showDetails}
                  onClick={() => {
                    if (selectable) toggle(card.id);
                    else if (play?.action.kind === "play") {
                      targetOffers.clear();
                      setResponse(undefined);
                      cardPlay.selectCard(card.id);
                    } else if (play) {
                      targetOffers.clear();
                      cardPlay.cancel();
                      setResponse(response === card.id ? undefined : card.id);
                    }
                  }}
                />
              );
            }}
          />
        </section>
        <FighterPanel
          {...game.player}
          seat={game.seat}
          active={game.turn === game.seat && !game.result}
          showSeat={game.mode !== "训练模式"}
          target={targetControl(game.seat)}
          dimmed={targeting && !targetSeats.includes(game.seat)}
          inspect={(text) => showDetails(text, true)}
        >
          <S.Skills aria-label={copy(t, "skills")}>
            {game.player.skills.map((skill) => {
              const name = entity(t, "skills", skill, "name");
              const text = `${name}
${entity(t, "skills", skill, "description")}`;
              return (
                <button
                  key={skill}
                  type="button"
                  aria-disabled={!inspecting && !available.includes(skill)}
                  aria-pressed={(selectedSkill ?? continuingSkill) === skill}
                  onPointerEnter={(event) => {
                    if (event.pointerType === "mouse") showDetails(text);
                  }}
                  onPointerLeave={() => showDetails()}
                  onFocus={(event) => {
                    if (event.currentTarget.matches(":focus-visible"))
                      showDetails(text);
                  }}
                  onBlur={() => showDetails()}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    showDetails(text, true);
                  }}
                  onClick={() => {
                    if (inspecting) showDetails(text, true);
                    else if (available.includes(skill)) selectSkill(skill);
                  }}
                >
                  {name}
                </button>
              );
            })}
          </S.Skills>
        </FighterPanel>
      </S.Footer>
    </S.Board>
  );
}
