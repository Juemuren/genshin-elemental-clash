import { fighterAt } from "@gec/engine/types";
import { useMemo } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useMatch } from "../../hooks/useMatch";
import { copy, entity, formatMessage } from "../../i18n";
import { ActionBar } from "./ActionBar";
import { Broadcast } from "./Broadcast";
import { CharacterPileDialog } from "./CharacterPileDialog";
import { Distribution } from "./Distribution";
import { DuelPanel } from "./DuelPanel";
import { Effects } from "./Effects";
import { FighterPanel } from "./FighterPanel";
import { MatchInfo } from "./MatchInfo";
import { Observation } from "./Observation";
import { FloatingDetails, Help } from "./Overlays";
import { PlayerFooter } from "./PlayerFooter";
import { StatisticsButton } from "./Statistics";
import { opponentSeats } from "./seats";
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
          <S.Result role="status" data-hint-area="compact">
            <div>
              <h2>
                {game.winners?.length
                  ? copy(t, "match.winnerSeats", {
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
          <Broadcast events={liveEvents} />
        )}
      </S.Center>
      <PlayerView {...props} />
      {props.help && <Help close={props.closeHelp} seat={game.seat} />}
    </S.Board>
  );
}

function PlayerView(props: MatchProps) {
  const view = usePlayerView(props);
  const observation = useMatch((s) => s.observation);
  const {
    game,
    help,
    t,
    locked,
    events,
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
              game.editablePiles ? copy(t, "pile.management") : undefined
            }
            onClick={game.editablePiles ? managePiles : undefined}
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
