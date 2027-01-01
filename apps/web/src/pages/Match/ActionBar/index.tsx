import type {
  Card,
  GameEvent,
  GameMessage,
  Offer,
  PreviewCard,
} from "@gec/engine/types";
import type { TFunction } from "i18next";
import type { ReactNode } from "react";
import { entity, formatMessage } from "../../../game/messages";
import { rich, text } from "../../../shared/i18n/translator";
import { Button } from "../../../shared/ui/Button";
import { CardButton } from "../Hand/CardButton";
import { CardRow, rowWidth } from "../Hand/CardRow";
import { offerTargets } from "../interaction/model";
import type { actionScene } from "../interaction/scene";
import { EventMessage } from "../Log/MatchInfo";
import * as S from "../styles";
import type { Detail, DetailBinding } from "../useDetails";
import { actionLabels } from "./actionLabels";
import { OptionButton } from "./OptionButton";

type Perspectives = {
  seats: readonly number[];
  switchSeat: (seat: number) => void;
};
type RowArea = `row:${string}`;

export function ActionBar({
  scene,
  help,
  t,
  perspectives,
  lastEvent,
  error,
  clear,
  optionProps,
  hasPreview,
  rows,
  orderedSelection,
  picked,
  selectableCards,
  at,
  selectAp,
  selectChoice,
  cursor,
  selectCard,
  choose,
  selectSkill,
}: {
  scene: ReturnType<typeof actionScene>;
  help: boolean;
  t: TFunction;
  perspectives?: Perspectives;
  lastEvent?: GameEvent;
  error?: GameMessage;
  clear: () => void;
  optionProps: { inspect: DetailBinding; onPreview: (detail?: Detail) => void };
  hasPreview: boolean;
  rows: { area: RowArea; label: string; cards: PreviewCard[] }[];
  orderedSelection: boolean;
  picked: number[];
  selectableCards?: readonly number[];
  at: (
    area: RowArea | "skill" | "action" | "ap" | "choice",
    id?: string | number,
  ) => boolean;
  cursor?: number;
  selectCard: (id: number, area: RowArea) => void;
  choose: (offer: Offer) => void;
  selectSkill: (skill: string) => void;
  selectAp: (count: number) => void;
  selectChoice: (key: string) => void;
}) {
  if (scene.kind === "end")
    return (
      <EndConfirmation t={t} confirm={scene.confirm} cancel={scene.cancel} />
    );
  if (scene.kind === "hidden") return null;
  if (scene.kind === "target")
    return <CardTarget help={help} t={t} error={error} {...scene} />;
  const previewRows = hasPreview && (
    <S.PreviewCards
      style={{
        width: Math.max(
          280,
          ...rows.map((row) => rowWidth(row.cards.length) + 32),
        ),
      }}
      onScroll={clear}
    >
      {rows.map(({ area, label, cards }) => (
        <S.PreviewZone data-review="" key={area} aria-label={label}>
          <strong>
            {text(t, "match.selection.previewZone.label", {
              label,
              count: cards.length,
            })}
          </strong>
          <CardRow
            cards={cards}
            cursor={at(area) ? cursor : undefined}
            onDrag={clear}
            onBrowse={(id) => {
              if (selectableCards?.includes(id)) selectCard(id, area);
            }}
            render={(card) => (
              <CardButton
                card={card}
                enabled={selectableCards?.includes(card.id) ?? false}
                index={orderedSelection ? picked.indexOf(card.id) : -1}
                selected={picked.includes(card.id)}
                showDetails={optionProps.inspect}
                onClick={() => selectCard(card.id, area)}
              />
            )}
          />
        </S.PreviewZone>
      ))}
    </S.PreviewCards>
  );
  if (scene.kind === "waiting")
    return (
      <Waiting
        seat={scene.seat}
        waitingFor={scene.waitingFor}
        t={t}
        perspectives={perspectives}
        lastEvent={lastEvent}
        error={error}
        preview={previewRows}
        hasPreview={hasPreview}
      />
    );
  const {
    activation,
    selectedSkill,
    apOptions,
    selectedAp,
    choices,
    conversion,
    prompt,
    counts,
    selectionCount,
    confirm,
    cancel,
  } = scene;
  const { renderHeading, renderPrompt, renderConfirmation, apPreview, phase } =
    actionLabels(t, scene.labels);
  return (
    <S.Controls
      data-hint-area="controls"
      inert={help}
      data-guide="controls"
      data-card-preview={hasPreview || undefined}
      aria-label={
        hasPreview ? text(t, "match.selection.preview.action") : undefined
      }
    >
      <h2 aria-live="polite">{renderHeading()}</h2>
      {scene.aura && <p>{formatMessage(t, scene.aura)}</p>}
      {conversion && (
        <p>
          {text(t, "match.skill.conversion.label", {
            card: entity(t, "cards", conversion, "name"),
          })}
        </p>
      )}
      {scene.responseContext && <p>{renderPrompt(scene.responseContext)}</p>}
      {prompt && <p>{renderPrompt(prompt)}</p>}
      {activation && <p>{text(t, "match.skill.selectSkill.prompt")}</p>}
      {phase.help && !scene.labels.decision && !selectedSkill && (
        <p>{text(t, phase.help)}</p>
      )}
      {scene.pickSeat && <p>{text(t, "match.selection.pickSeat.prompt")}</p>}
      {selectionCount !== undefined && (
        <p>
          {counts.length > 1
            ? text(t, "match.selection.allowedCounts.status", {
                count: picked.length,
                counts: counts.join("、"),
              })
            : text(
                t,
                orderedSelection
                  ? "match.selection.orderedSelection.status"
                  : "match.selection.selected.status",
                {
                  count: picked.length,
                  total: selectionCount,
                },
              )}
        </p>
      )}
      {previewRows}
      <S.Actions data-actions="">
        {activation?.map((skill) => (
          <Button
            key={skill}
            data-cursor={at("skill", skill)}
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
                text(t, "match.ap.cost.label", { cost: count }),
                count,
              )}
              type="button"
              key={count}
              cursor={at("ap", count)}
              aria-pressed={selectedAp === count}
              variant={selectedAp === count ? "primary" : undefined}
              onClick={() => selectAp(count)}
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
              cursor={at("choice", offer.key)}
              type="button"
              aria-pressed={scene.selectedOffer === offer}
              onClick={() => selectChoice(offer.key)}
            >
              {as
                ? text(t, "match.skill.conversion.label", {
                    card: entity(t, "cards", as, "name"),
                  })
                : renderPrompt(offer.label, offerTargets(offer))}
            </OptionButton>
          );
        })}
        {scene.showConfirm && (
          <Button
            type="button"
            disabled={!confirm}
            variant={confirm ? "primary" : undefined}
            data-hint-keys="accept"
            onClick={confirm}
          >
            {renderConfirmation()}
            <span data-key-slot="" />
          </Button>
        )}
        {scene.buttons.map((offer) => {
          const renderOffer = () => {
            if (offer.label.kind === "targetOption") {
              return text(t, "match.selection.confirmTarget.action");
            }
            if (offerTargets(offer)?.length) {
              return text(t, "match.selection.useSelectedCard.action");
            }
            if (offer.label.kind === "skill") {
              return text(t, "match.skill.useSkill.action", {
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
                cursor={at("action", offer.key)}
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
              data-hint-keys={offer === scene.finish ? "end" : undefined}
              data-cursor={at("action", offer.key)}
              onClick={() => choose(offer)}
            >
              {renderOffer()}
              <span data-key-slot="" />
            </Button>
          );
        })}
        {cancel && (
          <Button type="button" onClick={cancel}>
            {text(t, "match.selection.cancel.action")}
          </Button>
        )}
      </S.Actions>
      {scene.targetCount !== undefined && (
        <span>
          {text(t, "match.selection.selectedTargets.status", {
            count: scene.targetCount,
          })}
        </span>
      )}
      {scene.adjust && <small>{text(t, "match.selection.adjust.hint")}</small>}

      {error && <p role="alert">{formatMessage(t, error)}</p>}
    </S.Controls>
  );
}
function EndConfirmation({
  t,
  confirm,
  cancel,
}: {
  t: TFunction;
  confirm: () => void;
  cancel: () => void;
}) {
  return (
    <S.Controls data-hint-area="controls" data-guide="controls">
      <h2>{text(t, "match.phase.play.end.prompt")}</h2>
      <S.Actions data-actions="">
        <Button type="button" data-hint-keys="accept" onClick={confirm}>
          {text(t, "shared.confirm.action")}
          <span data-key-slot="" />
        </Button>
        <Button data-hint-keys="back" type="button" onClick={cancel}>
          {text(t, "shared.cancel.action")}
          <span data-key-slot="" />
        </Button>
      </S.Actions>
    </S.Controls>
  );
}

function Waiting({
  seat: currentSeat,
  waitingFor,
  t,
  perspectives,
  lastEvent,
  error,
  preview,
  hasPreview,
}: {
  t: TFunction;
  perspectives?: Perspectives;
  error?: GameMessage;
  hasPreview: boolean;
  seat: number;
  waitingFor: number;
  lastEvent?: GameEvent;
  preview: ReactNode;
}) {
  return (
    <S.Controls
      data-hint-area="controls"
      data-guide="controls"
      data-card-preview={hasPreview || undefined}
      aria-label={
        hasPreview ? text(t, "match.selection.preview.action") : undefined
      }
    >
      <h2 aria-live="polite">
        {text(t, "match.waitForSeat.status", { seat: waitingFor + 1 })}
      </h2>
      {preview}
      {perspectives && (
        <S.Actions data-actions="" data-region="perspective">
          {perspectives.seats.map((seat) => (
            <Button
              key={seat}
              type="button"
              aria-pressed={seat === currentSeat}
              disabled={seat === currentSeat}
              onClick={() => perspectives.switchSeat(seat)}
            >
              {text(t, "match.viewSeat.action", { seat: seat + 1 })}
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

function CardTarget({
  help,
  t,
  error,
  face,
  cost,
  count,
  confirm,
  cancel,
}: {
  help: boolean;
  t: TFunction;
  error?: GameMessage;
  face?: Card;
  cost?: number;
  count?: number;
  confirm?: () => void;
  cancel: () => void;
}) {
  return (
    <S.Controls data-hint-area="controls" data-guide="controls" inert={help}>
      <h2 aria-live="polite">
        {confirm || !face
          ? text(t, "match.selection.confirmCardUse.action")
          : rich(
              t,
              "match.selection.chooseNamedCardTarget.prompt",
              {},
              {
                face: (
                  <EventMessage event={{ message: { kind: "card", face } }} />
                ),
              },
            )}
      </h2>
      <S.Actions data-actions="">
        {count !== undefined && (
          <span>
            {text(t, "match.selection.selectedTargets.status", {
              count,
            })}
          </span>
        )}
        {cost !== undefined && (
          <span aria-live="polite">
            {text(t, "match.ap.cost.label", { cost })}
          </span>
        )}
        <Button
          type="button"
          variant={confirm ? "primary" : undefined}
          disabled={!confirm}
          data-hint-keys="accept"
          onClick={confirm}
        >
          {text(t, "match.selection.useSelectedCard.action")}
          <span data-key-slot="" />
        </Button>
        <Button type="button" onClick={cancel}>
          {text(t, "match.selection.cancel.action")}
        </Button>
      </S.Actions>

      {error && <p role="alert">{formatMessage(t, error)}</p>}
    </S.Controls>
  );
}
