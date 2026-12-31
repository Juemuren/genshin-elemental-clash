import { fighterAt, type GameEvent } from "@gec/engine/types";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMatch } from "../../features/session";
import { entity, formatMessage } from "../../game/messages";
import { rich, text } from "../../shared/i18n/translator";
import { ActionBar } from "./ActionBar";
import { DuelPanel } from "./Board/DuelPanel";
import { Effects } from "./Board/Effects";
import { FighterPanel } from "./Board/FighterPanel";
import { opponentSeats } from "./Board/seats";
import { CharacterPileDialog } from "./CharacterPileDialog";
import { Distribution } from "./Distribution";
import { PlayerFooter } from "./Hand/PlayerFooter";
import { Broadcast } from "./Log/Broadcast";
import { MatchInfo } from "./Log/MatchInfo";
import { Observation } from "./Observation";
import { FloatingDetails, Help } from "./Overlays";
import { StatisticsButton } from "./Statistics";
import * as S from "./styles";
import { TrainingPiles } from "./TrainingPiles";
import {
  type MatchProps,
  type PlayerViewModel,
  usePlayerView,
} from "./usePlayerView";
export function MatchScreen(props: MatchProps) {
  const { game } = props;
  const { t } = useTranslation();
  const events = useMatch((state) => state.events);
  const [revealed, reveal] = useState(-1);
  const lastEvent = events.at(-1);
  const restoredEventCount = useMatch((state) => state.restoredEventCount);
  const liveEvents = useMemo(
    () => (restoredEventCount ? events.slice(restoredEventCount) : events),
    [events, restoredEventCount],
  );
  const log = useMemo(
    () =>
      game.result
        ? events
        : events.filter(
            ({ id, message }, index) =>
              index < restoredEventCount ||
              message.kind !== "judged" ||
              id <= revealed,
          ),
    [events, game.result, restoredEventCount, revealed],
  );
  const awaitingJudgment = log.length !== events.length && !!game.decision;
  const playerGame = useMemo(
    () =>
      awaitingJudgment
        ? {
            ...game,
            decision: undefined,
            offers: [],
            preview: [],
            activationSkill: undefined,
          }
        : game,
    [awaitingJudgment, game],
  );
  return (
    <S.Board>
      <Effects game={game} events={liveEvents} />
      <S.Center data-guide="center">
        <DuelPanel slots={game.duel} events={liveEvents} />
        {game.result ? (
          <S.Result role="status" data-hint-area="compact">
            <div>
              <h2>
                {game.winners?.length
                  ? text(t, "match.winner.status", {
                      seats: game.winners.join("、"),
                    })
                  : entity(t, "results", game.result)}
              </h2>
              {lastEvent?.message.kind === "finished" && (
                <p>{formatMessage(t, lastEvent.message.reason)}</p>
              )}
              <div css={{ pointerEvents: "auto" }}>
                <StatisticsButton />
              </div>
            </div>
          </S.Result>
        ) : (
          <Broadcast
            reveal={reveal}
            prioritizeJudgment={awaitingJudgment}
            events={liveEvents}
            replacing={game.decision?.kind === "replaceJudgmentPrompt"}
          />
        )}
      </S.Center>
      <PlayerView {...props} game={playerGame} log={log} />
      {props.help && <Help close={props.closeHelp} seat={game.seat} />}
    </S.Board>
  );
}

function PlayerView({
  log,
  ...props
}: MatchProps & { log: readonly GameEvent[] }) {
  const view = usePlayerView(props);
  const observation = useMatch((s) => s.observation);
  const {
    game,
    help,
    t,
    locked,
    pile,
    openPile,
    closePile,
    pilesOpen,
    managePiles,
    details,
    detail,
    distributing,
    nav,
    targeting,
    targetSeats,
    targetControl,
    pileCards,
  } = view;
  const board = (
    <div
      style={{ display: "contents" }}
      data-view-seat={game.seat}
      inert={locked || pilesOpen || !!pileCards?.length}
      {...details.handlers}
    >
      <S.Arena inert={help || distributing || nav.ending}>
        {opponentSeats(game.fighters.length, game.seat).map(
          ({ position, seat, side, tight }) => (
            <S.SeatSlot
              key={seat}
              style={position}
              data-seat={seat + 1}
              data-side={side}
              data-tight={tight}
            >
              <FighterPanel
                {...fighterAt(game.fighters, seat)}
                cursor={nav.at("seat", seat) || nav.at("public", seat)}
                openPile={(name) => openPile(seat, name)}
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
      {observation ? (
        <Observation game={game} observation={observation} />
      ) : (
        <DecisionControls key={`controls:${game.seat}`} view={view} />
      )}
      <MatchInfo
        browsing={nav.at("log")}
        counters={
          <S.MatchCounters
            inert={distributing}
            as={game.editablePiles ? "button" : "div"}
            aria-label={
              game.editablePiles
                ? text(t, "match.pile.management.title")
                : undefined
            }
            onClick={game.editablePiles ? managePiles : undefined}
            data-guide="counters"
            data-cursor={nav.at("pile")}
          >
            <span>{text(t, "match.round.label", { round: game.round })}</span>
            <span data-zone="deck">
              {rich(
                t,
                "match.drawPile.label",
                { count: game.deckCount },
                { strong: <strong /> },
              )}
            </span>
            <span data-zone="discard">
              {rich(
                t,
                "match.discardPile.label",
                { count: game.discardCount },
                { strong: <strong /> },
              )}
            </span>
          </S.MatchCounters>
        }
        inspect={details.bind}
        game={game}
        events={log}
        inert={help}
      />
      <PlayerFooter key={`footer:${game.seat}`} view={view} />
      {!help && !locked && detail && <FloatingDetails detail={detail} />}
    </div>
  );
  return (
    <>
      {board}
      {pile && pileCards?.length ? (
        <CharacterPileDialog
          name={pile.name}
          cards={pileCards}
          close={closePile}
        />
      ) : null}
      {pilesOpen && game.editablePiles && (
        <TrainingPiles
          piles={game.editablePiles}
          locked={!!game.result || game.preview.length > 0}
          close={closePile}
        />
      )}
    </>
  );
}

function DecisionControls({ view }: { view: PlayerViewModel }) {
  const {
    game,
    help,
    t,
    revision,
    locked,
    error,
    details,
    continuingSkill,
    preview,
    distributing,
    interaction,
  } = view;
  const { actions, submitAction } = interaction;
  return (
    <>
      <ActionBar view={view} />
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
    </>
  );
}
