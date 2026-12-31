import type { PreviewCard } from "@gec/engine/types";
import { requireAt } from "@gec/engine/types";
import { copy } from "../../../game/messages";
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
  function hint(label: string, text: string) {
    return (
      <S.Hint
        data-region="instructions"
        type="button"
        aria-label={copy(t, "common.helpLabel", { label })}
        aria-description={text}
        {...inspect(text, true)}
      >
        ?
      </S.Hint>
    );
  }
  return (
    <S.Backdrop inert={inert}>
      <S.Panel
        aria-label={copy(t, "match.action.preview")}
        data-guide="controls"
      >
        <S.Heading>
          <h2>{title}</h2>
          {hint(
            title,
            [
              copy(t, "match.distribution.help"),
              copy(t, "match.distribution.arrange"),
              canBrowse && copy(t, "match.distribution.browse"),
            ]
              .filter(Boolean)
              .join("\n"),
          )}
        </S.Heading>
        <S.Body onScroll={clear}>
          {groupBy && (
            <strong>
              {copy(t, "match.distribution.group", {
                property: copy(
                  t,
                  groupBy === "颜色" ? "card.color" : "card.suit",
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
                  help = copy(
                    t,
                    order === "top"
                      ? "match.pile.deckOrderHint"
                      : "match.distribution.bottomOrder",
                  );
                } else if (owner === "other") {
                  help = copy(t, "match.distribution.recipient");
                } else {
                  help = copy(t, "match.distribution.zoneHelp", {
                    zone:
                      zone === "手牌区" && owner === seat
                        ? copy(t, "match.zone.yourHand")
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
                            ? copy(t, "match.distribution.range", {
                                min: minimum,
                                max: limit,
                              })
                            : copy(t, "match.distribution.sizes", {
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
            <button
              data-cursor={controls.enabled && !inert && skip}
              type="button"
              onClick={() => submit(pass.action)}
            >
              {copy(t, "match.action.skip")}
            </button>
          )}
          <button
            type="button"
            disabled={
              remaining.length === cards.length &&
              cards.every((card, i) => card.id === sourceOrder[i])
            }
            onClick={reset}
          >
            {copy(t, "match.distribution.reset")}
          </button>
          <Button
            type="button"
            disabled={!match || held !== undefined}
            variant={match ? "primary" : undefined}
            data-hint-keys="accept"
            onClick={confirm}
          >
            {copy(t, "match.distribution.confirm")}
            <span data-key-slot="" />
          </Button>
        </Actions>
        {notice && <p role="status">{notice}</p>}
        {error && <p role="alert">{error}</p>}
      </S.Panel>
    </S.Backdrop>
  );
}
