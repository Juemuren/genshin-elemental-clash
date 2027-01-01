import type { PreviewCard } from "@gec/engine/types";
import { requireAt } from "@gec/engine/types";
import { text } from "../../../shared/i18n/translator";
import { Button } from "../../../shared/ui/Button";
import { CardButton } from "../Hand/CardButton";
import { CardRow } from "../Hand/CardRow";
import { Actions } from "../styles";
import { SlotRow } from "./SlotRow";
import * as S from "./styles";

import { type DistributionProps, useDistribution } from "./useDistribution";
export function Distribution(props: DistributionProps) {
  const { title, inspect, error, seat, cards, clear, submit, inert } = props;
  const {
    t,
    groupBy,
    labels,
    lanes,
    remaining,
    sourceRow,
    canBrowse,
    match,
    current,
    previewDrop,
    hover,
    drag,
    controls,
    lane,
    position,
    notice,
    skip,
    shown,
    source,
    confirm,
    pass,
    available,
    setActive,
    byId,
    sourceOrder,
    held,
    place,
    cardEvents,
    reset,
  } = useDistribution(props);
  const selectedLane = lane;
  function renderCard(card: PreviewCard, lane: number, index: number) {
    const moving = drag?.id === card.id;
    return (
      <S.Cell
        key={card.id}
        data-cursor={
          controls.enabled &&
          !inert &&
          lane === selectedLane &&
          position === index
        }
        data-position={index}
        data-dragging={moving}
        data-target={hover?.lane === lane && hover.index === index}
        style={
          moving
            ? { transform: `translate(${drag.x}px,${drag.y}px)` }
            : undefined
        }
        {...cardEvents(card, lane, index)}
      >
        <CardButton
          card={card}
          enabled
          selected={lane >= 0}
          index={lane >= 0 && lanes[lane]?.order ? index : -1}
          showDetails={inspect}
          onClick={() => place(card.id, lane < 0 ? current : -1)}
        />
      </S.Cell>
    );
  }
  function hint(label: string, description: string) {
    return (
      <S.Hint
        data-region="instructions"
        type="button"
        aria-label={text(t, "shared.help.accessibleName", { label })}
        aria-description={description}
        {...inspect(description, true)}
      >
        ?
      </S.Hint>
    );
  }
  return (
    <S.Backdrop inert={inert}>
      <S.Panel
        aria-label={text(t, "match.selection.preview.action")}
        data-guide="controls"
      >
        <S.Heading>
          <h2>{title}</h2>
          {hint(
            title,
            [
              text(t, "match.distribution.help.hint"),
              text(t, "match.distribution.arrange.hint"),
              canBrowse && text(t, "match.distribution.browse.hint"),
            ]
              .filter(Boolean)
              .join("\n"),
          )}
        </S.Heading>
        <S.Body onScroll={clear}>
          {groupBy && (
            <strong>
              {text(t, "match.distribution.group.hint", {
                property: text(
                  t,
                  groupBy === "颜色" ? "card.color.label" : "card.suit.label",
                ),
              })}
            </strong>
          )}
          <S.Lane
            aria-label={labels.source}
            data-lane={-1}
            data-valid={drag && !!previewDrop(drag.id, -1)}
            data-over={hover?.lane === -1}
          >
            <strong>
              {labels.source} · {remaining.length} / {cards.length}
            </strong>
            <S.Row ref={sourceRow}>
              <CardRow
                cards={source}
                render={(card, index) => renderCard(card, -1, index)}
                onDrag={clear}
                onBrowse={(id) => place(id, current)}
              />
            </S.Row>
          </S.Lane>
          <S.Columns>
            {lanes.map(
              ({ order, owner, zone, label, limit, minimum, sizes }, i) => {
                if (!limit) return null;

                let help: string;
                if (order) {
                  help = text(
                    t,
                    order === "top"
                      ? "match.pile.deckOrderHint.hint"
                      : "match.distribution.bottomOrder.hint",
                  );
                } else if (owner === "other") {
                  help = text(t, "match.distribution.recipient.hint");
                } else {
                  help = text(t, "match.distribution.zoneHelp.hint", {
                    zone:
                      zone === "手牌区" && owner === seat
                        ? text(t, "match.zone.yourHand.label")
                        : label,
                  });
                }
                const fixed = minimum === limit;
                const group = requireAt(shown, i, "预览牌组");
                const selected = current === i && remaining.length > 0;
                return (
                  <S.Lane
                    key={label}
                    aria-label={label}
                    data-cursor={
                      controls.enabled && !inert && lane === i && !group.length
                    }
                    data-lane={i}
                    data-active={selected}
                    data-valid={drag && !!previewDrop(drag.id, i)}
                    data-over={hover?.lane === i}
                  >
                    <S.Heading>
                      <button
                        type="button"
                        disabled={!available[i]}
                        aria-pressed={selected}
                        onClick={() => setActive(i)}
                      >
                        {label} · {group.length}
                        {fixed ? ` / ${limit}` : ""}
                      </button>
                      {!fixed && (
                        <small>
                          {sizes.length === limit - minimum + 1
                            ? text(t, "match.distribution.range.hint", {
                                min: minimum,
                                max: limit,
                              })
                            : text(t, "match.distribution.sizes.hint", {
                                sizes: sizes.join(" / "),
                              })}
                        </small>
                      )}
                      {hint(label, help)}
                    </S.Heading>
                    <SlotRow
                      cards={group.flatMap((id) => byId.get(id) ?? [])}
                      render={(card, index) => renderCard(card, i, index)}
                      label={label}
                      limit={fixed ? limit : undefined}
                      available={available[i] === true}
                      activate={() => setActive(i)}
                    />
                  </S.Lane>
                );
              },
            )}
          </S.Columns>
        </S.Body>

        <Actions data-region="distribution">
          <span
            data-hint-area=""
            css={{ display: "flex", "&:empty": { display: "none" } }}
          />
          {pass && (
            <Button
              data-cursor={controls.enabled && !inert && skip}
              type="button"
              onClick={() => submit(pass.action)}
            >
              {text(t, "match.selection.skip.action")}
            </Button>
          )}
          <Button
            type="button"
            disabled={
              remaining.length === cards.length &&
              cards.every((card, i) => card.id === sourceOrder[i])
            }
            onClick={reset}
          >
            {text(t, "match.distribution.reset.action")}
          </Button>
          <Button
            type="button"
            disabled={!match || held !== undefined}
            variant={match ? "primary" : undefined}
            data-hint-keys="accept"
            onClick={confirm}
          >
            {text(t, "match.distribution.confirm.action")}
            <span data-key-slot="" />
          </Button>
        </Actions>
        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}
      </S.Panel>
    </S.Backdrop>
  );
}
