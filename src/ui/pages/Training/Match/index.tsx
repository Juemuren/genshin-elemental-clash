import { useEffect, useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useMatch } from "../../../../application/match";
import { cost } from "../../../../content/training";
import type { Seat } from "../../../../engine/types";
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
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, []);

  const {
    actions,
    surrender,
    selectable,
    picked,
    mandatory,
    choose,
    clear,
    toggle,
  } = useOfferSelection(game?.offers ?? [], submit);
  const cardPlay = useCardPlay(actions, submit);
  if (!game) return null;
  const hasPreview = game.preview.length > 0;
  const hand = hasPreview ? game.preview : game.player.hand;
  const handTitle = copy(t, hasPreview ? "preview" : "hand");
  const phase = phasePresentation[game.phase];
  const lastMessage = events.at(-1)?.message;
  const choosingTarget = cardPlay.card !== undefined;
  function targetControl(seat: Seat) {
    if (!cardPlay.targets.includes(seat)) return undefined;
    return {
      selected: cardPlay.target === seat,
      select: () => cardPlay.selectTarget(seat),
    };
  }
  return (
    <S.Board {...enterScene}>
      <S.Arena>
        <S.ArenaHeader>
          <div>
            <h1>{copy(t, "training")}</h1>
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
          <FighterPanel
            fighter={game.player}
            handCount={game.player.hand.length}
            target={targetControl(0)}
          />
          <FighterPanel
            fighter={game.dummy}
            handCount={game.dummy.handCount}
            target={targetControl(1)}
          />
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
              {copy(
                t,
                cardPlay.target === undefined
                  ? "chooseCardTarget"
                  : "confirmCardUse",
              )}
            </h2>
            <S.Actions>
              <Button
                type="button"
                variant="primary"
                disabled={cardPlay.target === undefined}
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
              {game.decision
                ? formatMessage(t, game.decision)
                : copy(t, phase.heading)}
            </h2>
            {phase.help && !game.decision && <p>{copy(t, phase.help)}</p>}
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
                        : formatMessage(t, offer.label)}
                    </Button>
                  );
                })}
              {selectable && !mandatory && (
                <button type="button" onClick={clear}>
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
                  price={cost(game.player, card)}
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
          <SkillList character={game.player.character} />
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
