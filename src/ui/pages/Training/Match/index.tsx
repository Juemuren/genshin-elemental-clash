import { useEffect, useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useMatch } from "../../../../application/match";
import type { Action, Seat } from "../../../../engine/types";
import { Button } from "../../../components/Button";
import { SkillList } from "../../../components/SkillList";
import { copy, entity, formatMessage } from "../../../i18n";
import { phasePresentation } from "../../../presentation/phases";
import { enterScene } from "../../../presentation/scene-animation";
import { CardButton } from "./CardButton";
import { FighterPanel } from "./FighterPanel";
import { useCardPlay, useOfferSelection } from "./hooks";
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
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, []);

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
  function submitAction(action: Action) {
    setSelectedSkill(undefined);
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
    cardPlay.cancel();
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
  function targetControl(seat: Seat) {
    if (!cardPlay.targets.includes(seat)) return undefined;
    return {
      selected: cardPlay.selectedTargets.includes(seat),
      select: () => cardPlay.selectTarget(seat),
    };
  }
  return (
    <S.Board {...enterScene}>
      <S.Arena>
        <S.ArenaHeader>
          <div>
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
          </div>
          <S.Pile>
            <span>
              <Trans i18nKey="ui.deck" values={{ count: game.deckCount }} />
            </span>
            <span>
              <Trans
                i18nKey="ui.discard"
                values={{ count: game.discardCount }}
              />
            </span>
          </S.Pile>
        </S.ArenaHeader>
        <S.Fighters>
          {game.fighters.map((seat, index) => (
            <FighterPanel
              key={seat.fighter.instanceId ?? index}
              {...seat}
              seat={index}
              active={game.turn === index && !game.result}
              showSeat={game.mode !== "训练模式"}
              target={targetControl(index)}
            />
          ))}
        </S.Fighters>
        {game.result ? (
          <S.Controls role="status">
            <h2>{entity(t, "results", game.result)}</h2>
            {lastMessage?.kind === "finished" && (
              <p>{formatMessage(t, lastMessage.reason)}</p>
            )}
            <Button type="button" variant="primary" onClick={leave}>
              {copy(t, "back")}
            </Button>
          </S.Controls>
        ) : choosingTarget ? (
          <S.Controls>
            <h2 aria-live="polite">
              {copy(t, !cardPlay.ready ? "chooseCardTarget" : "confirmCardUse")}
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
              {selectedSkill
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
                .filter((offer) => offer.action.kind !== "play")
                .map((offer) => {
                  const active = selectable?.key === offer.key;
                  return (
                    <Button
                      type="button"
                      key={offer.key}
                      variant={active ? "primary" : undefined}
                      disabled={
                        active && picked.length !== offer.selection?.count
                      }
                      onClick={() => choose(offer)}
                    >
                      {active && !mandatory
                        ? copy(t, "confirm", {
                            action: formatMessage(t, offer.label),
                          })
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
              {(selectedSkill || (selectable && !mandatory)) && (
                <button type="button" onClick={() => selectSkill()}>
                  {copy(t, "cancel")}
                </button>
              )}
            </S.Actions>
            {error && <p role="alert">{formatMessage(t, error)}</p>}
          </S.Controls>
        )}
        <section aria-label={handTitle}>
          <S.HandHeading>{handTitle}</S.HandHeading>
          {hand.length === 0 && <p>{copy(t, "emptyHand")}</p>}
          <S.Hand>
            {hand.map((card) => {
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
                  selected={cardPlay.card === card.id}
                  onClick={() => {
                    if (selectable) toggle(card.id);
                    else if (play?.action.kind === "play")
                      cardPlay.selectCard(card.id);
                    else if (play) choose(play);
                  }}
                />
              );
            })}
          </S.Hand>
        </section>
      </S.Arena>
      <S.Sidebar>
        <S.SidebarPanel>
          <h2>{copy(t, "log")}</h2>
          <S.Log
            ref={log}
            role="log"
            aria-live="off"
            aria-label={copy(t, "log")}
          >
            {events.map((event) => (
              <div key={event.id}>{formatMessage(t, event.message)}</div>
            ))}
          </S.Log>
        </S.SidebarPanel>
        <S.SidebarPanel>
          <h2>{copy(t, "skills")}</h2>
          <SkillList
            character={game.player.character ?? ""}
            skills={game.player.skills}
            controls={{
              available,
              selected: selectedSkill ?? continuingSkill,
              select: selectSkill,
            }}
          />
        </S.SidebarPanel>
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
      </S.Sidebar>
    </S.Board>
  );
}
