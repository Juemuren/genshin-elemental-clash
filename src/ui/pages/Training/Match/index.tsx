import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMatch } from "../../../../application/match";
import type { Action, Seat } from "../../../../engine/types";
import { Button } from "../../../components/Button";
import { copy, entity, formatMessage } from "../../../i18n";
import { phasePresentation } from "../../../presentation/phases";
import { Broadcast } from "./Broadcast";
import { CardButton } from "./CardButton";
import { EquipmentSlots } from "./EquipmentSlots";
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
import { FloatingDetails, Help } from "./Overlays";
import { type Detail, detailEvents } from "./overlay-position";
import { opponentSeats } from "./seats";
import * as S from "./styles";

export function MatchScreen({
  help,
  closeHelp,
}: {
  help: boolean;
  closeHelp: () => void;
}) {
  const { t } = useTranslation();
  const game = useMatch((state) => state.game);
  const events = useMatch((state) => state.events);
  const submit = useMatch((state) => state.submit);
  const error = useMatch((state) => state.error);
  const [leaving, setLeaving] = useState(false);
  const [selectedSkill, setSelectedSkill] = useState<string>();
  const [inspecting, setInspecting] = useState(false);
  const [hover, setHover] = useState<Detail>();
  const [details, setDetails] = useState<Detail>();
  const [response, setResponse] = useState<number>();
  function showDetails(text?: string, anchor?: HTMLElement, pinned = false) {
    const detail = text && anchor ? { text, anchor, pinned } : undefined;
    if (pinned) setDetails(detail);
    else setHover(detail);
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
  const truce = actions.find(
    ({ action }) => action.kind === "mode" && action.option === "offerTruce",
  );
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
  const detail = details ?? hover;
  return (
    <S.Board>
      <S.Arena inert={help}>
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
                seat={seat}
                phase={
                  game.turn === seat && !game.result ? game.phase : undefined
                }
                showSeat={game.mode !== "训练模式"}
                target={targetControl(seat)}
                dimmed={targeting && !targetSeats.includes(seat)}
                inspect={showDetails}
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
                    offer !== truce &&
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
      </S.Arena>
      <MatchInfo game={game} events={events} inert={help} />
      <S.Footer key={game.seat} inert={help}>
        <S.Equipment
          aria-label={copy(t, "equipmentZone")}
          data-guide="equipment"
        >
          {(surrender || truce) && !game.result && (
            <S.Surrender>
              {surrender &&
                (leaving ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setLeaving(false);
                        choose(surrender);
                      }}
                    >
                      {copy(t, "confirmSurrender")}
                    </button>
                    <button type="button" onClick={() => setLeaving(false)}>
                      {copy(t, "cancel")}
                    </button>
                  </>
                ) : (
                  <button type="button" onClick={() => setLeaving(true)}>
                    {copy(t, "surrender")}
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
            inspect={showDetails}
          />
        </S.Equipment>
        <S.HandArea aria-label={handTitle} data-guide="hand">
          <S.Judgments data-guide="judge" aria-label={copy(t, "judgmentZone")}>
            {hasPreview && <strong>{handTitle}</strong>}
            <FighterPiles
              piles={game.player.fighter.piles}
              zone="judgment"
              inspect={showDetails}
            />
          </S.Judgments>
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
        </S.HandArea>
        <S.LocalFighter>
          <FighterPanel
            {...game.player}
            seat={game.seat}
            phase={
              game.turn === game.seat && !game.result ? game.phase : undefined
            }
            focused
            showSeat={game.mode !== "训练模式"}
            target={targetControl(game.seat)}
            dimmed={targeting && !targetSeats.includes(game.seat)}
            inspect={showDetails}
          />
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
                  {...detailEvents(text, showDetails)}
                  onClick={(event) => {
                    if (inspecting)
                      showDetails(text, event.currentTarget, true);
                    else if (available.includes(skill)) selectSkill(skill);
                  }}
                >
                  {name}
                </button>
              );
            })}
          </S.Skills>
        </S.LocalFighter>
      </S.Footer>
      {!help && detail && (
        <FloatingDetails detail={detail} close={() => setDetails(undefined)} />
      )}
      {help && (
        <Help
          close={closeHelp}
          inspecting={inspecting}
          inspect={() => {
            setInspecting(!inspecting);
            setDetails(undefined);
            setHover(undefined);
            closeHelp();
          }}
        />
      )}
    </S.Board>
  );
}
