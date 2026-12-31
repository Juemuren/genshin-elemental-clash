import { cards } from "@gec/content/cards";
import { Trans } from "react-i18next";
import { Button } from "../../components/Button";
import { copy, entity, formatMessage } from "../../i18n";
import { actionLabels } from "./actionLabels";
import { CardButton } from "./CardButton";
import { CardRow, rowWidth } from "./CardRow";
import { offerTargets } from "./interaction";
import { EventMessage } from "./MatchInfo";
import { OptionButton } from "./OptionButton";
import * as S from "./styles";
import type { PlayerViewModel } from "./usePlayerView";
export function ActionBar({ view }: { view: PlayerViewModel }) {
  const {
    game,
    help,
    t,
    perspectives,
    switchSeat,
    events,
    error,
    details,
    interaction,
    activation,
    choosingTarget,
    optionProps,
    hasPreview,
    response,
    truce,
    distributing,
    rows,
    orderedSelection,
    nav,
    choose,
    selectSkill,
  } = view;
  const {
    state,
    available,
    selectedSkill,
    prompt,
    actions,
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
    reset,
    counts,
  } = interaction;
  const lastEvent = events.at(-1);
  const {
    renderHeading,
    renderPrompt,
    renderConfirmation,
    apPreview,
    phase,
    selectedKind,
    selectedCard,
  } = actionLabels(view);
  if (interaction.ending)
    return (
      <EndConfirmation
        t={t}
        confirm={interaction.confirmEnd}
        cancel={interaction.cancelEnd}
      />
    );
  if (game.result || distributing) {
    return null;
  }
  const previewRows = hasPreview && (
    <S.PreviewCards
      style={{
        width: Math.max(
          280,
          ...rows.map((row) => rowWidth(row.cards.length) + 32),
        ),
      }}
      onScroll={details.clear}
    >
      {rows.map(({ area, label, cards }) => (
        <S.PreviewZone data-review="" key={area} aria-label={label}>
          <strong>
            {copy(t, "action.previewZone", {
              label,
              count: cards.length,
            })}
          </strong>
          <CardRow
            cards={cards}
            cursor={nav.at(area) ? nav.cursor : undefined}
            onDrag={details.clear}
            onBrowse={(id) => {
              if (selectable?.selection?.cards.includes(id))
                nav.selectCard(id, area);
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
                  nav.selectCard(card.id, area);
                }}
              />
            )}
          />
        </S.PreviewZone>
      ))}
    </S.PreviewCards>
  );
  if (game.waitingFor !== undefined) {
    return (
      <S.Controls
        data-hint-area="controls"
        data-guide="controls"
        data-card-preview={hasPreview || undefined}
        aria-label={hasPreview ? copy(t, "action.preview") : undefined}
      >
        <h2 aria-live="polite">
          {copy(t, "match.waitingForSeat", { seat: game.waitingFor + 1 })}
        </h2>
        {previewRows}
        {perspectives && (
          <S.Actions data-region="perspective">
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
      <S.Controls data-hint-area="controls" data-guide="controls" inert={help}>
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
            data-hint-keys="accept"
            onClick={cardPlay.confirm}
          >
            {copy(t, "action.useSelectedCard")}
            <span data-key-slot="" />
          </Button>
          <button type="button" onClick={cardPlay.cancel}>
            {copy(t, "action.cancel")}
          </button>
        </S.Actions>

        {error && <p role="alert">{formatMessage(t, error)}</p>}
      </S.Controls>
    );
  }
  return (
    <S.Controls
      data-hint-area="controls"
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
      {game.responseContext && <p>{renderPrompt(game.responseContext)}</p>}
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
      {previewRows}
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
            data-hint-keys="accept"
            onClick={confirm}
          >
            {renderConfirmation()}
            <span data-key-slot="" />
          </Button>
        )}
        {actions
          .filter((offer) => offer.action.kind !== "play" && offer !== truce)
          .map((offer) => {
            const targetMatch = targetOffers.matches(offer);
            if (offer === interaction.finish && !interaction.free) return null;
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
            if (offer.action.kind === "draw") {
              const { count } = offer.action;
              const label = formatMessage(t, { kind: "draw", count });
              return (
                <OptionButton
                  key={offer.key}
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
              );
            }
            return (
              <Button
                type="button"
                key={offer.key}
                data-hint-keys={
                  offer === interaction.finish ? "end" : undefined
                }
                data-cursor={nav.at("action", offer.key)}
                onClick={() => choose(offer)}
              >
                {renderOffer()}
                <span data-key-slot="" />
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

      {error && <p role="alert">{formatMessage(t, error)}</p>}
    </S.Controls>
  );
}
function EndConfirmation({
  t,
  confirm,
  cancel,
}: {
  t: PlayerViewModel["t"];
  confirm: () => void;
  cancel: () => void;
}) {
  return (
    <S.Controls data-hint-area="controls" data-guide="controls">
      <h2>{copy(t, "control.end")}</h2>
      <S.Actions>
        <Button type="button" data-hint-keys="accept" onClick={confirm}>
          {copy(t, "common.confirm")}
          <span data-key-slot="" />
        </Button>
        <button data-hint-keys="back" type="button" onClick={cancel}>
          {copy(t, "common.cancel")}
          <span data-key-slot="" />
        </button>
      </S.Actions>
    </S.Controls>
  );
}
