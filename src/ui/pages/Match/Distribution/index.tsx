import { type PointerEvent, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Action, Card, Offer, Seat } from "../../../../engine/types";
import { Button } from "../../../components/Button";
import { copy } from "../../../i18n";
import { CardButton } from "../CardButton";
import { Actions } from "../styles";
import type { DetailBinding } from "../useDetails";
import {
  accepts,
  describeDistribution,
  distributionPlans,
  placeGroup,
} from "./model";
import * as S from "./styles";

type Drag = { id: number; x: number; y: number; lane: number; index: number };

export function Distribution({
  seat,
  cards,
  offers,
  title,
  inspect,
  clear,
  submit,
  error,
  inert,
}: {
  seat: Seat;
  cards: Card[];
  offers: Offer[];
  title: string;
  inspect: DetailBinding;
  clear: () => void;
  submit: (action: Action) => void;
  error?: string;
  inert: boolean;
}) {
  const { t } = useTranslation();
  const plans = distributionPlans(offers);
  const pass = offers.find(
    ({ action }) => action.kind === "answer" && action.option === "pass",
  );
  const { spec } = plans[0];
  const { lanes, groupBy } = spec;
  const labels = describeDistribution(t, seat, spec);
  const sizes = lanes.map((_, i) =>
    [...new Set(plans.map((plan) => plan.spec.lanes[i].count))].sort(
      (a, b) => a - b,
    ),
  );
  const limits = sizes.map((values) => values[values.length - 1]);
  const minimum = sizes.map((values) => values[0]);
  const [groups, setGroups] = useState<number[][]>(() => lanes.map(() => []));
  const [active, setActive] = useState(0);
  const [drag, setDrag] = useState<Drag>();
  const start = useRef<{ id: number; pointer: number; x: number; y: number }>(
    null,
  );
  const suppress = useRef(false);
  const remaining = cards.filter(
    (c) => !groups.some((group) => group.includes(c.id)),
  );
  const possible = plans.filter((plan) => accepts(plan, groups));
  const match = !remaining.length ? possible[0]?.offer : undefined;
  const byId = new Map(cards.map((card) => [card.id, card]));
  const available = lanes.map((_, i) =>
    possible.some((p) => p.spec.lanes[i].count > groups[i].length),
  );
  const current = available[active] ? active : available.indexOf(true);

  function place(id: number, lane: number, index = -1) {
    clear();
    const from = groups.findIndex((group) => group.includes(id));
    if (from === lane && (lane < 0 || !lanes[lane].order)) return;
    if (groupBy && from !== lane) {
      setGroups(placeGroup(plans, groups, id, lane));
      setActive(lane < 0 ? from : lane);
      return;
    }
    const next = groups.map((group) => group.filter((value) => value !== id));
    if (lane >= 0) {
      const target = next[lane];
      if (target.length === limits[lane]) {
        if (index < 0) return;
        const displaced = target[index];
        if (from >= 0)
          next[from].splice(groups[from].indexOf(id), 0, displaced);
        target[index] = id;
      } else target.splice(index < 0 ? target.length : index, 0, id);
      setActive(lane);
    } else if (from >= 0) setActive(from);
    if (plans.some((plan) => accepts(plan, next))) setGroups(next);
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const origin = start.current;
    if (!origin || origin.pointer !== event.pointerId) return;
    const dx = event.clientX - origin.x,
      dy = event.clientY - origin.y;
    if (!suppress.current) {
      if (Math.hypot(dx, dy) < 7) return;
      suppress.current = true;
      clear();
    }
    const cell = event.currentTarget;
    const rotated = cell.closest('[data-rotated="true"]');
    const bounds = cell.getBoundingClientRect();
    const scale = (rotated ? bounds.height : bounds.width) / cell.offsetWidth;
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    setDrag({
      id: origin.id,
      x: (rotated ? dy : dx) / scale,
      y: (rotated ? -dx : dy) / scale,
      lane: Number(
        hit?.closest<HTMLElement>("[data-lane]")?.dataset.lane ?? -2,
      ),
      index: Number(
        hit?.closest<HTMLElement>("[data-position]")?.dataset.position ?? -1,
      ),
    });
  }

  function renderCard(card: Card, lane: number, index: number) {
    const moving = drag?.id === card.id;
    return (
      <S.Cell
        key={card.id}
        data-position={index}
        data-dragging={moving}
        data-target={drag?.lane === lane && drag.index === index}
        style={
          moving
            ? { transform: `translate(${drag.x}px,${drag.y}px)` }
            : undefined
        }
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          event.currentTarget
            .querySelector("button")
            ?.setPointerCapture(event.pointerId);
          suppress.current = false;
          start.current = {
            id: card.id,
            pointer: event.pointerId,
            x: event.clientX,
            y: event.clientY,
          };
        }}
        onPointerMove={move}
        onPointerUp={(event) => {
          if (start.current?.pointer !== event.pointerId) return;
          if (drag && drag.lane >= -1) place(card.id, drag.lane, drag.index);
          start.current = null;
          setDrag(undefined);
        }}
        onLostPointerCapture={() => {
          start.current = null;
          setDrag(undefined);
        }}
        onPointerCancel={() => {
          start.current = null;
          setDrag(undefined);
        }}
        onClickCapture={(event) => {
          if (suppress.current && event.detail) {
            event.stopPropagation();
            suppress.current = false;
          }
        }}
      >
        <CardButton
          card={card}
          enabled
          selected={lane >= 0}
          index={lane >= 0 && lanes[lane].order ? index : -1}
          showDetails={inspect}
          onClick={() => place(card.id, lane < 0 ? current : -1)}
        />
      </S.Cell>
    );
  }
  return (
    <S.Backdrop inert={inert}>
      <S.Panel aria-label={copy(t, "preview")} data-guide="controls">
        <h2>{title}</h2>
        <p>
          {copy(t, "distributionHelp")}{" "}
          {lanes.some((l) => l.order) && copy(t, "distributionArrange")}
        </p>
        {groupBy && (
          <strong>
            {copy(
              t,
              groupBy === "颜色" ? "distributionColor" : "distributionSuit",
            )}
          </strong>
        )}
        <S.Lane
          aria-label={labels.source}
          data-lane={-1}
          data-over={drag?.lane === -1}
        >
          <strong>
            {labels.source} · {remaining.length} / {cards.length}
          </strong>
          <S.Row>
            {remaining.map((card, index) => renderCard(card, -1, index))}
          </S.Row>
        </S.Lane>
        <S.Columns>
          {lanes.map(({ order, owner }, i) => {
            if (!limits[i]) return null;
            const label = labels.labels[i];
            const fixed = minimum[i] === limits[i];
            const group = groups[i];
            const selected = current === i && remaining.length > 0;
            return (
              <S.Lane
                key={label}
                aria-label={label}
                data-lane={i}
                data-active={selected}
                data-over={drag?.lane === i}
              >
                <button
                  type="button"
                  disabled={!available[i]}
                  aria-pressed={selected}
                  onClick={() => setActive(i)}
                >
                  {label} · {group.length}
                  {fixed ? ` / ${limits[i]}` : ""}
                </button>
                {!fixed && (
                  <small>
                    {sizes[i].length === limits[i] - minimum[i] + 1
                      ? copy(t, "distributionRange", {
                          min: minimum[i],
                          max: limits[i],
                        })
                      : copy(t, "distributionSizes", {
                          sizes: sizes[i].join(" / "),
                        })}
                  </small>
                )}
                {owner === "other" && (
                  <small>{copy(t, "distributionRecipient")}</small>
                )}
                {order && (
                  <small>
                    {copy(
                      t,
                      order === "top"
                        ? "distributionTopOrder"
                        : "distributionBottomOrder",
                    )}
                  </small>
                )}
                <S.Row>
                  {group.map((id, index) => {
                    const card = byId.get(id);
                    return card && renderCard(card, i, index);
                  })}
                  {Array.from(
                    {
                      length: fixed
                        ? limits[i] - group.length
                        : Number(available[i]),
                    },
                    (_, slot) => group.length + slot + 1,
                  ).map((position) => (
                    <S.Empty
                      type="button"
                      key={position}
                      onClick={() => setActive(i)}
                      aria-label={`${label} · ${position}`}
                    >
                      {position}
                    </S.Empty>
                  ))}
                </S.Row>
              </S.Lane>
            );
          })}
        </S.Columns>

        <Actions>
          {pass && (
            <button type="button" onClick={() => submit(pass.action)}>
              {copy(t, "skipDistribution")}
            </button>
          )}
          <button
            type="button"
            disabled={remaining.length === cards.length}
            onClick={() => {
              setGroups(lanes.map(() => []));
              setActive(0);
            }}
          >
            {copy(t, "distributionReset")}
          </button>
          <Button
            type="button"
            disabled={!match}
            variant={match ? "primary" : undefined}
            onClick={() => {
              if (match?.action.kind === "answer")
                submit({ ...match.action, cards: groups.flat() });
            }}
          >
            {copy(t, "distributionConfirm")}
          </Button>
        </Actions>
        {error && <p role="alert">{error}</p>}
      </S.Panel>
    </S.Backdrop>
  );
}
