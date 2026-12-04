import { useEffect, useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useMatch } from "../../../../application/match";
import { cost } from "../../../../content/training";
import type { Seat } from "../../../../engine/types";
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
      <section className="arena">
        <div className="arena-top">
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
          <div className="pile">
            <span>
              <Trans i18nKey="ui.deck" values={{ count: game.deckCount }} />
            </span>
            <span>
              <Trans
                i18nKey="ui.discard"
                values={{ count: game.discardCount }}
              />
            </span>
          </div>
        </div>
        <div className="fighters">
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
        </div>
        {game.result ? (
          <section className="panel outcome" role="status">
            <h2>{entity(t, "results", game.result)}</h2>
            {lastMessage?.kind === "finished" && (
              <p>{formatMessage(t, lastMessage.reason)}</p>
            )}
            <button type="button" className="primary" onClick={leave}>
              {copy(t, "back")}
            </button>
          </section>
        ) : choosingTarget ? (
          <section className="panel controls">
            <h2 aria-live="polite">
              {copy(
                t,
                cardPlay.target === undefined
                  ? "chooseCardTarget"
                  : "confirmCardUse",
              )}
            </h2>
            <div className="actions">
              <button
                type="button"
                className="primary"
                disabled={cardPlay.target === undefined}
                onClick={cardPlay.confirm}
              >
                {copy(t, "useSelectedCard")}
              </button>
              <button type="button" onClick={cardPlay.cancel}>
                {copy(t, "cancel")}
              </button>
            </div>
            {error && <p role="alert">{formatMessage(t, error)}</p>}
          </section>
        ) : (
          <section className="panel controls">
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
            <div className="actions">
              {actions
                .filter((offer) => offer.action.kind !== "play")
                .map((offer) => {
                  const active = selectable?.key === offer.key;
                  return (
                    <button
                      type="button"
                      key={offer.key}
                      className={active ? "primary" : ""}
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
                    </button>
                  );
                })}
              {selectable && !mandatory && (
                <button type="button" onClick={clear}>
                  {copy(t, "cancel")}
                </button>
              )}
            </div>
            {error && <p role="alert">{formatMessage(t, error)}</p>}
          </section>
        )}
        <section aria-label={handTitle}>
          <h2 className="hand-heading">{handTitle}</h2>
          {hand.length === 0 && (
            <p className="empty-hand">{copy(t, "emptyHand")}</p>
          )}
          <div className="hand">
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
          </div>
        </section>
      </section>
      <aside className="sidebar">
        <section className="panel log-panel">
          <h2>{copy(t, "log")}</h2>
          <div
            className="log"
            ref={log}
            role="log"
            aria-live="off"
            aria-label={copy(t, "log")}
          >
            {events.map((event) => (
              <div key={event.id}>{formatMessage(t, event.message)}</div>
            ))}
          </div>
        </section>
        <section className="panel skill-panel">
          <h2>{copy(t, "skills")}</h2>
          <SkillList character={game.player.character} />
        </section>
        {!game.result &&
          (leaving ? (
            <div className="panel leave-confirm">
              <p>{copy(t, "leaveWarning")}</p>
              <div className="actions">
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
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="leave"
              onClick={() => setLeaving(true)}
            >
              {copy(t, surrender ? "surrender" : "back")}
            </button>
          ))}
      </aside>
    </S.Board>
  );
}
